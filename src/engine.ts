/** Deterministic cross-split similarity join. No input text is written to disk here. */
export type Row = { n: number; text: string; label: string }
export const types = ['literal', 'normalized', 'similar'] as const
export type Kind = (typeof types)[number]
export type Pair = {
  a: number
  b: number
  shared: number
  union: number
  kind: Kind
  labelDiff: boolean
}
export type Group = { b: number; pairs: Pair[]; kind: Kind; labelDiff: boolean }
export type Result = {
  pairs: Pair[]
  floor: number
  stats: { possible: number; verified: number; visits: number; grams: number }
}
export const limits = {
  rows: 50_000,
  chars: 3_000_000,
  rowChars: 16_384,
  pairs: 250_000,
  visits: 50_000_000,
}
export const MIN = 60

export function normalize(text: string) {
  return text.normalize('NFKC').toLowerCase().replace(/\s+/gu, ' ').trim()
}

export function trigrams(text: string): Set<string> {
  const chars = Array.from(text)
  if (chars.length < 3) return new Set([text])
  const grams = new Set<string>()
  for (let j = 2; j < chars.length; j++) grams.add(chars[j - 2] + chars[j - 1] + chars[j])
  return grams
}

function checkPercent(p: number, min = MIN) {
  if (!Number.isInteger(p) || p < min || p > 100) throw new Error('THRESHOLD')
}

function prefix(size: number, p: number) {
  return size - Math.ceil((size * p) / 100) + 1
}

// Both arrays are sorted by the same total order. Stop once the best
// possible intersection is below the integer bound for this pair.
function intersect(x: number[], y: number[], p: number): number {
  const needed = Math.ceil(((x.length + y.length) * p) / (100 + p))
  let i = 0,
    j = 0,
    common = 0
  while (i < x.length && j < y.length) {
    if (common + Math.min(x.length - i, y.length - j) < needed) return 0
    if (x[i] === y[j]) {
      i++
      j++
      common++
    } else if (x[i] < y[j]) i++
    else j++
  }
  return common
}

export function compare(train: Row[], test: Row[], floor = MIN): Result {
  checkPercent(floor)
  if (!train.length || !test.length) throw new Error('EMPTY')
  if (Math.max(train.length, test.length) > limits.rows) throw new Error('ROWS')
  const stats = { possible: train.length * test.length, verified: 0, visits: 0, grams: 0 }
  const dictionary = new Map<string, number>()
  const freq: number[] = []
  let chars = 0
  function encode(row: Row) {
    const key = normalize(row.text)
    if (!key) throw new Error('EMPTY_ROW')
    if (key.length > limits.rowChars) throw new Error('LONG')
    chars += key.length
    if (chars > limits.chars) throw new Error('CHARS')
    const ids: number[] = []
    for (const gram of trigrams(key)) {
      let id = dictionary.get(gram)
      if (id === undefined) {
        id = freq.length
        dictionary.set(gram, id)
        freq.push(0)
      }
      freq[id]++
      ids.push(id)
    }
    return { key, ids }
  }
  const left = train.map(encode),
    right = test.map(encode)
  stats.grams = freq.length
  dictionary.clear()
  // Order rare trigrams first to keep posting lists short. The index
  // and the probe must use the very same ordering, even on frequency ties.
  const rank = new Uint32Array(freq.length)
  freq
    .map((_, i) => i)
    .sort((a, b) => freq[a] - freq[b] || a - b)
    .forEach((id, i) => {
      rank[id] = i
    })
  function order(ids: number[]) {
    for (let j = 0; j < ids.length; j++) ids[j] = rank[ids[j]]
    ids.sort((a, b) => a - b)
  }
  const index = new Map<number, number[]>()
  left.forEach(({ ids }, a) => {
    order(ids)
    const stop = prefix(ids.length, floor)
    for (let k = 0; k < stop; k++) {
      const postings = index.get(ids[k])
      if (postings) postings.push(a)
      else index.set(ids[k], [a])
    }
  })
  const seen = new Uint32Array(train.length)
  const pairs: Pair[] = []
  right.forEach(({ key, ids: y }, b) => {
    order(y)
    const stop = prefix(y.length, floor)
    for (let k = 0; k < stop; k++) {
      const postings = index.get(y[k])
      if (!postings) continue
      stats.visits += postings.length
      if (stats.visits > limits.visits) throw new Error('DENSE')
      for (const a of postings) {
        if (seen[a] === b + 1) continue
        seen[a] = b + 1
        const x = left[a].ids
        if (Math.min(x.length, y.length) * 100 < floor * Math.max(x.length, y.length)) continue
        stats.verified++
        const shared = intersect(x, y, floor)
        const union = x.length + y.length - shared
        if (100 * shared < floor * union) continue
        if (pairs.length >= limits.pairs) throw new Error('PAIRS')
        const l = train[a].label.trim(),
          r = test[b].label.trim()
        pairs.push({
          a,
          b,
          shared,
          union,
          kind:
            train[a].text === test[b].text ? 'literal' : left[a].key === key ? 'normalized' : 'similar',
          labelDiff: !!(l && r && l !== r),
        })
      }
    }
  })
  pairs.sort(
    (x, y) =>
      x.b - y.b ||
      types.indexOf(x.kind) - types.indexOf(y.kind) ||
      y.shared * x.union - x.shared * y.union ||
      x.a - y.a
  )
  return { pairs, stats, floor }
}

export const score = (pair: Pair) => (100 * pair.shared) / pair.union

export function group(result: Result, percent: number): Group[] {
  checkPercent(percent, result.floor)
  const rows: Group[] = []
  for (const pair of result.pairs) {
    if (100 * pair.shared < percent * pair.union) continue
    let row = rows.at(-1)
    if (!row || row.b !== pair.b) {
      row = { b: pair.b, pairs: [], kind: pair.kind, labelDiff: false }
      rows.push(row)
    }
    row.pairs.push(pair)
    row.labelDiff ||= pair.labelDiff
  }
  return rows
}

export function counts(rows: Group[]) {
  const c = { flagged: rows.length, literal: 0, normalized: 0, similar: 0, labelDiff: 0, pairs: 0 }
  for (const row of rows) {
    c[row.kind]++
    if (row.labelDiff) c.labelDiff++
    c.pairs += row.pairs.length
  }
  return c
}

// Histogram of the best score per test row, then a suffix sum.
export function curve(result: Result) {
  const bins = new Array<number>(101).fill(0)
  let previous = -1
  for (const pair of result.pairs) {
    if (pair.b === previous) continue
    previous = pair.b
    bins[Math.floor(score(pair))]++
  }
  for (let t = 99; t >= result.floor; t--) bins[t] += bins[t + 1]
  return bins
}

export function evidence(
  train: Row[],
  test: Row[],
  rows: Group[],
  threshold: number,
  skipped = { train: 0, test: 0 }
) {
  return {
    schema: 'splitecho/v1',
    method:
      'NFKC + lowercase + collapsed whitespace + trim | Unicode code point trigram sets | Jaccard >= thresholdPercent / 100',
    thresholdPercent: threshold,
    trainRows: train.length,
    testRows: test.length,
    skipped,
    counts: counts(rows),
    matches: rows.flatMap((r) =>
      r.pairs.map((p) => ({
        test: test[p.b].n,
        train: train[p.a].n,
        kind: p.kind,
        shared: p.shared,
        union: p.union,
        labelDiff: p.labelDiff,
      }))
    ),
  }
}
