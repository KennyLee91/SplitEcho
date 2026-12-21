import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { compare, group, curve, counts, trigrams, normalize, evidence } from '../src/engine.ts'
import { parse, select } from '../src/input.ts'
import { diff } from '../src/diff.ts'

const row = (text, label = '', n = 1) => ({ text, label, n })
function exhaustive(train, test, p) {
  const pairs = []
  for (const [b, t] of test.entries())
    for (const [a, r] of train.entries()) {
      const x = trigrams(normalize(r.text)),
        y = trigrams(normalize(t.text))
      const shared = [...x].filter((v) => y.has(v)).length
      const union = new Set([...x, ...y]).size
      if (shared * 100 < p * union) continue
      const kind =
        r.text === t.text
          ? 'literal'
          : normalize(r.text) === normalize(t.text)
            ? 'normalized'
            : 'similar'
      pairs.push({
        a,
        b,
        shared,
        union,
        kind,
        labelDiff: !!(r.label.trim() && t.label.trim() && r.label.trim() !== t.label.trim()),
      })
    }
  return pairs
}

test('prefix join agrees with all-pairs search on 2500 seeded split pairs', () => {
  let seed = 20261221
  const random = (n) => {
    seed = (1664525 * seed + 1013904223) >>> 0
    return seed % n
  }
  const alphabet = Array.from('abcdeABCDE💡🙂 ａ国文!?éッ')
  function phrase() {
    return 'x' + Array.from({ length: random(34) }, () => alphabet[random(alphabet.length)]).join('')
  }
  const byId = (x, y) => x.b - y.b || x.a - y.a
  for (let i = 0; i < 2500; i++) {
    const first = phrase()
    const variants = [
      first,
      first + 'xy',
      first.toUpperCase(),
      first.trim(),
      first.replace('x', 'y'),
      first + first,
      first.slice(0, -1) || 'x',
      phrase(),
      'ababa',
      'babab',
      '   ' + first + '\t',
    ]
    function batch() {
      return Array.from({ length: 1 + random(9) }, (_, n) =>
        row(variants[random(variants.length)], ['', 'a', 'b'][random(3)], n + 1)
      )
    }
    const a = batch(),
      b = batch(),
      p = 60 + random(41)
    const result = compare(a, b, p)
    const expected = exhaustive(a, b, p)
    assert.deepEqual([...result.pairs].sort(byId), expected, 'seeded case ' + i + ' at ' + p)
    const bins = curve(result)
    for (const cut of [p, Math.ceil((p + 100) / 2), 100]) {
      const matches = expected.filter((r) => 100 * r.shared >= cut * r.union)
      const rows = group(result, cut)
      assert.equal(bins[cut], new Set(matches.map((x) => x.b)).size)
      assert.equal(bins[cut], rows.length)
      assert.equal(counts(rows).pairs, matches.length)
    }
  }
})

test('normalization, Unicode code points and short text', () => {
  assert.equal(normalize(' \uFF21\t\u00a0e\u0301 \n  中！ '), 'a é 中!')
  assert.deepEqual([...trigrams('a😀bc')], ['a😀b', '😀bc'])
  assert.deepEqual([...trigrams('😀a')], ['😀a'])
  assert.equal(compare([row('Ab')], [row('ab')], 100).pairs[0].kind, 'normalized')
  assert.equal(compare([row('abc')], [row('abcd')]).pairs.length, 0)
})

test('one test row gets one strongest class, overlapping label filter inspects every pair', () => {
  const a = [row('ababa', 'b'), row('BABAB', 'a'), row('babab', 'a')]
  const b = [row('babab', 'a')]
  const g = group(compare(a, b), 100)
  assert.deepEqual(
    g[0].pairs.map((p) => p.kind),
    ['literal', 'normalized', 'similar']
  )
  assert.deepEqual(counts(g), {
    flagged: 1,
    literal: 1,
    normalized: 0,
    similar: 0,
    labelDiff: 1,
    pairs: 3,
  })
  assert.equal(group(compare([row('ababa')], b), 100)[0].kind, 'similar')
  assert.equal(compare([row('text')], [row('text', 'a')]).pairs[0].labelDiff, false)
})

test('threshold uses exact fractions, including equality', () => {
  const a = [row('abcdef')],
    b = [row('abcdefg')]
  const result = compare(a, b, 80)
  assert.equal(group(result, 80).length, 1)
  assert.equal(group(result, 81).length, 0)
  for (const p of [0, 59, 70.1, NaN, 101]) assert.throws(() => compare(a, b, p), /THRESHOLD/)
  assert.throws(() => group(result, 79), /THRESHOLD/)
})

test('report schema contains no raw labels or excerpts', () => {
  const a = [row('do not print this', 'private', 3)]
  const r = evidence(a, a, group(compare(a, a), 85), 85, { train: 2, test: 2 })
  assert.equal(r.matches[0].train, 3)
  assert.doesNotMatch(JSON.stringify(r), /do not print this|private/)
})
test('resource limits fail instead of silently truncating', () => {
  assert.throws(() => compare([], []), /EMPTY/)
  assert.throws(() => compare([row(' ')], [row('x')]), /EMPTY_ROW/)
  assert.throws(() => compare([row('a'.repeat(16385))], [row('x')]), /LONG/)
  assert.throws(() => compare(Array(50001).fill(row('x')), [row('x')]), /ROWS/)
  assert.throws(() => compare(Array(501).fill(row('ab')), Array(501).fill(row('AB'))), /PAIRS/)
})
test('visible diff reconstructs each original even in fallback mode', () => {
  for (const [a, b] of [
    ['  Hi, new!\n', 'Hi new!'],
    ['中文例子', '中文句子'],
    ['😀!', '!😀'],
    ['same', 'same'],
    ['x '.repeat(1100), 'y '.repeat(1000)],
  ]) {
    const d = diff(a, b)
    assert.deepEqual(
      d.map((v) => v.map((x) => x.text).join('')),
      [a, b]
    )
    assert.deepEqual(
      ...d.map((v) =>
        v
          .filter((x) => !x.changed)
          .map((x) => x.text)
          .join('')
      )
    )
  }
})
test('pinned BANKING77 data and curve agree at every integer cutoff', () => {
  const [a, b] = JSON.parse(gunzipSync(readFileSync('src/banking77.gz'))).map(
    (s) => select(parse(s, 'csv')).rows
  )
  assert.deepEqual([a.length, b.length], [10003, 3080])
  const result = compare(a, b)
  const bins = curve(result)
  assert.equal(result.stats.possible, 30809240)
  assert.ok(result.stats.verified < result.stats.possible / 5)
  for (let p = 60; p <= 100; p++) assert.equal(bins[p], group(result, p).length)
  assert.deepEqual(counts(group(result, 85)), {
    flagged: 108,
    literal: 0,
    normalized: 7,
    similar: 101,
    labelDiff: 5,
    pairs: 118,
  })
  assert.deepEqual(counts(group(result, 100)), {
    flagged: 9,
    literal: 0,
    normalized: 7,
    similar: 2,
    labelDiff: 0,
    pairs: 9,
  })
  const example = group(result, 100).find((r) => r.b === 897)
  assert.deepEqual(example.pairs[0], {
    a: 2950,
    b: 897,
    kind: 'similar',
    shared: 39,
    union: 39,
    labelDiff: false,
  })
})
