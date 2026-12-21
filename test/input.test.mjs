import { test } from 'node:test'
import assert from 'node:assert/strict'
import { parse, select, infer, decode, maxBytes } from '../src/input.ts'
import { execFileSync, spawnSync } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'

test('CSV preserves escaped quotes, embedded CRLF, BOM, whitespace and record numbers', () => {
  const table = parse('\ufefftext,category\r\n"a, ""b""\r\nc",xyz\r\n\r\n hi ,a\n')
  assert.equal(table.format, 'csv')
  assert.deepEqual(select(table), {
    skipped: 1,
    rows: [
      { n: 1, text: 'a, "b"\r\nc', label: 'xyz' },
      { n: 3, text: ' hi ', label: 'a' },
    ],
  })
  assert.deepEqual(select(parse('id\t文本\t类别\n1\t你好\t问候')).rows, [
    { n: 1, text: '你好', label: '问候' },
  ])
})
test('JSONL handles disjoint keys, nested metadata, null and blank records', () => {
  const t = parse(
    '{"text":"a","extra":{},"label":0}\n\n{"q":42,"text":null}\n{"text":"b","label":false}\n'
  )
  assert.deepEqual(t.fields, ['text', 'label', 'q'])
  assert.deepEqual(select(t), {
    skipped: 2,
    rows: [
      { n: 1, text: 'a', label: '0' },
      { n: 4, text: 'b', label: 'false' },
    ],
  })
  assert.equal(select(t, { text: 'q', label: '' }).rows[0].text, '42')
  assert.equal(
    select(parse('{"__proto__":"abc"}\n{"text":"x"}'), { text: '__proto__', label: '' }).rows.length,
    1
  )
})
test('plain text can include commas, title-like strings and tabs', () => {
  const data = parse('hi, friend\r\n世界\t中文\n\nend!', 'auto', 'example.txt')
  assert.equal(data.format, 'lines')
  assert.deepEqual(
    select(data).rows.map((r) => r.text),
    ['hi, friend', '世界\t中文', 'end!']
  )
  assert.equal(select(data).skipped, 1)
  assert.deepEqual(infer(['ID', 'body', 'label']), { text: 'body', label: 'label' })
  assert.equal(select(parse('text\nabc', 'auto', 'test.csv')).rows[0].text, 'abc')
})
test('malformed inputs never yield a partial comparison', () => {
  for (const [input, pattern] of [
    ['text,other\n"open,foo', /BAD_CSV/],
    ['a,b\n"abc"d,q', /BAD_CSV/],
    ['a,b\nx"y,z', /BAD_CSV/],
    ['field,field\nabc,a', /HEADER/],
    ['x,y\na,b,c', /WIDTH/],
    ['text,y\na', /WIDTH/],
    ['text,\na,b', /HEADER/],
    ['text,y\n', /EMPTY/],
    ['\0abc', /ENCODING/],
  ]) {
    assert.throws(() => parse(input, 'csv'), pattern)
  }
  assert.throws(() => parse('[2]', 'jsonl'), /BAD_JSON/)
  assert.throws(() => parse('{1}'), /BAD_JSON/)
  assert.throws(() => parse('x'.repeat(maxBytes + 1)), /SIZE/)
  assert.throws(() => select(parse('one'), { text: 'none', label: '' }), /MAPPING/)
  assert.throws(() => decode(Uint8Array.from([0xff, 0xfe, 0x12])), /ENCODING/)
})
test('standalone CLI offers text-free JSON, mixed formats and distinct exit codes', () => {
  const out = 'test/output'
  mkdirSync(out, { recursive: true })
  const p = out + '/a.csv',
    q = out + '/b.jsonl'
  writeFileSync(p, 'id,query,category\n1,PRIVATE-needle,A\n2,Second phrase,B\n')
  writeFileSync(q, '{"question":"private-needle","label":"C"}\n{"question":"extra"}')
  const run = (...args) =>
    spawnSync(process.execPath, ['splitecho.mjs', p, q, ...args], { encoding: 'utf8' })
  const result = run('--json', '--fail-on', 'literal')
  assert.equal(result.status, 0, result.stderr)
  assert.equal(JSON.parse(result.stdout).counts.normalized, 1)
  assert.doesNotMatch(result.stdout, /needle|phrase/i)
  for (const x of ['normalized', 'similar', 'label-diff']) assert.equal(run('--fail-on', x).status, 1)
  assert.equal(run('--fail-on', 'label-diff', '--label', '-').status, 0)
  for (const args of [
    ['--threshold', '0'],
    ['--train-text', 'absent'],
    ['--nope'],
    ['--fail-on', 'maybe'],
  ])
    assert.equal(run(...args).status, 2)
  const sample = JSON.parse(
    execFileSync(process.execPath, ['splitecho.mjs', '--demo', '--json', '--threshold', '90'])
  )
  assert.equal(sample.counts.flagged, 35)
})
