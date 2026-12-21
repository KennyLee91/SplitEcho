import { MIN } from './engine.ts'
import { el } from './common.ts'

export const fmt = (n: number) => n.toLocaleString('en-US')
export function draw(bins: number[], p: number, zh: boolean) {
  const w = 600,
    h = 113,
    base = 129
  const step = 10 ** Math.max(0, Math.floor(Math.log10(bins[MIN] || 1)) - 1)
  const peak = Math.ceil((bins[MIN] || 1) / step) * step
  const x = (v: number) => ((v - MIN) / (100 - MIN)) * w
  const y = (v: number) => base - (bins[v] / peak) * h
  const line = bins
    .slice(MIN)
    .map((_, i) => `${x(i + MIN)},${y(i + MIN).toFixed(2)}`)
    .join(' L')
  const current = x(p),
    top = y(p)
  const ticks = [60, 70, 80, 90, 100]
  const label = fmt(bins[p])
  const bx = Math.min(w - 52, Math.max(0, current - 26))
  const by = top < 35 ? top + 13 : top - 35
  const levels = bins[MIN] > 2 ? [0, Math.round(peak / 2), peak] : bins[MIN] ? [0, peak] : [0]
  el('curve').innerHTML = `<svg viewBox="0 0 600 155" preserveAspectRatio="none" aria-hidden="true">
    <defs>
      <linearGradient id="wash" x1="0" y1="0" x2="0" y2="1" gradientUnits="objectBoundingBox">
      <stop offset="0%" stop-color="#7663ed" stop-opacity=".3"/><stop offset="100%" stop-color="#7663ed" stop-opacity=".03"/></linearGradient>
    </defs>
    ${levels
      .map((v) => base - (h * v) / peak)
      .map(
        (y) =>
          `<line x1="0" y1="${y}" x2="600" y2="${y}" stroke="#e3e3ed" stroke-dasharray="${y === base ? '0' : '4 4'}"/>`
      )
      .join('')}
    <path d="M0,${base} L${line} L600,${base} Z" fill="url(#wash)"/>
    <path d="M${line}" stroke="#5c49de" stroke-width="2.8" fill="none" stroke-linejoin="round" stroke-linecap="round" vector-effect="non-scaling-stroke"/>
    <path d="M${current},5 V129" stroke="#5c49de" stroke-width="1.6" stroke-dasharray="4 3" />
    <circle cx="${current}" cy="${top}" r="6" fill="#5c49de" stroke="white" stroke-width="2.5"/>
    </svg>
    ${levels.map((v) => `<span class="axis-value" style="top:${(base - (h * v) / peak) / 1.55}%">${fmt(v)}</span>`).join('')}
    <span class="point-value" style="left:${(bx + 26) / 6}%;top:${by / 1.55}%">${label}</span>
    ${ticks.map((v) => `<span class="tick ${v === p ? 'on' : ''}" style="left:${x(v) / 6}%">${v}%</span>`).join('')}`
  const slider = el<HTMLInputElement>('threshold')
  slider.value = String(p)
  slider.setAttribute('aria-valuetext', p + '% · ' + label + (zh ? ' 条待检查' : ' rows to review'))
  el('pct').textContent = p + '%'
  el<HTMLButtonElement>('minus').disabled = p <= MIN
  el<HTMLButtonElement>('plus').disabled = p >= 100
}
