import { chromium } from 'playwright-core'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { createHash } from 'node:crypto'
import { unzipSync } from 'fflate'
import assert from 'node:assert/strict'

export const demo = pathToFileURL(resolve('SplitEcho.html')).href
export const out = resolve('test/output')
mkdirSync(out, { recursive: true })
export async function start({ locale = 'en-US', extension = true, width = 1360, height = 900 } = {}) {
  const dir = resolve(out, 'unpacked')
  mkdirSync(dir, { recursive: true })
  if (extension) {
    const zip = unzipSync(readFileSync('SplitEcho.zip'))
    for (const [name, buf] of Object.entries(zip)) {
      assert.match(name, /^[\w.-]+\.(html|css|js|json|png|txt)$/)
      writeFileSync(resolve(dir, name), buf)
    }
  }
  const context = await chromium.launchPersistentContext('', {
    channel: process.env.BROWSER_CHANNEL || (process.platform === 'win32' ? 'msedge' : 'chromium'),
    // The debug flag permits Extensions.triggerAction in this disposable test profile only.
    args: extension
      ? [
          '--enable-unsafe-extension-debugging',
          '--disable-extensions-except=' + dir,
          '--load-extension=' + dir,
        ]
      : [],
    viewport: { width, height },
    locale,
    headless: true,
    acceptDownloads: true,
  })
  const errors = []
  function listen(page) {
    page.setDefaultTimeout(10000)
    page.on('pageerror', (e) => errors.push(e.message))
    page.on('console', (m) => {
      if (m.type() === 'error' && /^(chrome-extension|file):/.test(m.location().url))
        errors.push(m.text())
    })
  }
  context.on('page', listen)
  context.pages().forEach(listen)
  const page = context.pages()[0] || (await context.newPage())
  // Unpacked, keyless builds get a deterministic Chromium ID from their absolute path.
  const win = process.platform === 'win32'
  const path = win ? dir[0].toUpperCase() + dir.slice(1) : dir
  const id = createHash('sha256')
    .update(path, win ? 'utf16le' : 'utf8')
    .digest('hex')
    .slice(0, 32)
    .replace(/./g, (h) => String.fromCharCode(97 + parseInt(h, 16)))
  return { page, context, errors, base: 'chrome-extension://' + id + '/' }
}
