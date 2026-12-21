import { decode } from './input.ts'

export const clipLimit = 1_500_000

// This optional network read is only offered on a public-file URL and only
// runs on the dedicated button. Never forward query strings, fragments,
// browser cookies or arbitrary origins to the raw file host.
export function rawFile(url: string) {
  try {
    const u = new URL(url)
    if (u.origin !== 'https://github.com' || u.username || u.password) return
    const m = u.pathname.match(
      /^\/([\w.-]+)\/([\w.-]+)\/blob\/(.+\/[^/]+\.(csv|tsv|txt|jsonl|ndjson))$/i
    )
    if (!m) return
    const name = decodeURIComponent(m[3].split('/').at(-1)!)
    return { name, url: 'https://raw.githubusercontent.com/' + m[1] + '/' + m[2] + '/' + m[3] }
  } catch {
    return
  }
}

export async function fetchText(url: string) {
  const response = await fetch(url, {
    credentials: 'omit',
    referrerPolicy: 'no-referrer',
    redirect: 'error',
    signal: AbortSignal.timeout(15000),
  })
  if (!response.ok || !response.body) throw new Error('NETWORK')
  if (Number(response.headers.get('content-length')) > clipLimit) {
    await response.body.cancel()
    throw new Error('CLIP')
  }
  const chunks: Uint8Array[] = []
  const reader = response.body.getReader()
  let size = 0
  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    size += value.length
    if (size > clipLimit) {
      await reader.cancel()
      throw new Error('CLIP')
    }
    chunks.push(value)
  }
  const all = new Uint8Array(size)
  let pos = 0
  for (const bytes of chunks) {
    all.set(bytes, pos)
    pos += bytes.length
  }
  return decode(all)
}

// Injected as an isolated function after a click. Never inspect form fields.
export function readSelection() {
  return window.getSelection()?.toString() || ''
}
