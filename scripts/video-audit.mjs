import {execFileSync, spawnSync} from 'node:child_process'
import {createHash} from 'node:crypto'
import {promises as fs} from 'node:fs'
import path from 'node:path'
import {fileURLToPath} from 'node:url'

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const manifest = JSON.parse(await fs.readFile(path.join(projectRoot, 'demo-manifest.json'), 'utf8'))
const videoPath = path.join(projectRoot, manifest.media.videoOutput)
const outputDir = path.join(projectRoot, 'artifacts', 'qa', 'video-frames')
const reportPath = path.join(projectRoot, 'artifacts', 'qa', 'video-audit.json')
const sceneNames = ['hero', 'method', 'modalities', 'space', 'instructors', 'benefits', 'testimonials', 'contact']

if (manifest.projectRef !== 'OTS-DEMO-0009' || manifest.media.compositionId !== 'AlentoShowcase') {
  throw new Error('Manifesto não corresponde ao contrato OTS-DEMO-0009 / AlentoShowcase.')
}

const run = (command, args, options = {}) => {
  const result = spawnSync(command, args, {cwd: projectRoot, encoding: 'utf8', ...options})
  if (result.error) throw result.error
  if (result.status !== 0) {
    throw new Error(`${command} falhou (${result.status}): ${(result.stderr || result.stdout || '').trim()}`)
  }
  return result.stdout
}

const parseRate = (value) => {
  const [numerator, denominator = '1'] = String(value ?? '').split('/').map(Number)
  return denominator ? numerator / denominator : NaN
}

const videoBuffer = await fs.readFile(videoPath)
const videoSha256 = createHash('sha256').update(videoBuffer).digest('hex')
const probe = JSON.parse(run('ffprobe', [
  '-v', 'error',
  '-count_frames',
  '-show_entries', 'stream=codec_type,codec_name,width,height,avg_frame_rate,r_frame_rate,nb_frames,nb_read_frames,pix_fmt',
  '-show_entries', 'format=duration',
  '-of', 'json',
  videoPath,
]))
const videoStream = probe.streams?.find((stream) => stream.codec_type === 'video')
if (!videoStream) throw new Error('ffprobe não encontrou stream de vídeo no MP4 final.')

const fps = parseRate(videoStream.avg_frame_rate || videoStream.r_frame_rate)
const durationSeconds = Number(probe.format?.duration)
const reportedFrames = Number(videoStream.nb_read_frames || videoStream.nb_frames)
const durationFrames = Math.round(durationSeconds * fps)
const totalFrames = Number.isInteger(reportedFrames) && reportedFrames > 0 ? reportedFrames : durationFrames

if (videoStream.width !== 1920 || videoStream.height !== 1080) throw new Error('O vídeo final precisa medir 1920×1080.')
if (!Number.isFinite(fps) || Math.abs(fps - 30) > 0.01) throw new Error(`O vídeo final precisa usar 30 fps; recebido: ${fps}.`)
if (!Number.isFinite(durationSeconds) || durationSeconds < 12 || durationSeconds > 60) {
  throw new Error(`Duração inesperada para o showcase: ${durationSeconds || 'indisponível'} s.`)
}
if (!Number.isInteger(totalFrames) || totalFrames < sceneNames.length * 3) throw new Error('Número de frames inválido.')
if (totalFrames % sceneNames.length !== 0) {
  throw new Error(`A timeline deve dividir ${totalFrames} frames igualmente entre as ${sceneNames.length} cenas.`)
}

const sceneFrames = totalFrames / sceneNames.length
const framesToInspect = new Map()
const addFrame = (frame, label) => {
  if (frame < 0 || frame >= totalFrames) return
  const labels = framesToInspect.get(frame) ?? []
  if (!labels.includes(label)) labels.push(label)
  framesToInspect.set(frame, labels)
}

const scenes = sceneNames.map((scene, sceneIndex) => {
  const start = sceneIndex * sceneFrames
  const endExclusive = start + sceneFrames
  addFrame(start, `${scene}:entry`)
  addFrame(start + Math.floor(sceneFrames / 2), `${scene}:middle`)
  addFrame(endExclusive - 1, `${scene}:exit`)
  return {id: scene, index: sceneIndex, start, endExclusive}
})

const transitions = scenes.slice(1).map((scene, index) => {
  const boundary = scene.start
  const id = `${scenes[index].id}-to-${scene.id}`
  addFrame(boundary - 1, `${id}:before`)
  addFrame(boundary, `${id}:at`)
  addFrame(boundary + 1, `${id}:after`)
  return {id, outgoing: scenes[index].id, incoming: scene.id, boundary, inspectedFrames: [boundary - 1, boundary, boundary + 1]}
})

await fs.rm(outputDir, {recursive: true, force: true})
await fs.mkdir(outputDir, {recursive: true})

const samples = []
for (const [frame, labels] of [...framesToInspect].sort((a, b) => a[0] - b[0])) {
  const filename = `frame-${String(frame).padStart(5, '0')}.png`
  const output = path.join(outputDir, filename)
  run('ffmpeg', [
    '-hide_banner', '-loglevel', 'error',
    '-i', videoPath,
    '-vf', `select=eq(n\\,${frame})`,
    '-frames:v', '1',
    '-y', output,
  ])
  const stat = await fs.stat(output)
  if (stat.size < 15_000) throw new Error(`Frame de auditoria suspeito ou vazio: ${filename}`)
  samples.push({frame, labels, relativePath: path.relative(projectRoot, output), sizeBytes: stat.size})
}

const currentCommit = execFileSync('git', ['rev-parse', 'HEAD'], {cwd: projectRoot, encoding: 'utf8'}).trim()
const report = {
  schemaVersion: 1,
  projectRef: manifest.projectRef,
  composition: manifest.media.compositionId,
  sourceCommitSha: currentCommit,
  sourceVideo: {
    path: manifest.media.videoOutput,
    sha256: videoSha256,
    sizeBytes: videoBuffer.length,
  },
  generatedAt: new Date().toISOString(),
  dimensions: {width: videoStream.width, height: videoStream.height},
  codec: videoStream.codec_name,
  pixelFormat: videoStream.pix_fmt,
  fps,
  durationSeconds,
  durationInFrames: totalFrames,
  sceneFrames,
  scenes,
  transitions,
  sourcePolicy: 'As oito fontes do showcase são capturas atuais 1440×900 do deployment final e devem ser exibidas sem deformação.',
  framingPolicy: 'Interfaces usam object-fit: contain; textos da composição ocupam slots próprios e permanecem na safe area.',
  transitionPolicy: 'Cada limite é comprovado pelo frame imediatamente anterior, pelo frame do limite e pelo imediatamente posterior.',
  samples,
  technicalChecks: [
    {name: 'dimensões 1920×1080', passed: videoStream.width === 1920 && videoStream.height === 1080},
    {name: 'taxa de 30 fps', passed: Math.abs(fps - 30) <= 0.01},
    {name: 'oito cenas com duração uniforme', passed: scenes.length === 8 && totalFrames % 8 === 0},
    {name: 'entrada, meio e saída de todas as cenas', passed: scenes.every((scene) => ['entry', 'middle', 'exit'].every((phase) => samples.some((sample) => sample.labels.includes(`${scene.id}:${phase}`))))},
    {name: 'antes, limite e depois de cada transição', passed: transitions.every((transition) => ['before', 'at', 'after'].every((phase) => samples.some((sample) => sample.labels.includes(`${transition.id}:${phase}`))))},
  ],
  approved: false,
  approvedAt: null,
  approvalNote: null,
}

await fs.mkdir(path.dirname(reportPath), {recursive: true})
await fs.writeFile(reportPath, `${JSON.stringify(report, null, 2)}\n`)
console.log(`Auditoria renderizada: ${samples.length} frames, ${scenes.length} cenas e ${transitions.length} transições.`)
console.log(`Inspecione em tamanho normal: ${path.relative(projectRoot, outputDir)}`)
