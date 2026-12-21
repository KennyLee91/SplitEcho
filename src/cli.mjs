#!/usr/bin/env node
import { readFileSync, statSync } from 'node:fs'
import { parseArgs } from 'node:util'
import { gunzipSync } from 'node:zlib'
import { compare, group, evidence, MIN } from './engine.ts'
import { infer, parse, select, decode, maxBytes, errorText } from './input.ts'

const usage = [
  'SplitEcho 1.0.0  ·  local text overlap audit',
  '',
  '  node splitecho.mjs TRAIN TEST [options]',
  '  node splitecho.mjs --demo [options]',
  '',
  '  --text FIELD    --label FIELD       override detected columns, use - for no label',
  '  --format auto|csv|tsv|jsonl|lines   files should be UTF-8',
  '  --train-text / --test-text          per-split overrides, also -label and -format',
  '  --threshold N                       inclusive percentage, 60–100, default 85',
  '  --json                              machine-readable report without raw text',
  '  --fail-on literal|normalized|similar|label-diff',
  '                                      exit 1 on a match at or above this level',
  '',
  'Exit 0 for success, 1 for a triggered gate and 2 for invalid input or failure.',
  'The built-in BANKING77 sample is © PolyAI Limited, CC BY 4.0.',
  'https://github.com/KennyLee91/SplitEcho/blob/main/NOTICE.md',
].join('\n')

function run() {
  const str = { type: 'string' },
    bool = { type: 'boolean' }
  const { values: opts, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      text: str,
      label: str,
      format: str,
      threshold: str,
      'fail-on': str,
      json: bool,
      help: bool,
      demo: bool,
      'train-text': str,
      'test-text': str,
      'train-label': str,
      'test-label': str,
      'train-format': str,
      'test-format': str,
    },
  })
  if (opts.help) return console.log(usage)
  const gate = opts['fail-on']
  if (
    positionals.length !== (opts.demo ? 0 : 2) ||
    (gate !== undefined && !['literal', 'normalized', 'similar', 'label-diff'].includes(gate))
  ) {
    throw new Error('USAGE')
  }
  const percent = Number(opts.threshold ?? 85)
  if (!Number.isInteger(percent) || percent < MIN || percent > 100) throw new Error('THRESHOLD')
  const sample = opts.demo
    ? JSON.parse(
        gunzipSync(
          typeof SAMPLE_GZ === 'string'
            ? Buffer.from(SAMPLE_GZ, 'base64')
            : readFileSync(new URL('./banking77.gz', import.meta.url))
        ).toString('utf8')
      )
    : null
  function load(side, index) {
    const name = sample ? side + '.csv' : positionals[index]
    const opt = (k) => opts[side + '-' + k] ?? opts[k]
    if (!sample && statSync(name).size > maxBytes) throw new Error('SIZE')
    const raw = sample ? sample[index] : decode(readFileSync(name))
    const table = parse(raw, opt('format') ?? 'auto', name)
    const columns = infer(table.fields)
    if (opt('text') !== undefined) columns.text = opt('text')
    if (opt('label') !== undefined) columns.label = opt('label') === '-' ? '' : opt('label')
    else if (columns.text === columns.label) columns.label = ''
    if (!opts.json)
      console.error(
        side +
          ' · ' +
          table.format +
          ' · text ' +
          JSON.stringify(columns.text) +
          ' · label ' +
          (columns.label ? JSON.stringify(columns.label) : '—')
      )
    return select(table, columns)
  }
  const train = load('train', 0),
    test = load('test', 1)
  const result = compare(train.rows, test.rows, percent)
  const rows = group(result, percent)
  const report = evidence(train.rows, test.rows, rows, percent, {
    train: train.skipped,
    test: test.skipped,
  })
  const c = report.counts
  if (opts.json) console.log(JSON.stringify(report))
  else {
    console.log(
      report.trainRows + ' train × ' + report.testRows + ' test · threshold ≥ ' + percent + '%'
    )
    console.log(
      c.flagged +
        ' test rows to review · ' +
        c.pairs +
        ' pairs · ' +
        c.labelDiff +
        ' rows with label differences'
    )
    console.log(
      c.literal + ' literal · ' + c.normalized + ' normalized only · ' + c.similar + ' similar only'
    )
    console.log(
      'Skipped ' +
        train.skipped +
        ' train and ' +
        test.skipped +
        ' test records with missing or blank text.'
    )
  }
  const triggered = {
    literal: c.literal,
    normalized: c.literal + c.normalized,
    similar: c.flagged,
    'label-diff': c.labelDiff,
  }
  if (gate && triggered[gate]) process.exitCode = 1
}
try {
  run()
} catch (e) {
  console.error(
    e.message === 'USAGE' || e.code?.startsWith('ERR_PARSE_ARGS')
      ? usage
      : 'SplitEcho · ' + (e.code ? 'Could not read input (' + e.code + ').' : errorText(e))
  )
  process.exitCode = 2
}
