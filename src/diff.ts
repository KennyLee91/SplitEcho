export type Segment = { changed: boolean; text: string }

// Word-level longest common subsequence. Keep punctuation and whitespace
// in the sequence so the displayed diff can reconstruct either original.
function words(s: string) {
  return (
    s.match(
      /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]|(?:(?![\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}])[\p{L}\p{M}\p{N}])+|\s+|./gu
    ) ?? []
  )
}
export function diff(a: string, b: string): [Segment[], Segment[]] {
  if (a === b) return [[{ changed: false, text: a }], [{ changed: false, text: b }]]
  const x = words(a),
    y = words(b)
  const out: [Segment[], Segment[]] = [[], []]
  function push(side: 0 | 1, text: string, changed: boolean) {
    if (!text) return
    const prev = out[side].at(-1)
    if (prev?.changed === changed) prev.text += text
    else out[side].push({ text, changed })
  }
  // Limit work for long code or CJK rows. Keep the common boundaries.
  if ((x.length + 1) * (y.length + 1) > 500_000) {
    let head = 0,
      tail = 0
    while (head < Math.min(x.length, y.length) && x[head] === y[head]) head++
    while (head + tail < Math.min(x.length, y.length) && x.at(-1 - tail) === y.at(-1 - tail)) tail++
    for (const side of [0, 1] as const) {
      const v = side ? y : x
      push(side, v.slice(0, head).join(''), false)
      push(side, v.slice(head, v.length - tail).join(''), true)
      push(side, v.slice(v.length - tail).join(''), false)
    }
    return out
  }
  const w = y.length + 1,
    table = new Uint16Array((x.length + 1) * w)
  for (let i = x.length - 1; i >= 0; i--)
    for (let j = y.length - 1; j >= 0; j--) {
      const k = i * w + j
      table[k] = x[i] === y[j] ? table[k + w + 1] + 1 : Math.max(table[k + w], table[k + 1])
    }
  let i = 0,
    j = 0
  while (i < x.length || j < y.length) {
    const k = i * w + j
    if (i < x.length && j < y.length && x[i] === y[j]) {
      push(0, x[i++], false)
      push(1, y[j++], false)
    } else if (j === y.length || (i < x.length && table[k + w] >= table[k + 1])) push(0, x[i++], true)
    else push(1, y[j++], true)
  }
  return out
}
