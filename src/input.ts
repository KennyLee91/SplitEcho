import { limits, normalize, type Row } from './engine.ts'

export type Format = 'auto' | 'csv' | 'tsv' | 'jsonl' | 'lines'
export type Table = { fields: string[]; data: string[][]; format: Format }
export type Mapping = { text: string; label: string }
export type Split = { rows: Row[]; skipped: number }
export const maxBytes = 6 * 1024 * 1024

// One physical newline can occur *inside* a quoted field. Keep it as-is,
// and use one-based data record numbers throughout the UI and reports.
export function delimited(s: string, sep: string) {
  const rows: string[][] = []
  let row: string[] = [],
    value = '',
    quoted = false,
    closed = false,
    start = true
  function push() {
    row.push(value)
    if (row.length > 256) throw new Error('WIDE')
    value = ''
    start = true
    closed = false
  }
  function finish() {
    push()
    rows.push(row)
    if (rows.length > limits.rows + 1) throw new Error('ROWS')
    row = []
  }
  for (let i = 0; i < s.length; i++) {
    const c = s[i]
    if (quoted) {
      if (c !== '"') value += c
      else if (s[i + 1] === '"') {
        value += '"'
        i++
      } else {
        quoted = false
        closed = true
      }
    } else if (c === sep) push()
    else if (c === '\n' || c === '\r') {
      finish()
      if (c === '\r' && s[i + 1] === '\n') i++
    } else if (c === '"' && start) {
      quoted = true
      start = false
    } else if (closed || c === '"') throw new Error('BAD_CSV|' + (rows.length + 1))
    else {
      value += c
      start = false
    }
  }
  if (quoted) throw new Error('BAD_CSV|' + (rows.length + 1))
  if (!start || row.length || value) finish()
  return rows
}

const textNames = [
  'text',
  'sentence',
  'query',
  'utterance',
  'prompt',
  'question',
  'message',
  'input',
  'content',
  'review',
  'title',
  'instruction',
  'document',
  'body',
  'description',
  '文本',
  '问题',
  '内容',
  '句子',
  '提问',
  '输入',
]
const labelNames = [
  'label',
  'category',
  'class',
  'intent',
  'target',
  'sentiment',
  'answer',
  'output',
  '标签',
  '分类',
  '类别',
  '意图',
]

export function infer(fields: string[]): Mapping {
  function find(keys: string[]) {
    for (const key of keys) {
      const name = fields.find((f) => f.toLowerCase() === key)
      if (name) return name
    }
    return ''
  }
  const label = find(labelNames)
  const text =
    find(textNames) ||
    fields.find((f) => f !== label && !/^(id|index|#|row|split)$/i.test(f)) ||
    fields[0]
  return { text, label: label !== text ? label : '' }
}

function detect(s: string, name: string): Format {
  if (/\.(jsonl|ndjson)$/i.test(name)) return 'jsonl'
  if (/\.tsv$/i.test(name)) return 'tsv'
  if (/\.csv$/i.test(name)) return 'csv'
  if (/\.txt$/i.test(name)) return 'lines'
  const first = s.split(/\r\n?|\n/, 1)[0].trim()
  if (first.startsWith('{')) return 'jsonl'
  if (first.includes('\t')) return 'tsv'
  if (
    first.includes(',') &&
    first.split(',').some((f) => textNames.includes(f.replaceAll('"', '').trim().toLowerCase()))
  )
    return 'csv'
  return 'lines'
}

export function parse(raw: string, mode: Format = 'auto', name = ''): Table {
  if (raw.length > maxBytes || new TextEncoder().encode(raw).length > maxBytes) throw new Error('SIZE')
  const s = raw.replace(/^\uFEFF/u, '')
  if (!s.trim()) throw new Error('EMPTY')
  if (s.includes('\0')) throw new Error('ENCODING')
  const format = mode === 'auto' ? detect(s, name) : mode
  if (format === 'csv' || format === 'tsv') {
    const data = delimited(s, format === 'csv' ? ',' : '\t')
    const fields = data.shift()!.map((f) => f.trim())
    if (fields.some((f) => !f) || fields.length !== new Set(fields).size) throw new Error('HEADER')
    data.forEach((r, i) => {
      if (r.length === 1 && !r[0].trim()) data[i] = fields.map(() => '')
      else if (r.length !== fields.length) throw new Error('WIDTH|' + (i + 1))
    })
    if (!data.length) throw new Error('EMPTY')
    return { fields, data, format }
  }
  const lines = s.split(/\r\n?|\n/)
  if (lines.at(-1) === '') lines.pop()
  if (lines.length > limits.rows) throw new Error('ROWS')
  if (format === 'lines') return { fields: ['text'], data: lines.map((t) => [t]), format }
  if (format !== 'jsonl') throw new Error('FORMAT')
  const keys = new Set<string>()
  const objects = lines.map((line, i): Record<string, unknown> => {
    if (!line.trim()) return {}
    let item
    try {
      item = JSON.parse(line)
    } catch {
      throw new Error('BAD_JSON|' + (i + 1))
    }
    if (!item || typeof item !== 'object' || Array.isArray(item)) throw new Error('BAD_JSON|' + (i + 1))
    for (const [k, v] of Object.entries(item)) {
      if (k && v != null && typeof v !== 'object') keys.add(k)
      if (keys.size > 256) throw new Error('WIDE')
    }
    return item
  })
  const fields = Array.from(keys)
  if (!fields.length) throw new Error('HEADER')
  const data = objects.map((o) =>
    fields.map((k) => {
      const v = Object.hasOwn(o, k) ? o[k] : null
      if (v == null || typeof v === 'object') return ''
      return String(v)
    })
  )
  return { fields, data, format }
}

export function select(table: Table, mapping = infer(table.fields)): Split {
  const text = table.fields.indexOf(mapping.text)
  const label = mapping.label ? table.fields.indexOf(mapping.label) : -1
  if (text < 0 || (mapping.label && (label < 0 || label === text))) throw new Error('MAPPING')
  const rows: Row[] = []
  table.data.forEach((r, i) => {
    if (!normalize(r[text])) return
    rows.push({ text: r[text], label: label < 0 ? '' : r[label], n: i + 1 })
  })
  if (!rows.length) throw new Error('EMPTY')
  return { rows, skipped: table.data.length - rows.length }
}

export function decode(buf: ArrayBuffer | Uint8Array) {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(buf)
  } catch {
    throw new Error('ENCODING')
  }
}

const errors: Record<string, [string, string]> = {
  EMPTY: [
    'No nonblank text rows. Check the text column and format.',
    '没有非空文本。请检查文本列和格式。',
  ],
  EMPTY_ROW: ['Remove blank text before comparing.', '请先去除空文本。'],
  BAD_CSV: ['Invalid quoting at record @ (including header).', '第 @ 条记录的引号格式有误（含表头）。'],
  BAD_JSON: ['Expected a JSON object on line @.', '第 @ 行需要是一个 JSON 对象。'],
  HEADER: [
    'Use unique, nonempty field names and at least one scalar field.',
    '请使用非空且唯一的列名，并至少保留一个简单字段。',
  ],
  WIDTH: ['Column count differs from the header at data record @.', '第 @ 条数据的列数与表头不同。'],
  WIDE: ['Limit each input to 256 columns.', '每份数据最多支持 256 列。'],
  ENCODING: ['Save as plain UTF-8 text without NUL bytes.', '请保存为不含空字符的 UTF-8 纯文本。'],
  MAPPING: [
    'Choose an existing text column and a separate label column, or no label.',
    '请选择有效的文本列，标签列可留空且不能与文本列相同。',
  ],
  FORMAT: ['Unknown file format.', '无法识别文件格式。'],
  THRESHOLD: ['Use an integer threshold from 60 to 100.', '阈值应为 60 到 100 的整数。'],
  SIZE: ['Limit each input to 6 MiB.', '每份数据最多 6 MiB。'],
  ROWS: ['Limit each input to 50,000 records.', '每份数据最多 50,000 条记录。'],
  LONG: [
    'One normalized row exceeds 16,384 UTF-16 units.',
    '有一条归一化文本超过 16,384 个 UTF-16 单元。',
  ],
  CHARS: [
    'Combined normalized text exceeds 3 million UTF-16 units. Compare smaller batches.',
    '归一化文本合计超过 300 万个 UTF-16 单元，请分批检查。',
  ],
  PAIRS: [
    'More than 250,000 pairs at the scan floor. Split the input into smaller batches.',
    '扫描下限处超过 25 万对，请分批检查。',
  ],
  DENSE: [
    'Too many shared prefixes. Try smaller batches or remove boilerplate.',
    '共有前缀过多，请分批或先移除重复的模板文字。',
  ],
  WORKER: [
    'The comparison could not start. Try a current Chrome or Edge browser.',
    '无法启动比对，请使用新版 Chrome 或 Edge。',
  ],
  FILE: ['Could not read the file. Select it again.', '无法读取文件，请重新选择。'],
}
export function errorText(error: unknown, zh = false) {
  const [key, n] = (error instanceof Error ? error.message : String(error)).split('|')
  return (
    errors[key]?.[zh ? 1 : 0] ??
    (zh ? '处理失败，请检查输入。' : 'Could not process the input. Check the format.')
  ).replace('@', n ?? '?')
}
