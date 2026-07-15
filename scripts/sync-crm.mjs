import {execFileSync, spawnSync} from 'node:child_process'
import {createHash} from 'node:crypto'
import {existsSync, promises as fs, readFileSync} from 'node:fs'
import path from 'node:path'
import {fileURLToPath} from 'node:url'

const PROJECT_REF = 'OTS-DEMO-0009'
const PROJECT_SLUG = 'alento-pilates'
const SITE_ID = 'a0eed38c-69b6-4de7-bf0f-a52e229bb220'
const RUN_ID = '88f733da-85d3-4844-9950-8cdd5f818ac1'
const RUN_KEY = 'factory:alento-pilates:20260715204442:fe0e496b-76db-43d5-8395-c1135e5353b4'
const EXPECTED_HOST = 'afduduhotczfsuxhgcuf.supabase.co'
const BUCKET = 'demo-assets'
const FACTORY_VERSION = 'ots-demo-site-factory/2026-07-15'
const HUMAN_REQUEST = 'Use $ots-demo-site-factory para criar 1 site institucional de um estúdio de pilates. Apresente método, modalidades, ambiente, instrutores, benefícios, depoimentos e contato. Use dados mockados, sem sistema de agendamento. Crie uma identidade visual leve, elegante, humana e contemporânea. Finalize em review/private.'

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const monorepoRoot = path.resolve(projectRoot, '../ots-monorepo')
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

const readFlag = (argv, name) => {
  const direct = argv.find((value) => value.startsWith(`${name}=`))
  if (direct) return direct.slice(name.length + 1)
  const index = argv.indexOf(name)
  return index >= 0 ? argv[index + 1] : undefined
}
const argv = process.argv.slice(2)
if (argv.includes('--help')) {
  console.log('Uso: node scripts/sync-crm.mjs [--env-file caminho] [--revision 1] [--site-id uuid] [--run-id uuid] [--dry-run] [--json]')
  console.log('Somente CRM_SUPABASE_URL e CRM_SUPABASE_SERVICE_ROLE_KEY autorizam acesso remoto; nenhuma RPC de publicação é usada.')
  process.exit(0)
}

const revisionInput = readFlag(argv, '--revision') ?? process.env.DEMO_REVISION ?? '1'
const siteId = readFlag(argv, '--site-id') ?? process.env.DEMO_SITE_ID ?? SITE_ID
const runId = readFlag(argv, '--run-id') ?? process.env.DEMO_RUN_ID ?? RUN_ID
const envFileInput = readFlag(argv, '--env-file')
const dryRun = argv.includes('--dry-run')
const jsonOutput = argv.includes('--json')
if (!/^\d+$/.test(revisionInput) || Number(revisionInput) < 1) throw new Error('Informe --revision como inteiro positivo.')
if (!uuidPattern.test(siteId)) throw new Error('Informe --site-id como UUID válido.')
if (!uuidPattern.test(runId)) throw new Error('Informe --run-id como UUID válido.')
const revision = Number(revisionInput)

const parseEnvFile = (filename) => {
  if (!existsSync(filename)) throw new Error(`Arquivo de ambiente não encontrado: ${filename}`)
  const values = {}
  for (const rawLine of readFileSync(filename, 'utf8').split(/\r?\n/)) {
    const line = rawLine.trim()
    if (!line || line.startsWith('#')) continue
    const normalized = line.startsWith('export ') ? line.slice(7).trim() : line
    const separator = normalized.indexOf('=')
    if (separator <= 0) continue
    const key = normalized.slice(0, separator).trim()
    if (!key.startsWith('CRM_SUPABASE_')) continue
    let value = normalized.slice(separator + 1).trim()
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) value = value.slice(1, -1)
    values[key] = value
  }
  return values
}

const envFile = envFileInput ? parseEnvFile(path.resolve(process.cwd(), envFileInput)) : {}
const baseUrl = (process.env.CRM_SUPABASE_URL || envFile.CRM_SUPABASE_URL || '').replace(/\/+$/, '')
const serviceRole = process.env.CRM_SUPABASE_SERVICE_ROLE_KEY || envFile.CRM_SUPABASE_SERVICE_ROLE_KEY || ''
if (!baseUrl || !serviceRole) {
  throw new Error('CRM_SUPABASE_URL e CRM_SUPABASE_SERVICE_ROLE_KEY são obrigatórios no ambiente ou em --env-file.')
}
const target = new URL(baseUrl)
if (target.protocol !== 'https:' || target.hostname !== EXPECTED_HOST || !['', '/'].includes(target.pathname)) {
  throw new Error(`Destino CRM inesperado: ${target.hostname}${target.pathname}`)
}
if (!(serviceRole.startsWith('sb_secret_') || serviceRole.split('.').length === 3)) {
  throw new Error('CRM_SUPABASE_SERVICE_ROLE_KEY não parece ser uma credencial service_role compatível.')
}

const secrets = [serviceRole]
const sanitize = (value) => secrets.reduce((text, secret) => secret ? String(text).split(secret).join('[REDACTED]') : String(text), String(value))
const authHeaders = {apikey: serviceRole, Accept: 'application/json'}
if (!serviceRole.startsWith('sb_secret_')) authHeaders.Authorization = `Bearer ${serviceRole}`

const rest = async (resource, {method = 'GET', body, prefer = 'return=representation'} = {}) => {
  const response = await fetch(`${baseUrl}/rest/v1/${resource}`, {
    method,
    headers: {
      ...authHeaders,
      ...(body === undefined ? {} : {'Content-Type': 'application/json'}),
      ...(method === 'GET' ? {} : {Prefer: prefer}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(30_000),
  })
  const text = await response.text()
  if (!response.ok) throw new Error(sanitize(`${method} ${resource} falhou (${response.status}): ${text || response.statusText}`))
  return text ? JSON.parse(text) : null
}

const encodeStoragePath = (value) => value.split('/').map(encodeURIComponent).join('/')
const publicUrlFor = (storagePath) => `${baseUrl}/storage/v1/object/public/${BUCKET}/${encodeStoragePath(storagePath)}`
const upload = async ({storagePath, buffer, mimeType}) => {
  const response = await fetch(`${baseUrl}/storage/v1/object/${BUCKET}/${encodeStoragePath(storagePath)}`, {
    method: 'POST',
    headers: {
      ...authHeaders,
      'Content-Type': mimeType,
      'Cache-Control': '31536000, immutable',
      'x-upsert': 'false',
    },
    body: buffer,
    signal: AbortSignal.timeout(120_000),
  })
  let state = 'uploaded'
  if (!response.ok) {
    const text = await response.text()
    const duplicate = [400, 409].includes(response.status) && /duplicate|already exists|resource exists/i.test(text)
    if (!duplicate) throw new Error(sanitize(`Upload ${storagePath} falhou (${response.status}): ${text || response.statusText}`))
    state = 'reused'
  } else {
    await response.arrayBuffer()
  }

  const publicUrl = publicUrlFor(storagePath)
  const proof = await fetch(publicUrl, {method: 'HEAD', signal: AbortSignal.timeout(30_000)})
  if (!proof.ok) throw new Error(`Asset público não verificável (${proof.status}): ${storagePath}`)
  const contentLength = Number(proof.headers.get('content-length'))
  if (Number.isFinite(contentLength) && contentLength > 0 && contentLength !== buffer.length) {
    throw new Error(`Asset remoto possui tamanho divergente: ${storagePath}`)
  }
  return {state, publicUrl}
}

const sha256 = (buffer) => createHash('sha256').update(buffer).digest('hex')
const readBuffer = (relativePath) => fs.readFile(path.join(projectRoot, relativePath))
const readJson = async (relativePath) => JSON.parse((await readBuffer(relativePath)).toString('utf8'))
const normalizeUrl = (value) => {
  const url = new URL(value)
  return `${url.origin}${url.pathname.replace(/\/+$/, '') || '/'}`
}
const canonicalGitHub = (value) => value
  .trim()
  .replace(/^git@github\.com:/, 'https://github.com/')
  .replace(/\.git$/, '')
  .replace(/\/+$/, '')
const pngDimensions = (buffer) => {
  if (buffer.length < 24 || buffer.subarray(0, 8).toString('hex') !== '89504e470d0a1a0a') return null
  return {width: buffer.readUInt32BE(16), height: buffer.readUInt32BE(20)}
}

const buildPlan = async () => {
  const manifest = await readJson('demo-manifest.json')
  const promptBuffer = await readBuffer(manifest.source.generationPrompt)
  const prompt = promptBuffer.toString('utf8')
  const manifestBuffer = await readBuffer('demo-manifest.json')
  const qa = await readJson(manifest.media.qaReport)
  const audit = await readJson('artifacts/qa/video-audit.json')
  const delivery = await readJson('artifacts/delivery-manifest.json')
  const vercel = await readJson('.vercel/project.json')

  const validator = spawnSync(process.execPath, [
    path.join(monorepoRoot, 'scripts/demo-site-factory/validate-manifest.mjs'),
    path.join(projectRoot, 'demo-manifest.json'),
    '--require-registry',
    '--json',
  ], {cwd: monorepoRoot, encoding: 'utf8'})
  if (validator.status !== 0) throw new Error(`Manifesto inválido: ${(validator.stdout || validator.stderr || '').trim()}`)
  if (manifest.projectRef !== PROJECT_REF || manifest.slug !== PROJECT_SLUG || manifest.media.compositionId !== 'AlentoShowcase') {
    throw new Error('Manifesto diverge da identidade reservada OTS-DEMO-0009 / alento-pilates.')
  }
  if (!manifest.fictional || manifest.database || manifest.authentication || manifest.externalApi) {
    throw new Error('A demo deve permanecer fictícia, estática e sem integrações.')
  }
  if (prompt.trim().length < 20) throw new Error('Prompt versionado ausente.')

  const currentCommit = execFileSync('git', ['rev-parse', 'HEAD'], {cwd: projectRoot, encoding: 'utf8'}).trim()
  const gitStatus = execFileSync('git', ['status', '--porcelain=v1'], {cwd: projectRoot, encoding: 'utf8'}).trim()
  if (gitStatus) throw new Error(`Repositório precisa estar limpo antes do sync: ${gitStatus}`)
  execFileSync('git', ['ls-files', '--error-unmatch', manifest.source.generationPrompt], {cwd: projectRoot, stdio: 'ignore'})
  const remote = execFileSync('git', ['remote', 'get-url', 'origin'], {cwd: projectRoot, encoding: 'utf8'}).trim()
  if (canonicalGitHub(remote) !== canonicalGitHub(manifest.source.repository)) throw new Error('Remote GitHub diverge do manifesto.')

  if (delivery.projectRef !== PROJECT_REF || delivery.revision !== revision || delivery.source?.commit !== currentCommit) {
    throw new Error('Delivery manifest não corresponde ao commit e à revisão atuais.')
  }
  if (normalizeUrl(delivery.productionUrl) !== normalizeUrl(manifest.deployment.productionUrl) || normalizeUrl(qa.url) !== normalizeUrl(manifest.deployment.productionUrl)) {
    throw new Error('Deployment, manifesto e QA usam URLs diferentes.')
  }
  if (vercel.projectId !== delivery.vercel?.projectId || vercel.projectName !== manifest.deployment.projectName) {
    throw new Error('Projeto Vercel diverge do delivery manifest.')
  }
  if (qa.targetMode !== 'production' || qa.failure || qa.summary?.failed !== 0 || qa.finalGate?.passed !== true || qa.videoGate?.passed !== true || audit.approved !== true) {
    throw new Error('QA final, build, URL final ou enquadramento do vídeo não está aprovado.')
  }
  if (qa.checks.some((check) => check.passed !== true)) throw new Error('Há check de QA reprovado.')
  for (const key of ['consoleErrors', 'pageErrors', 'requestFailures', 'badResponses', 'unexpectedDataRequests', 'unexpectedExternalRequests', 'accessibilityViolations']) {
    if (qa[key]?.length) throw new Error(`QA contém incidentes em ${key}.`)
  }

  const productionResponse = await fetch(manifest.deployment.productionUrl, {redirect: 'follow', signal: AbortSignal.timeout(20_000)})
  if (!productionResponse.ok) throw new Error(`URL Vercel indisponível: ${productionResponse.status}`)
  const productionHtml = await productionResponse.text()
  if (!productionHtml.includes('<title>Alento Pilates | Precisão que respira</title>')) throw new Error('Produção não contém o título esperado.')

  const imageRecords = [...delivery.screenshots.desktop, ...delivery.screenshots.mobile]
  const byFilename = new Map(imageRecords.map((record) => [path.basename(record.path), record]))
  for (const required of ['desktop-home-full.png', 'desktop-hero.png', 'mobile-home-full.png', 'mobile-hero.png']) {
    if (!byFilename.has(required)) throw new Error(`Captura obrigatória ausente no delivery: ${required}`)
  }

  const specs = [
    {kind: 'cover', record: byFilename.get('desktop-hero.png'), sortOrder: 0},
    ...delivery.screenshots.desktop.map((record, sortOrder) => ({kind: 'screenshot_desktop', record, sortOrder})),
    ...delivery.screenshots.mobile.map((record, sortOrder) => ({kind: 'screenshot_mobile', record, sortOrder})),
    {kind: 'video', record: delivery.video, sortOrder: 0},
  ]
  const assets = []
  for (const spec of specs) {
    const relativePath = spec.record.path
    const buffer = await readBuffer(relativePath)
    const digest = sha256(buffer)
    if (digest !== spec.record.sha256) throw new Error(`Asset mudou depois do delivery manifest: ${relativePath}`)
    const filename = path.basename(relativePath).replace(/[^a-zA-Z0-9._-]+/g, '-')
    const storagePath = `demo-sites/${PROJECT_REF}/rev-${String(revision).padStart(4, '0')}/${digest}-${filename}`
    const dimensions = spec.kind === 'video' ? {width: spec.record.width, height: spec.record.height} : pngDimensions(buffer)
    if (!dimensions?.width || !dimensions?.height) throw new Error(`Dimensões inválidas: ${relativePath}`)
    assets.push({
      kind: spec.kind,
      label: filename,
      relativePath,
      buffer,
      sha256: digest,
      storagePath,
      publicUrl: publicUrlFor(storagePath),
      mimeType: spec.kind === 'video' ? 'video/mp4' : 'image/png',
      altText: spec.kind === 'video' ? null : `Captura ${spec.kind === 'screenshot_mobile' ? 'mobile' : 'desktop'} da demonstração fictícia Alento — Estúdio de Pilates: ${filename}.`,
      sortOrder: spec.sortOrder,
      ...dimensions,
      durationSeconds: spec.kind === 'video' ? spec.record.durationSeconds : null,
    })
  }

  const hashes = {
    prompt: sha256(promptBuffer),
    manifest: sha256(manifestBuffer),
    qaReport: delivery.qa.sha256,
    videoAudit: delivery.qa.videoAuditSha256,
    video: delivery.video.sha256,
  }
  if (delivery.hashes.prompt !== hashes.prompt || delivery.hashes.manifest !== hashes.manifest || delivery.hashes.qaReport !== hashes.qaReport || delivery.hashes.videoAudit !== hashes.videoAudit) {
    throw new Error('Hashes do delivery manifest estão inconsistentes.')
  }

  return {manifest, manifestBuffer, prompt, promptBuffer, qa, audit, delivery, vercel, currentCommit, assets, hashes}
}

const verifyFinalState = async (plan) => {
  const [[site], [operation], [revisionRecord], remoteAssets] = await Promise.all([
    rest(`demo_sites?id=eq.${siteId}&select=id,reference_code,slug,status,visibility,published_revision_number,demo_url,cover_image_url`),
    rest(`demo_site_operations?demo_site_id=eq.${siteId}&select=current_revision_number,build_status,qa_status,factory_status,current_commit_sha,deployment_url`),
    rest(`demo_site_revisions?demo_site_id=eq.${siteId}&revision_number=eq.${revision}&select=revision_number,status,source_commit_sha,deployment_url,prompt_sha256,manifest_sha256`),
    rest(`demo_site_assets?demo_site_id=eq.${siteId}&revision_number=eq.${revision}&select=kind,public_url,storage_path,sha256`),
  ])
  if (!site || site.reference_code !== PROJECT_REF || site.slug !== PROJECT_SLUG) throw new Error('Estado final aponta para outra demo.')
  if (site.status !== 'review' || site.visibility !== 'private' || site.published_revision_number !== null) throw new Error('Estado editorial final precisa ser review/private, sem revisão publicada.')
  if (!operation || operation.current_revision_number !== revision || operation.factory_status !== 'ready_for_review' || operation.build_status !== 'ready' || operation.qa_status !== 'passed') {
    throw new Error('Estado operacional final inválido.')
  }
  if (!revisionRecord || revisionRecord.status !== 'ready_for_review' || revisionRecord.source_commit_sha !== plan.currentCommit) throw new Error('Revisão final inválida.')
  const kinds = new Set(remoteAssets.map((asset) => asset.kind))
  for (const kind of ['cover', 'screenshot_desktop', 'screenshot_mobile', 'video']) {
    if (!kinds.has(kind)) throw new Error(`Asset obrigatório ausente no CRM: ${kind}`)
  }
  const remoteByKey = new Map(remoteAssets.map((asset) => [`${asset.kind}:${asset.public_url}`, asset]))
  for (const asset of plan.assets) {
    const remote = remoteByKey.get(`${asset.kind}:${asset.publicUrl}`)
    if (!remote || remote.sha256 !== asset.sha256 || remote.storage_path !== asset.storagePath) throw new Error(`Asset remoto divergente: ${asset.kind}/${asset.label}`)
  }
  return {site, operation, revision: revisionRecord, assetCount: remoteAssets.length}
}

const execute = async () => {
  const plan = await buildPlan()
  const [[site], [run], [operation], revisionRows] = await Promise.all([
    rest(`demo_sites?id=eq.${siteId}&select=id,reference_code,slug,status,visibility,published_revision_number&limit=1`),
    rest(`demo_factory_runs?id=eq.${runId}&select=id,run_key,status,demo_site_id,reference_code,attempt,report&limit=1`),
    rest(`demo_site_operations?demo_site_id=eq.${siteId}&select=current_revision_number,factory_status&limit=1`),
    rest(`demo_site_revisions?demo_site_id=eq.${siteId}&revision_number=eq.${revision}&select=id,status,change_request_md&limit=1`),
  ])
  if (!site || site.reference_code !== PROJECT_REF || site.slug !== PROJECT_SLUG) throw new Error('Reserva do CRM não corresponde ao manifesto.')
  if (site.visibility !== 'private' || site.status === 'published' || site.published_revision_number !== null) {
    throw new Error('A reserva OTS-DEMO-0009 não está privada e inédita; sync bloqueado.')
  }
  if (!operation || operation.current_revision_number !== revision) throw new Error('Revisão operacional reservada diverge da entrega.')
  if (!run || run.id !== runId || run.run_key !== RUN_KEY || run.demo_site_id !== siteId || run.reference_code !== PROJECT_REF) {
    throw new Error('Run idempotente reservada não corresponde a OTS-DEMO-0009.')
  }
  if (run.report?.revision !== revision) throw new Error('A run reservada pertence a outra revisão.')
  if (run.status === 'canceled') throw new Error('A run reservada foi cancelada.')

  if (run.status === 'succeeded') {
    const final = await verifyFinalState(plan)
    return {ok: true, mutationPerformed: false, idempotentReuse: true, projectRef: PROJECT_REF, revision, run: {id: run.id, status: run.status, attempt: run.attempt}, final}
  }
  if (!['queued', 'running', 'failed'].includes(run.status)) throw new Error(`Status de run não retomável: ${run.status}`)
  if (dryRun) {
    return {ok: true, mode: 'dry-run', mutationPerformed: false, projectRef: PROJECT_REF, revision, run: {id: run.id, status: run.status}, assets: plan.assets.map((asset) => ({kind: asset.kind, path: asset.relativePath, sha256: asset.sha256, storagePath: asset.storagePath}))}
  }

  const startedAt = new Date().toISOString()
  const attempt = run.status === 'failed' ? Number(run.attempt ?? 1) + 1 : Number(run.attempt ?? 1)
  await rest(`demo_factory_runs?id=eq.${runId}`, {method: 'PATCH', body: {
    status: 'running',
    attempt,
    demo_site_id: siteId,
    reference_code: PROJECT_REF,
    report: {schemaVersion: 1, phase: 'syncing', revision, factoryVersion: FACTORY_VERSION},
    error_message: null,
    started_at: run.status === 'failed' ? startedAt : undefined,
    completed_at: null,
  }})

  try {
    const uniqueUploads = new Map()
    for (const asset of plan.assets) {
      if (!uniqueUploads.has(asset.storagePath)) uniqueUploads.set(asset.storagePath, asset)
    }
    const uploadStates = new Map()
    for (const asset of uniqueUploads.values()) {
      const result = await upload(asset)
      uploadStates.set(asset.storagePath, result.state)
    }

    for (const asset of plan.assets) {
      const record = {
        demo_site_id: siteId,
        revision_number: revision,
        kind: asset.kind,
        label: asset.label,
        public_url: asset.publicUrl,
        storage_path: asset.storagePath,
        mime_type: asset.mimeType,
        alt_text: asset.altText,
        sort_order: asset.sortOrder,
        width: asset.width,
        height: asset.height,
        duration_seconds: asset.durationSeconds,
        sha256: asset.sha256,
      }
      await rest('demo_site_assets?on_conflict=demo_site_id,revision_number,kind,public_url', {
        method: 'POST',
        body: record,
        prefer: 'resolution=merge-duplicates,return=representation',
      })
    }

    const desiredUrls = new Set(plan.assets.map((asset) => `${asset.kind}:${asset.publicUrl}`))
    const priorAssets = await rest(`demo_site_assets?demo_site_id=eq.${siteId}&revision_number=eq.${revision}&select=id,kind,public_url`)
    for (const stale of priorAssets.filter((asset) => !desiredUrls.has(`${asset.kind}:${asset.public_url}`))) {
      await rest(`demo_site_assets?id=eq.${stale.id}`, {method: 'DELETE', prefer: 'return=minimal'})
    }

    const cover = plan.assets.find((asset) => asset.kind === 'cover')
    await rest(`demo_sites?id=eq.${siteId}`, {method: 'PATCH', body: {
      title: plan.manifest.name,
      slug: plan.manifest.slug,
      short_description: 'Estúdio de Pilates fictício apresentado com leveza, precisão e uma experiência institucional profundamente humana.',
      description_md: '## Precisão que respira\n\nAlento é uma demonstração institucional fictícia de um estúdio de Pilates contemporâneo. A experiência apresenta método, modalidades, ambiente, instrutores, benefícios, depoimentos ilustrativos e contato por e-mail, sem sistema de agendamento.\n\nMarca, pessoas, endereço, horários, contatos e relatos são dados mockados.',
      category: 'Saúde, bem-estar e movimento',
      tags: ['pilates', 'estúdio de movimento', 'bem-estar', 'site institucional'],
      stack: ['React', 'TypeScript', 'Vite', 'Playwright', 'Remotion'],
      public_prompt_md: plan.prompt,
      demo_url: plan.manifest.deployment.productionUrl,
      contact_url: `${plan.manifest.deployment.productionUrl}/#contato`,
      cover_image_url: cover.publicUrl,
      status: 'review',
      visibility: 'private',
      featured: false,
      published_at: null,
      scheduled_at: null,
    }})

    const now = new Date().toISOString()
    await rest('demo_site_operations?on_conflict=demo_site_id', {
      method: 'POST',
      prefer: 'resolution=merge-duplicates,return=representation',
      body: {
        demo_site_id: siteId,
        current_revision_number: revision,
        repository_url: plan.manifest.source.repository,
        repository_visibility: plan.delivery.source.visibility,
        default_branch: plan.manifest.source.defaultBranch,
        current_commit_sha: plan.currentCommit,
        local_repo_path: '../alento-pilates-demo',
        manifest_path: 'demo-manifest.json',
        prompt_path: plan.manifest.source.generationPrompt,
        vercel_project_id: plan.vercel.projectId,
        vercel_project_name: plan.vercel.projectName,
        deployment_id: plan.delivery.deployment.deploymentId,
        deployment_url: plan.manifest.deployment.productionUrl,
        build_status: 'ready',
        qa_status: 'passed',
        qa_report: plan.qa,
        last_error: null,
        last_run_at: now,
        factory_version: FACTORY_VERSION,
        factory_status: 'generating',
      },
    })

    const priorRevision = revisionRows[0]
    const artifactManifest = {
      schemaVersion: 1,
      projectRef: PROJECT_REF,
      revision,
      sourceCommitSha: plan.currentCommit,
      productionUrl: plan.manifest.deployment.productionUrl,
      manifest: {path: 'demo-manifest.json', sha256: plan.hashes.manifest},
      prompt: {path: plan.manifest.source.generationPrompt, sha256: plan.hashes.prompt},
      qa: {path: plan.manifest.media.qaReport, sha256: plan.hashes.qaReport, videoGate: true},
      assets: plan.assets.map((asset) => ({kind: asset.kind, label: asset.label, publicUrl: asset.publicUrl, storagePath: asset.storagePath, sha256: asset.sha256, width: asset.width, height: asset.height, durationSeconds: asset.durationSeconds})),
    }
    await rest('demo_site_revisions?on_conflict=demo_site_id,revision_number', {
      method: 'POST',
      prefer: 'resolution=merge-duplicates,return=representation',
      body: {
        demo_site_id: siteId,
        revision_number: revision,
        source_commit_sha: plan.currentCommit,
        deployment_id: plan.delivery.deployment.deploymentId,
        deployment_url: plan.manifest.deployment.productionUrl,
        prompt_sha256: plan.hashes.prompt,
        manifest_sha256: plan.hashes.manifest,
        generation_prompt_md: plan.prompt,
        change_request_md: priorRevision?.change_request_md?.trim() ? priorRevision.change_request_md : HUMAN_REQUEST,
        change_summary_md: 'Nova demo institucional Alento criada, publicada tecnicamente, capturada em produção, renderizada e aprovada no QA final, sem sistema de agendamento.',
        artifact_manifest: artifactManifest,
        qa_report: plan.qa,
        status: 'generated',
      },
    })

    await rest('rpc/prepare_demo_site_review', {method: 'POST', body: {p_demo_site_id: siteId}})
    const final = await verifyFinalState(plan)
    const completedAt = new Date().toISOString()
    const uploadValues = [...uploadStates.values()]
    const [completedRun] = await rest(`demo_factory_runs?id=eq.${runId}`, {method: 'PATCH', body: {
      status: 'succeeded',
      demo_site_id: siteId,
      reference_code: PROJECT_REF,
      attempt,
      report: {
        schemaVersion: 1,
        phase: 'completed',
        completedPhases: ['identity', 'repository', 'build', 'deploy', 'capture', 'render', 'production_qa', 'upload', 'sync'],
        projectRef: PROJECT_REF,
        revision,
        sourceCommitSha: plan.currentCommit,
        productionUrl: plan.manifest.deployment.productionUrl,
        reviewPrepared: true,
        published: false,
        hashes: plan.hashes,
        assets: {records: plan.assets.length, objectsUploaded: uploadValues.filter((state) => state === 'uploaded').length, objectsReused: uploadValues.filter((state) => state === 'reused').length},
        qa: {passed: plan.qa.summary.passed, failed: 0, videoGate: true},
      },
      error_message: null,
      completed_at: completedAt,
    }})
    return {ok: true, mutationPerformed: true, idempotentReuse: false, projectRef: PROJECT_REF, revision, run: {id: completedRun.id, status: completedRun.status, attempt}, final, assets: {records: plan.assets.length, uploaded: uploadValues.filter((state) => state === 'uploaded').length, reused: uploadValues.filter((state) => state === 'reused').length}}
  } catch (error) {
    const message = sanitize(error instanceof Error ? error.message : String(error)).slice(0, 4000)
    const completedAt = new Date().toISOString()
    try { await rest(`demo_sites?id=eq.${siteId}`, {method: 'PATCH', body: {status: 'review', visibility: 'private', featured: false, published_at: null, scheduled_at: null}}) } catch {}
    try { await rest(`demo_site_operations?demo_site_id=eq.${siteId}`, {method: 'PATCH', body: {factory_status: 'qa_failed', qa_status: 'failed', last_error: message, last_run_at: completedAt}}) } catch {}
    try { await rest(`demo_site_revisions?demo_site_id=eq.${siteId}&revision_number=eq.${revision}`, {method: 'PATCH', body: {status: 'qa_failed', qa_report: plan.qa}}) } catch {}
    try { await rest(`demo_factory_runs?id=eq.${runId}`, {method: 'PATCH', body: {status: 'failed', report: {schemaVersion: 1, phase: 'sync_failed', projectRef: PROJECT_REF, revision}, error_message: message, completed_at: completedAt}}) } catch {}
    throw new Error(message)
  }
}

try {
  const result = await execute()
  if (jsonOutput) console.log(JSON.stringify(result, null, 2))
  else if (result.mode === 'dry-run') {
    console.log(`DRY-RUN OK — ${result.projectRef} / revisão ${result.revision}; ${result.assets.length} registros de asset; nenhuma mutação.`)
  } else {
    console.log(`SYNC OK — ${result.projectRef} / revisão ${result.revision}`)
    console.log(result.idempotentReuse ? 'Run já concluída e estado final verificado; nenhuma mutação repetida.' : `Run ${result.run.id} concluída; ${result.assets.records} assets persistidos.`)
    console.log('Estado final: review/private + ready_for_review. Nenhuma publicação editorial foi executada.')
  }
} catch (error) {
  console.error(`SYNC BLOQUEADO: ${sanitize(error instanceof Error ? error.message : String(error))}`)
  process.exitCode = 1
}
