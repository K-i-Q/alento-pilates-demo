import {execFileSync, spawnSync} from 'node:child_process'
import {createHash} from 'node:crypto'
import {promises as fs} from 'node:fs'
import path from 'node:path'
import {fileURLToPath} from 'node:url'

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const flag = (name) => {
  const direct = process.argv.find((value) => value.startsWith(`${name}=`))
  if (direct) return direct.slice(name.length + 1)
  const index = process.argv.indexOf(name)
  return index >= 0 ? process.argv[index + 1] : undefined
}
const deploymentId = flag('--deployment-id')
const productionUrl = flag('--production-url')
const revisionInput = flag('--revision') ?? '1'
if (!/^\d+$/.test(revisionInput) || Number(revisionInput) < 1) throw new Error('Informe --revision como inteiro positivo.')
const revision = Number(revisionInput)
if (!deploymentId || !productionUrl) throw new Error('Informe --deployment-id e --production-url.')

const readBuffer = (relativePath) => fs.readFile(path.join(projectRoot, relativePath))
const readJson = async (relativePath) => JSON.parse((await readBuffer(relativePath)).toString('utf8'))
const sha256 = (buffer) => createHash('sha256').update(buffer).digest('hex')
const normalizeUrl = (value) => {
  const url = new URL(value)
  return `${url.origin}${url.pathname.replace(/\/+$/, '') || '/'}`
}
const pngDimensions = (buffer) => {
  if (buffer.length < 24 || buffer.subarray(0, 8).toString('hex') !== '89504e470d0a1a0a') return null
  return {width: buffer.readUInt32BE(16), height: buffer.readUInt32BE(20)}
}

const manifest = await readJson('demo-manifest.json')
const qa = await readJson(manifest.media.qaReport)
const audit = await readJson('artifacts/qa/video-audit.json')
if (manifest.projectRef !== 'OTS-DEMO-0009' || manifest.media.compositionId !== 'AlentoShowcase') {
  throw new Error('Manifesto não corresponde ao contrato OTS-DEMO-0009 / AlentoShowcase.')
}
if (normalizeUrl(productionUrl) !== normalizeUrl(manifest.deployment.productionUrl) || normalizeUrl(qa.url) !== normalizeUrl(productionUrl)) {
  throw new Error('Deployment, manifesto e QA precisam usar a mesma URL estável.')
}
if (qa.targetMode !== 'production' || qa.videoGate?.passed !== true || qa.finalGate?.passed !== true || qa.summary?.failed !== 0) {
  throw new Error('QA final, URL de produção, build e gate de vídeo precisam estar aprovados.')
}
if (audit.approved !== true || audit.sourceVideo?.sha256 !== qa.videoGate.sourceVideoSha256) {
  throw new Error('A auditoria de enquadramento aprovada não corresponde ao vídeo final.')
}

const sourceCommitSha = execFileSync('git', ['rev-parse', 'HEAD'], {cwd: projectRoot, encoding: 'utf8'}).trim()
const status = execFileSync('git', ['status', '--porcelain=v1'], {cwd: projectRoot, encoding: 'utf8'}).trim()
if (status) throw new Error(`Repositório precisa estar limpo antes da entrega: ${status}`)
if (audit.sourceCommitSha !== sourceCommitSha) throw new Error('Commit atual diverge da auditoria final.')
execFileSync('git', ['ls-files', '--error-unmatch', manifest.source.generationPrompt], {cwd: projectRoot, stdio: 'ignore'})

const vercel = await readJson('.vercel/project.json')
if (vercel.projectName !== manifest.deployment.projectName) throw new Error('Projeto Vercel diverge do manifesto.')

const screenshotNames = (await fs.readdir(path.join(projectRoot, manifest.media.screenshotsDir)))
  .filter((name) => name.endsWith('.png'))
  .sort()
const desktopNames = screenshotNames.filter((name) => name.startsWith('desktop-'))
const mobileNames = screenshotNames.filter((name) => name.startsWith('mobile-'))
if (!desktopNames.includes('desktop-home-full.png') || !desktopNames.includes('desktop-hero.png')) {
  throw new Error('Capturas desktop obrigatórias ausentes.')
}
if (!mobileNames.includes('mobile-home-full.png') || !mobileNames.includes('mobile-hero.png')) {
  throw new Error('Capturas mobile obrigatórias ausentes.')
}

const makeImageRecord = async (filename) => {
  const relativePath = `${manifest.media.screenshotsDir}/${filename}`
  const buffer = await readBuffer(relativePath)
  const dimensions = pngDimensions(buffer)
  if (!dimensions) throw new Error(`PNG inválido: ${relativePath}`)
  return {path: relativePath, sha256: sha256(buffer), sizeBytes: buffer.length, ...dimensions}
}
const desktop = await Promise.all(desktopNames.map(makeImageRecord))
const mobile = await Promise.all(mobileNames.map(makeImageRecord))

const videoBuffer = await readBuffer(manifest.media.videoOutput)
const probeResult = spawnSync('ffprobe', [
  '-v', 'error',
  '-show_entries', 'stream=codec_type,codec_name,width,height,avg_frame_rate,pix_fmt',
  '-show_entries', 'format=duration',
  '-of', 'json',
  path.join(projectRoot, manifest.media.videoOutput),
], {cwd: projectRoot, encoding: 'utf8'})
if (probeResult.status !== 0) throw new Error(`ffprobe falhou: ${(probeResult.stderr || '').trim()}`)
const videoProbe = JSON.parse(probeResult.stdout)
const videoStream = videoProbe.streams?.find((stream) => stream.codec_type === 'video')
const durationSeconds = Number(videoProbe.format?.duration)
if (videoStream?.width !== 1920 || videoStream?.height !== 1080 || !(durationSeconds >= 12 && durationSeconds <= 60)) {
  throw new Error('MP4 final inválido para entrega.')
}

const manifestBuffer = await readBuffer('demo-manifest.json')
const promptBuffer = await readBuffer(manifest.source.generationPrompt)
const qaBuffer = await readBuffer(manifest.media.qaReport)
const auditBuffer = await readBuffer('artifacts/qa/video-audit.json')
const videoHash = sha256(videoBuffer)
if (videoHash !== audit.sourceVideo.sha256) throw new Error('Hash do vídeo diverge da auditoria aprovada.')

const delivery = {
  schemaVersion: 1,
  projectRef: manifest.projectRef,
  revision,
  createdAt: new Date().toISOString(),
  source: {
    repository: manifest.source.repository,
    visibility: 'public',
    defaultBranch: manifest.source.defaultBranch,
    commit: sourceCommitSha,
  },
  productionUrl: manifest.deployment.productionUrl,
  deployment: {deploymentId, productionUrl: manifest.deployment.productionUrl},
  vercel: {projectId: vercel.projectId, projectName: vercel.projectName},
  screenshots: {desktop, mobile},
  video: {
    path: manifest.media.videoOutput,
    sha256: videoHash,
    sizeBytes: videoBuffer.length,
    codec: videoStream.codec_name,
    pixelFormat: videoStream.pix_fmt,
    frameRate: videoStream.avg_frame_rate,
    width: videoStream.width,
    height: videoStream.height,
    durationSeconds,
  },
  qa: {
    path: manifest.media.qaReport,
    sha256: sha256(qaBuffer),
    passed: qa.summary.passed,
    failed: qa.summary.failed,
    build: qa.finalGate.buildCommand,
    productionUrlVerified: qa.finalGate.productionUrl,
    videoGate: qa.videoGate.passed,
    videoAuditPath: 'artifacts/qa/video-audit.json',
    videoAuditSha256: sha256(auditBuffer),
  },
  hashes: {
    manifest: sha256(manifestBuffer),
    prompt: sha256(promptBuffer),
    qaReport: sha256(qaBuffer),
    videoAudit: sha256(auditBuffer),
    video: videoHash,
  },
}

await fs.mkdir(path.join(projectRoot, 'artifacts'), {recursive: true})
await fs.writeFile(path.join(projectRoot, 'artifacts', 'delivery-manifest.json'), `${JSON.stringify(delivery, null, 2)}\n`)
console.log(JSON.stringify(delivery, null, 2))
