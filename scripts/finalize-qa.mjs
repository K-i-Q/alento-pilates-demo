import {execFileSync, spawnSync} from 'node:child_process'
import {createHash} from 'node:crypto'
import {promises as fs} from 'node:fs'
import path from 'node:path'
import {fileURLToPath} from 'node:url'

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const approvedByOperator = process.argv.includes('--approve-frame-audit')
if (!approvedByOperator) {
  throw new Error('Use --approve-frame-audit somente depois de inspecionar visualmente todos os frames listados, em tamanho normal.')
}

const readJson = async (relativePath) => JSON.parse(await fs.readFile(path.join(projectRoot, relativePath), 'utf8'))
const manifest = await readJson('demo-manifest.json')
const qaPath = manifest.media.qaReport
const auditPath = 'artifacts/qa/video-audit.json'
const qa = await readJson(qaPath)
const audit = await readJson(auditPath)
const productionUrl = new URL(manifest.deployment.productionUrl)
const normalizeUrl = (value) => {
  const url = new URL(value)
  return `${url.origin}${url.pathname.replace(/\/+$/, '') || '/'}`
}

if (manifest.projectRef !== 'OTS-DEMO-0009' || manifest.media.compositionId !== 'AlentoShowcase') {
  throw new Error('Manifesto não corresponde ao contrato OTS-DEMO-0009 / AlentoShowcase.')
}
if (qa.targetMode !== 'production' || normalizeUrl(qa.url) !== normalizeUrl(productionUrl)) {
  throw new Error('O relatório final de QA precisa pertencer à URL estável de produção.')
}
if (qa.failure) throw new Error(`QA contém falha bloqueante: ${qa.failure}`)
const failedChecks = qa.checks.filter((check) => check.passed !== true)
if (failedChecks.length > 0) throw new Error(`QA contém ${failedChecks.length} verificação(ões) reprovada(s).`)
for (const key of ['consoleErrors', 'pageErrors', 'requestFailures', 'badResponses', 'unexpectedDataRequests', 'unexpectedExternalRequests', 'accessibilityViolations']) {
  if (Array.isArray(qa[key]) && qa[key].length > 0) throw new Error(`QA contém incidentes em ${key}.`)
}

console.log('[qa:finalize] validando build atual')
execFileSync('npm', ['run', 'build'], {cwd: projectRoot, stdio: 'inherit'})

const response = await fetch(productionUrl, {redirect: 'follow', signal: AbortSignal.timeout(20_000)})
if (!response.ok) throw new Error(`URL final indisponível (${response.status}): ${productionUrl.href}`)
const productionHtml = await response.text()
if (!productionHtml.includes('<title>Alento Pilates | Precisão que respira</title>')) {
  throw new Error('A URL final não contém o título esperado do Alento.')
}

const currentCommit = execFileSync('git', ['rev-parse', 'HEAD'], {cwd: projectRoot, encoding: 'utf8'}).trim()
if (audit.sourceCommitSha !== currentCommit) throw new Error('A auditoria de vídeo não corresponde ao commit atual.')
if (audit.projectRef !== manifest.projectRef || audit.composition !== manifest.media.compositionId) {
  throw new Error('A auditoria não corresponde ao projeto/composição atuais.')
}
if (!Array.isArray(audit.scenes) || audit.scenes.length !== 8) throw new Error('A auditoria precisa conter as oito cenas do Alento.')
if (!Array.isArray(audit.transitions) || audit.transitions.length !== 7) throw new Error('A auditoria precisa conter as sete transições entre cenas.')
if (!Array.isArray(audit.samples) || audit.samples.length < 24) throw new Error('A auditoria não contém amostras suficientes.')
if (!Array.isArray(audit.technicalChecks) || audit.technicalChecks.some((check) => check.passed !== true)) {
  throw new Error('A auditoria de vídeo contém verificação técnica reprovada.')
}
for (const sample of audit.samples) {
  const stat = await fs.stat(path.join(projectRoot, sample.relativePath))
  if (stat.size !== sample.sizeBytes || stat.size < 15_000) throw new Error(`Frame inválido: ${sample.relativePath}`)
}
for (const scene of audit.scenes) {
  for (const phase of ['entry', 'middle', 'exit']) {
    if (!audit.samples.some((sample) => sample.labels?.includes(`${scene.id}:${phase}`))) {
      throw new Error(`Amostra ausente: ${scene.id}:${phase}`)
    }
  }
}
for (const transition of audit.transitions) {
  for (const phase of ['before', 'at', 'after']) {
    if (!audit.samples.some((sample) => sample.labels?.includes(`${transition.id}:${phase}`))) {
      throw new Error(`Amostra de transição ausente: ${transition.id}:${phase}`)
    }
  }
}

const pngDimensions = async (absolutePath) => {
  const buffer = await fs.readFile(absolutePath)
  if (buffer.length < 24 || buffer.subarray(0, 8).toString('hex') !== '89504e470d0a1a0a') return null
  return {width: buffer.readUInt32BE(16), height: buffer.readUInt32BE(20)}
}

const requiredScreenshots = [
  ['desktop-home-full.png', manifest.capture.desktop.width],
  ['desktop-hero.png', manifest.capture.desktop.width],
  ['mobile-home-full.png', manifest.capture.mobile.width],
  ['mobile-hero.png', manifest.capture.mobile.width],
]
for (const [filename, expectedWidth] of requiredScreenshots) {
  const absolutePath = path.join(projectRoot, manifest.media.screenshotsDir, filename)
  const dimensions = await pngDimensions(absolutePath)
  if (dimensions?.width !== expectedWidth || dimensions.height < 300) throw new Error(`Captura obrigatória inválida: ${filename}`)
}

const videoSourceKeys = ['hero', 'method', 'modalities', 'space', 'instructors', 'benefits', 'testimonials', 'contact']
for (const key of videoSourceKeys) {
  const relativePath = `artifacts/remotion-assets/video-${key}.png`
  const dimensions = await pngDimensions(path.join(projectRoot, relativePath))
  if (dimensions?.width !== 1440 || dimensions?.height !== 900) throw new Error(`Fonte de vídeo inválida: ${relativePath}`)
}

const videoPath = path.join(projectRoot, manifest.media.videoOutput)
const videoBuffer = await fs.readFile(videoPath)
const videoSha256 = createHash('sha256').update(videoBuffer).digest('hex')
if (videoSha256 !== audit.sourceVideo?.sha256 || videoBuffer.length !== audit.sourceVideo?.sizeBytes) {
  throw new Error('O MP4 final mudou depois da auditoria de enquadramento.')
}
const ffprobe = JSON.parse(spawnSync('ffprobe', [
  '-v', 'error',
  '-show_entries', 'stream=codec_type,width,height,avg_frame_rate',
  '-show_entries', 'format=duration',
  '-of', 'json',
  videoPath,
], {cwd: projectRoot, encoding: 'utf8'}).stdout || '{}')
const videoStream = ffprobe.streams?.find((stream) => stream.codec_type === 'video')
const durationSeconds = Number(ffprobe.format?.duration)
if (videoStream?.width !== 1920 || videoStream?.height !== 1080 || !(durationSeconds >= 12 && durationSeconds <= 60)) {
  throw new Error('O MP4 final não possui enquadramento 1920×1080 e duração esperada.')
}
if (Math.abs(durationSeconds - audit.durationSeconds) > 0.02) throw new Error('A duração do MP4 diverge da auditoria.')

const approvedAt = new Date().toISOString()
audit.approved = true
audit.approvedAt = approvedAt
audit.approvalNote = 'Entrada, meio e saída das oito cenas foram inspecionados em tamanho normal; os frames imediatamente antes, no limite e depois das sete transições também foram verificados, sem recorte acidental, deformação, tela vazia ou sobreposição ilegível.'
await fs.writeFile(path.join(projectRoot, auditPath), `${JSON.stringify(audit, null, 2)}\n`)

qa.checks = qa.checks.filter((check) => !['final: URL estável disponível', 'final: build atual aprovado', 'video-framing-gate'].includes(check.name))
qa.checks.push(
  {name: 'final: URL estável disponível', passed: true, details: manifest.deployment.productionUrl},
  {name: 'final: build atual aprovado', passed: true, details: 'npm run build'},
  {name: 'video-framing-gate', passed: true, details: `${audit.samples.length} frames inspecionados nas oito cenas e sete transições.`},
)
qa.videoGate = {
  passed: true,
  composition: audit.composition,
  dimensions: audit.dimensions,
  durationSeconds,
  sourceVideoSha256: videoSha256,
  sourcePolicy: audit.sourcePolicy,
  framingPolicy: audit.framingPolicy,
  transitionPolicy: audit.transitionPolicy,
  inspectedFrames: audit.samples,
  approvalNote: audit.approvalNote,
}
qa.finalGate = {
  passed: true,
  productionUrl: manifest.deployment.productionUrl,
  buildCommand: 'npm run build',
  requiredScreenshots: requiredScreenshots.map(([filename]) => `${manifest.media.screenshotsDir}/${filename}`),
  videoPath: manifest.media.videoOutput,
  videoAuditPath: auditPath,
}
qa.summary = {
  passed: qa.checks.filter((check) => check.passed === true).length,
  failed: qa.checks.filter((check) => check.passed !== true).length,
}
qa.finalizedAt = approvedAt
await fs.writeFile(path.join(projectRoot, qaPath), `${JSON.stringify(qa, null, 2)}\n`)
console.log(`QA final aprovado: ${qa.summary.passed} checks; vídeo ${durationSeconds.toFixed(3)} s; review gate pronto.`)
