import AxeBuilder from '@axe-core/playwright'
import {promises as fs} from 'node:fs'
import path from 'node:path'
import {fileURLToPath} from 'node:url'
import {chromium} from 'playwright'

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const manifest = JSON.parse(await fs.readFile(path.join(projectRoot, 'demo-manifest.json'), 'utf8'))
const expectedTitle = 'Alento Pilates | Precisão que respira'
const rawDemoUrl = process.env.DEMO_URL?.trim()

if (!rawDemoUrl) throw new Error('Defina DEMO_URL com a URL de produção ou um servidor local explícito.')

const demoUrlObject = new URL(rawDemoUrl)
const productionUrlObject = new URL(manifest.deployment.productionUrl)
const localHosts = new Set(['localhost', '127.0.0.1', '::1'])
const isLocal = localHosts.has(demoUrlObject.hostname)
const normalizeUrl = (url) => `${url.origin}${url.pathname.replace(/\/+$/, '') || '/'}`

if (!['http:', 'https:'].includes(demoUrlObject.protocol)) throw new Error('DEMO_URL precisa usar HTTP ou HTTPS.')
if (!isLocal && normalizeUrl(demoUrlObject) !== normalizeUrl(productionUrlObject)) {
  throw new Error(`DEMO_URL remota precisa ser a URL estável do manifesto: ${manifest.deployment.productionUrl}`)
}

const targetOrigin = demoUrlObject.origin
const screenshotsDir = path.join(projectRoot, manifest.media.screenshotsDir)
const captureDir = path.join(projectRoot, manifest.media.captureDir)
const remotionAssetsDir = path.join(projectRoot, 'artifacts', 'remotion-assets')
const reportPath = path.join(projectRoot, manifest.media.qaReport)
const qaDir = path.dirname(reportPath)
const videoSourceKeys = ['hero', 'method', 'modalities', 'space', 'instructors', 'benefits', 'testimonials', 'contact']

if (manifest.projectRef !== 'OTS-DEMO-0009' || manifest.media.compositionId !== 'AlentoShowcase') {
  throw new Error('Manifesto não corresponde ao contrato OTS-DEMO-0009 / AlentoShowcase.')
}
if (!Array.isArray(manifest.requiredSelectors) || manifest.requiredSelectors.length === 0) {
  throw new Error('Manifesto sem requiredSelectors.')
}
for (const key of videoSourceKeys) {
  if (!manifest.proofSelectors?.[key]) throw new Error(`Manifesto sem proofSelectors.${key}.`)
}
for (const key of ['modalityTabs', 'contactLink', 'mobileMenuToggle', 'mobileMenu']) {
  if (!manifest.interactionSelectors?.[key]) throw new Error(`Manifesto sem interactionSelectors.${key}.`)
}
for (const viewport of ['desktop', 'desktopVideo', 'mobile']) {
  const value = manifest.capture?.[viewport]
  if (!Number.isInteger(value?.width) || !Number.isInteger(value?.height)) throw new Error(`Viewport inválido: ${viewport}`)
}
if (manifest.capture.desktopVideo.width !== 1440 || manifest.capture.desktopVideo.height !== 900) {
  throw new Error('O viewport dedicado às fontes de vídeo precisa medir 1440×900.')
}

await Promise.all([
  fs.rm(screenshotsDir, {recursive: true, force: true}),
  fs.rm(captureDir, {recursive: true, force: true}),
  fs.rm(remotionAssetsDir, {recursive: true, force: true}),
  fs.rm(reportPath, {force: true}),
])
await Promise.all([screenshotsDir, captureDir, remotionAssetsDir, qaDir].map((directory) => fs.mkdir(directory, {recursive: true})))

const report = {
  schemaVersion: 1,
  projectRef: manifest.projectRef,
  composition: manifest.media.compositionId,
  url: demoUrlObject.href,
  targetMode: isLocal ? 'local' : 'production',
  expectedTitle,
  capturedAt: new Date().toISOString(),
  locale: 'pt-BR',
  timezoneId: 'America/Sao_Paulo',
  viewports: manifest.capture,
  checks: [],
  consoleErrors: [],
  pageErrors: [],
  requestFailures: [],
  badResponses: [],
  unexpectedDataRequests: [],
  unexpectedExternalRequests: [],
  accessibilityViolations: [],
  artifacts: [],
  failure: null,
}

const check = (name, passed, details = '') => report.checks.push({name, passed: Boolean(passed), details: String(details ?? '')})
const artifact = (absolutePath) => {
  const relativePath = path.relative(projectRoot, absolutePath)
  if (!report.artifacts.includes(relativePath)) report.artifacts.push(relativePath)
}

const attachDiagnostics = (page, label) => {
  page.on('console', (message) => {
    if (message.type() === 'error') report.consoleErrors.push(`[${label}] ${message.text()}`)
  })
  page.on('pageerror', (error) => report.pageErrors.push(`[${label}] ${error.message}`))
  page.on('requestfailed', (request) => {
    report.requestFailures.push(`[${label}] ${request.method()} ${request.url()} — ${request.failure()?.errorText ?? 'sem detalhe'}`)
  })
  page.on('response', (response) => {
    if (response.status() >= 400) report.badResponses.push(`[${label}] ${response.status()} ${response.request().method()} ${response.url()}`)
  })
  page.on('request', (request) => {
    const resourceType = request.resourceType()
    if (['fetch', 'xhr', 'websocket'].includes(resourceType)) {
      report.unexpectedDataRequests.push(`[${label}] ${resourceType} ${request.method()} ${request.url()}`)
    }
    try {
      const url = new URL(request.url())
      if (['http:', 'https:'].includes(url.protocol) && url.origin !== targetOrigin) {
        report.unexpectedExternalRequests.push(`[${label}] ${resourceType} ${request.method()} ${request.url()}`)
      }
    } catch {
      // data: e blob: não são recursos externos.
    }
  })
}

const stable = async (page) => {
  await page.waitForLoadState('networkidle')
  await page.evaluate(async () => {
    for (const image of document.images) image.loading = 'eager'
    await document.fonts.ready
  })
  await page.waitForFunction(() => [...document.images].every((image) => image.complete), null, {timeout: 20_000})
  await page.waitForTimeout(250)
}

const savePage = async (page, filename, options = {}) => {
  const output = path.join(screenshotsDir, filename)
  await page.screenshot({path: output, animations: 'disabled', caret: 'hide', ...options})
  artifact(output)
  return output
}

const saveLocator = async (locator, filename) => {
  await locator.scrollIntoViewIfNeeded()
  await locator.page().waitForTimeout(150)
  const output = path.join(screenshotsDir, filename)
  await locator.screenshot({path: output, animations: 'disabled', caret: 'hide'})
  artifact(output)
  return output
}

const saveVideoSource = async (page, key) => {
  const output = path.join(remotionAssetsDir, `video-${key}.png`)
  await page.screenshot({path: output, animations: 'disabled', caret: 'hide', fullPage: false})
  artifact(output)
  return output
}

const pngDimensions = async (file) => {
  const buffer = await fs.readFile(file)
  if (buffer.length < 24 || buffer.subarray(0, 8).toString('hex') !== '89504e470d0a1a0a') return null
  return {width: buffer.readUInt32BE(16), height: buffer.readUInt32BE(20)}
}

const runAxe = async (page, label) => {
  const result = await new AxeBuilder({page}).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze()
  const violations = result.violations.map((violation) => ({
    context: label,
    id: violation.id,
    impact: violation.impact,
    description: violation.description,
    nodes: violation.nodes.map((node) => ({target: node.target, failureSummary: node.failureSummary})),
  }))
  report.accessibilityViolations.push(...violations)
  check(`${label}: Axe sem violações WCAG A/AA`, violations.length === 0, violations.map((item) => item.id).join(', '))
}

const checkPageBasics = async (page, response, label) => {
  check(`${label}: resposta HTTP`, response?.status() === 200, response?.status())
  check(`${label}: título`, (await page.title()) === expectedTitle, await page.title())
  check(`${label}: idioma`, await page.locator('html').getAttribute('lang') === 'pt-BR')
  check(`${label}: H1 único`, await page.locator('h1').count() === 1)

  for (const selector of manifest.requiredSelectors) {
    check(`${label}: seletor obrigatório ${selector}`, await page.locator(selector).count() > 0)
  }
  for (const [key, selector] of Object.entries(manifest.proofSelectors)) {
    check(`${label}: prova ${key}`, await page.locator(selector).count() === 1)
  }

  const overflow = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
  }))
  check(`${label}: sem overflow horizontal`, overflow.scrollWidth <= overflow.clientWidth + 1, JSON.stringify(overflow))

  const imageState = await page.locator('img').evaluateAll((images) => images.map((image) => ({
    src: image.currentSrc,
    alt: image.getAttribute('alt'),
    loaded: image.complete && image.naturalWidth > 0,
  })))
  check(`${label}: imagens carregadas`, imageState.every((image) => image.loaded), JSON.stringify(imageState.filter((image) => !image.loaded)))
  check(`${label}: imagens com alt`, imageState.every((image) => image.alt !== null))
  check(`${label}: imagens locais`, imageState.every((image) => new URL(image.src).origin === targetOrigin))

  const missingTargets = await page.locator('nav a[href^="#"]').evaluateAll((links) => links
    .map((link) => link.getAttribute('href'))
    .filter((href) => !href || !document.querySelector(href)))
  check(`${label}: navegação aponta para seções existentes`, missingTargets.length === 0, missingTargets.join(', '))
}

const scrollSectionToTop = async (page, selector) => {
  const locator = page.locator(selector).first()
  await locator.evaluate((element) => window.scrollTo({
    top: Math.max(0, element.getBoundingClientRect().top + window.scrollY - 110),
    behavior: 'instant',
  }))
  await page.waitForTimeout(220)
}

const exerciseModalityTabs = async (page, label) => {
  const tabs = page.locator(manifest.interactionSelectors.modalityTabs)
  const count = await tabs.count()
  check(`${label}: três abas de modalidades`, count === 3, count)
  const seenPanels = []

  for (let index = 0; index < count; index += 1) {
    const tab = tabs.nth(index)
    await tab.click()
    const tabId = await tab.getAttribute('id')
    const controls = await tab.getAttribute('aria-controls')
    const selected = await tab.getAttribute('aria-selected')
    const panel = controls ? page.locator(`#${controls}`) : page.locator('[role="tabpanel"]').first()
    const panelText = (await panel.innerText()).replace(/\s+/g, ' ').trim()
    seenPanels.push(panelText)
    check(`${label}: aba ${index + 1} selecionada`, selected === 'true' && Boolean(tabId) && await panel.isVisible(), `${tabId} / ${controls}`)
    check(`${label}: painel ${index + 1} rotulado`, await panel.getAttribute('aria-labelledby') === tabId)
  }

  check(`${label}: modalidades exibem conteúdo distinto`, new Set(seenPanels).size === count)
}

let browser
try {
  browser = await chromium.launch({headless: true})

  console.log(`[capture] desktop (${report.targetMode})`)
  const desktopContext = await browser.newContext({
    viewport: manifest.capture.desktop,
    locale: report.locale,
    timezoneId: report.timezoneId,
    reducedMotion: 'reduce',
  })
  const desktop = await desktopContext.newPage()
  attachDiagnostics(desktop, 'desktop')
  const desktopResponse = await desktop.goto(demoUrlObject.href, {waitUntil: 'domcontentloaded'})
  await stable(desktop)
  await checkPageBasics(desktop, desktopResponse, 'desktop')

  await scrollSectionToTop(desktop, manifest.proofSelectors.modalities)
  await exerciseModalityTabs(desktop, 'desktop')

  const contactLink = desktop.locator(manifest.interactionSelectors.contactLink).first()
  const contactHref = await contactLink.getAttribute('href')
  check('desktop: link de contato presente e visível', await contactLink.isVisible())
  check('desktop: contato usa e-mail fictício', contactHref === 'mailto:ola@alento.example', contactHref)
  check('desktop: sem formulário ou sistema de agendamento', await desktop.locator('form, [data-demo*="booking"], [data-demo*="schedule"]').count() === 0)
  const siteText = await desktop.locator(manifest.requiredSelectors[0]).innerText()
  check('desktop: natureza demonstrativa declarada', /fictíci|demonstração/i.test(siteText))
  check('desktop: ausência de agendamento declarada', /não realiza agendamentos|sem agenda automática/i.test(siteText))

  await desktop.evaluate(() => window.scrollTo({top: 0, behavior: 'instant'}))
  await savePage(desktop, 'desktop-home-full.png', {fullPage: true})
  for (const [key, selector] of Object.entries(manifest.proofSelectors)) {
    if (key === 'hero') {
      await desktop.evaluate(() => window.scrollTo({top: 0, behavior: 'instant'}))
      await savePage(desktop, 'desktop-hero.png', {fullPage: false})
      continue
    }
    await saveLocator(desktop.locator(selector).first(), `desktop-${key}.png`)
  }
  await runAxe(desktop, 'desktop')
  await desktopContext.close()

  console.log('[capture] fontes do vídeo 1440×900')
  const videoContext = await browser.newContext({
    viewport: manifest.capture.desktopVideo,
    locale: report.locale,
    timezoneId: report.timezoneId,
    reducedMotion: 'reduce',
  })
  const videoPage = await videoContext.newPage()
  attachDiagnostics(videoPage, 'video-source')
  const videoResponse = await videoPage.goto(demoUrlObject.href, {waitUntil: 'domcontentloaded'})
  check('video-source: resposta HTTP', videoResponse?.status() === 200, videoResponse?.status())
  await stable(videoPage)

  for (const key of videoSourceKeys) {
    await scrollSectionToTop(videoPage, manifest.proofSelectors[key])
    if (key === 'modalities') {
      await videoPage.locator(`${manifest.interactionSelectors.modalityTabs}[data-demo-modality="dupla"]`).click()
      await videoPage.waitForTimeout(180)
    }
    const output = await saveVideoSource(videoPage, key)
    const dimensions = await pngDimensions(output)
    check(`vídeo: fonte video-${key}.png em 1440×900`, dimensions?.width === 1440 && dimensions?.height === 900, JSON.stringify(dimensions))
  }
  await videoContext.close()

  console.log('[capture] mobile')
  const mobileContext = await browser.newContext({
    viewport: manifest.capture.mobile,
    locale: report.locale,
    timezoneId: report.timezoneId,
    reducedMotion: 'reduce',
    isMobile: true,
    hasTouch: true,
  })
  const mobile = await mobileContext.newPage()
  attachDiagnostics(mobile, 'mobile')
  const mobileResponse = await mobile.goto(demoUrlObject.href, {waitUntil: 'domcontentloaded'})
  await stable(mobile)
  await checkPageBasics(mobile, mobileResponse, 'mobile')

  const toggle = mobile.locator(manifest.interactionSelectors.mobileMenuToggle).first()
  const menu = mobile.locator(manifest.interactionSelectors.mobileMenu).first()
  check('mobile: gatilho do menu visível', await toggle.isVisible())
  await toggle.click()
  await mobile.waitForTimeout(180)
  check('mobile: menu abre', await menu.isVisible())
  check('mobile: aria-expanded acompanha abertura', await toggle.getAttribute('aria-expanded') === 'true')
  check('mobile: menu deixa de ser aria-hidden', await menu.getAttribute('aria-hidden') === 'false')
  const menuOverflow = await mobile.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
  }))
  check('mobile: menu aberto sem overflow horizontal', menuOverflow.scrollWidth <= menuOverflow.clientWidth + 1, JSON.stringify(menuOverflow))
  await savePage(mobile, 'mobile-menu.png', {fullPage: false})

  const methodMenuLink = menu.locator('a[href="#metodo"]').first()
  await methodMenuLink.click()
  await mobile.waitForTimeout(520)
  check('mobile: link do menu fecha navegação', !await menu.isVisible() && await toggle.getAttribute('aria-expanded') === 'false')
  check('mobile: link do menu alcança seção', mobile.url().endsWith('#metodo'))

  await toggle.click()
  await mobile.keyboard.press('Escape')
  await mobile.waitForTimeout(520)
  check('mobile: Escape fecha menu', !await menu.isVisible() && await toggle.getAttribute('aria-expanded') === 'false')

  await scrollSectionToTop(mobile, manifest.proofSelectors.modalities)
  await exerciseModalityTabs(mobile, 'mobile')
  await mobile.evaluate(() => window.scrollTo({top: 0, behavior: 'instant'}))
  await savePage(mobile, 'mobile-hero.png', {fullPage: false})
  await savePage(mobile, 'mobile-home-full.png', {fullPage: true})
  for (const key of ['modalities', 'space', 'instructors', 'contact']) {
    await saveLocator(mobile.locator(manifest.proofSelectors[key]).first(), `mobile-${key}.png`)
  }
  await runAxe(mobile, 'mobile')
  await mobileContext.close()

  check('runtime: console limpo', report.consoleErrors.length === 0, report.consoleErrors.join(' | '))
  check('runtime: page errors limpos', report.pageErrors.length === 0, report.pageErrors.join(' | '))
  check('runtime: requests sem falha', report.requestFailures.length === 0, report.requestFailures.join(' | '))
  check('runtime: respostas sem erro', report.badResponses.length === 0, report.badResponses.join(' | '))
  check('runtime: sem chamadas de dados', report.unexpectedDataRequests.length === 0, report.unexpectedDataRequests.join(' | '))
  check('runtime: sem recursos externos', report.unexpectedExternalRequests.length === 0, report.unexpectedExternalRequests.join(' | '))
} catch (error) {
  report.failure = error instanceof Error ? error.message : String(error)
  check('execução de QA concluída', false, report.failure)
} finally {
  if (browser) await browser.close()
  report.artifacts.sort()
  report.summary = {
    passed: report.checks.filter((item) => item.passed === true).length,
    failed: report.checks.filter((item) => item.passed !== true).length,
  }
  await fs.writeFile(reportPath, `${JSON.stringify(report, null, 2)}\n`)
  artifact(reportPath)
}

if (report.failure || report.summary.failed > 0) {
  console.error(`QA REPROVADO — ${report.summary.failed} check(s) falharam${report.failure ? `: ${report.failure}` : ''}`)
  process.exitCode = 1
} else {
  console.log(`QA APROVADO — ${report.summary.passed} checks; ${report.artifacts.length} artefatos.`)
}
