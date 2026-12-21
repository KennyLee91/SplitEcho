import { build } from 'esbuild'
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { zipSync } from 'fflate'
import { createHash } from 'node:crypto'
import { PNG } from 'pngjs'

const read = (path) => readFileSync(path, 'utf8')
const write = (path, body) => writeFileSync(path, body)
const digest = (buf) => createHash('sha256').update(buf).digest('hex')
const sample = readFileSync('src/banking77.gz')
const checksums = [
  'b06e26ac675513959a63135f11b94ea7786ed02da65db93a5650d8838cbc664b',
  'd12d6e3bc4c3103966ae786dc435913c0c563dfa328f5a3646d0e62cfeeb474d',
]
const csv = JSON.parse(gunzipSync(sample))
if (csv.length !== 2 || csv.some((s, i) => digest(s) !== checksums[i]))
  throw Error('Fixture checksum mismatch')
const data = { SAMPLE_GZ: JSON.stringify(sample.toString('base64')) }
const bundle = async (file, define = {}, node = false) =>
  (
    await build({
      entryPoints: ['src/' + file],
      bundle: true,
      write: false,
      minify: !node,
      legalComments: 'none',
      format: node ? 'esm' : 'iife',
      platform: node ? 'node' : 'browser',
      target: node ? 'node24' : 'chrome116',
      define,
    })
  ).outputFiles[0].text

function icon(size) {
  const png = new PNG({ width: size, height: size })
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const rgba = [0, 0, 0, 0]
      for (let j = 0; j < 16; j++) {
        const a = (40 * (x + ((j % 4) + 0.5) / 4)) / size,
          b = (40 * (y + (Math.floor(j / 4) + 0.5) / 4)) / size
        if (Math.hypot(Math.max(0, Math.abs(a - 20) - 8), Math.max(0, Math.abs(b - 20) - 8)) > 12)
          continue
        const left = Math.abs(Math.hypot(a - 15, b - 20) - 8.2) < 2
        const right = Math.abs(Math.hypot(a - 25, b - 20) - 8.2) < 2
        const rgb =
          left && (!right || b < 20) ? [255, 255, 255] : right ? [158, 250, 218] : [81, 67, 220]
        rgb.forEach((v, k) => (rgba[k] += v))
        rgba[3]++
      }
      const offset = 4 * (y * size + x)
      for (let k = 0; k < 3; k++) png.data[offset + k] = Math.round(rgba[k] / (rgba[3] || 1))
      png.data[offset + 3] = Math.round((255 * rgba[3]) / 16)
    }
  return PNG.sync.write(png)
}
const worker = await bundle('worker.ts')
const style = read('src/style.css')
const script = await bundle('app.ts', { ...data, WORKER: JSON.stringify(worker) })
const logo = icon(48).toString('base64')
const start =
  '<!doctype html><html lang="en"><head><meta charset="utf-8">' +
  '<meta name="viewport" content="width=device-width,initial-scale=1">' +
  '<meta name="referrer" content="no-referrer"><title>SplitEcho · Check train–test overlap</title>' +
  '<meta name="description" content="See which test examples resemble your training data. Inspect every match and export a text-free report. Runs in your browser.">' +
  '<meta property="og:title" content="SplitEcho · Can different sentences score 100%?">' +
  '<meta property="og:description" content="Inspect 13,083 real examples. Adjust the threshold and compare matched text.">' +
  '<meta property="og:image" content="https://kennylee91.github.io/SplitEcho/social.png">' +
  '<meta name="twitter:card" content="summary_large_image">' +
  '<link rel="icon" href="data:image/png;base64,' +
  logo +
  '">'
const body =
  '</head><body><div id="app"></div><noscript>Enable JavaScript for local analysis.</noscript>'
const csp =
  "<meta http-equiv=\"Content-Security-Policy\" content=\"default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; worker-src blob:; img-src data:; base-uri 'none'; form-action 'none'\">"
const html =
  start +
  csp +
  '<style>' +
  style +
  '</style>' +
  body +
  '<script>' +
  script +
  '</script></body></html>\n'
mkdirSync('docs', { recursive: true })
mkdirSync('dist', { recursive: true })
write('SplitEcho.html', html)
write('docs/index.html', html)
write('splitecho.mjs', await bundle('cli.mjs', data, true))

const files = {
  'manifest.json': read('manifest.json'),
  'index.html':
    start +
    '<link rel="stylesheet" href="style.css">' +
    body +
    '<script src="app.js"></script></body></html>',
  'style.css': style,
  'app.js': await bundle('app.ts', { ...data, WORKER: '""' }),
  'worker.js': worker,
  'popup.html': read('src/popup.html'),
  'popup.js': await bundle('popup.ts'),
  'NOTICE.txt': read('NOTICE.md'),
  'CC-BY-4.0.txt': read('src/CC-BY-4.0.txt'),
}
for (const size of [16, 32, 48, 128]) files[size + '.png'] = icon(size)
const zip = {}
for (const [key, bytes] of Object.entries(files)) {
  const buf = typeof bytes === 'string' ? Buffer.from(bytes) : bytes
  write('dist/' + key, buf)
  zip[key] = [buf, { mtime: new Date(2000, 0, 1) }]
}
write('SplitEcho.zip', zipSync(zip, { level: 9 }))
for (const path of ['SplitEcho.zip', 'SplitEcho.html', 'splitecho.mjs']) {
  const buf = readFileSync(path)
  console.log(digest(buf), path, buf.length)
}
