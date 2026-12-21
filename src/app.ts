import {
  counts,
  curve,
  group,
  score,
  evidence,
  MIN,
  trigrams,
  normalize,
  type Result,
  type Group,
  type Row,
  type Pair,
} from './engine.ts'
import { parse, select, errorText } from './input.ts'
import {
  el,
  escape as esc,
  icon,
  mark,
  repo,
  live,
  dataset,
  locale,
  version,
  type Shelf,
} from './common.ts'
import { diff, type Segment } from './diff.ts'
import { draw, fmt } from './chart.ts'
import { showImport, type Data } from './import.ts'

const params = new URLSearchParams(location.search)
const extension = location.protocol === 'chrome-extension:'
let zh = locale()
const t = (en: string, cn: string) => (zh ? cn : en)
const names = () => ({
  all: t('All', '全部'),
  literal: t('Exact', '逐字相同'),
  normalized: t('Normalized', '归一化相同'),
  similar: t('Similar', '近似'),
  labelDiff: t('Label differs', '标签不同'),
  saved: t('Flagged', '已标记'),
})
type Filter = keyof ReturnType<typeof names>
const filters: Filter[] = ['all', 'literal', 'normalized', 'similar', 'labelDiff', 'saved']
const requested = Number(params.get('t'))
let p = Number.isInteger(requested) && requested >= MIN && requested <= 100 ? requested : 85
let mode: Filter = 'all',
  query = '',
  selected = -1,
  pairIndex = 0
let data: Data,
  result: Result | undefined,
  bins: number[] = [],
  rows: Group[] = [],
  visible: Group[] = []
let worker: Worker | undefined,
  samplePromise: Promise<Data> | undefined,
  request = 0
let progress = false,
  failed = '',
  flagged = new Set<string>()
const root = el('app')
const sourceName = () => (data?.inputs ? t('Your data', '本地数据') : 'BANKING77')
const hasSample = () => !data?.inputs
const id = (m: Pair) => m.b + '/' + m.a
const current = () => visible.find((r) => r.b === selected)
const url = (href: string, text: string, cls = '') =>
  `<a class="${cls}" href="${href}" target="_blank" rel="noopener noreferrer">${text}</a>`
const switchLang = () => (zh ? 'English' : '中文')
const pairScore = (m: Pair) =>
  m.shared === m.union ? '100%' : (Math.floor((1000 * m.shared) / m.union) / 10).toFixed(1) + '%'
const square = (key: string, ico: 'left' | 'right' | 'x', label: string) =>
  `<button id="${key}" class="square" aria-label="${label}" title="${label}">${icon(ico)}</button>`

async function sample(): Promise<Data> {
  const bytes = Uint8Array.from(atob(SAMPLE_GZ), (c) => c.charCodeAt(0))
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))
  const [a, b] = await new Response(stream).json()
  return { train: select(parse(a, 'csv')), test: select(parse(b, 'csv')) }
}
function resetSelection() {
  selected = -1
  pairIndex = 0
  query = ''
  mode = 'all'
}

async function run(input?: Data) {
  const job = ++request
  worker?.terminate()
  result = undefined
  rows = []
  visible = []
  flagged.clear()
  resetSelection()
  progress = true
  failed = ''
  if (input) data = input
  render()
  try {
    const task = input ?? (await (samplePromise ??= sample()))
    if (job !== request) return
    data = task
    let path = 'worker.js'
    if (!extension) path = URL.createObjectURL(new Blob([WORKER], { type: 'text/javascript' }))
    try {
      worker = new Worker(path)
    } finally {
      if (!extension) URL.revokeObjectURL(path)
    }
    worker.onmessage = ({ data: answer }) => {
      if (job !== request) return
      worker?.terminate()
      if (answer.error) return fail(answer.error)
      result = answer.result as Result
      bins = curve(result)
      progress = false
      if (hasSample()) {
        const row = Number(params.get('row'))
        selected = Number.isInteger(row) && row > 0 ? row - 1 : 897
      }
      render()
    }
    worker.onerror = () => {
      if (job === request) fail('WORKER')
    }
    worker.postMessage({ train: data.train.rows, test: data.test.rows })
  } catch (e) {
    if (job === request) fail(e instanceof Error ? e.message : 'WORKER')
  }
}

function fail(message: string) {
  worker?.terminate()
  progress = false
  failed = message || 'WORKER'
  render()
}

function render() {
  document.documentElement.lang = zh ? 'zh-CN' : 'en'
  document.title = 'SplitEcho · ' + t('Train–test overlap', '训练集与测试集查重')
  root.innerHTML = `<header class="bar"><div class="wrap">
    <h1 class="brand">${mark}SplitEcho</h1><span class="bar-label">${t('Train–test overlap', '跨集文本查重')}</span>
    <div class="spacer"></div>
    <button id="privacy" class="local">${icon('shield')} ${t('Runs locally', '本地比对')}</button><span class="sep"></span>
    <button class="lang" id="lang">${switchLang()}</button>
    <a href="${repo}" class="github" target="_blank" rel="noopener noreferrer" aria-label="GitHub">${icon('github')}<span>GitHub</span></a>
    <button class="btn primary" id="import">${icon('upload')} ${t('Import data', '导入数据')}</button>
    </div></header>
    <main class="wrap" id="main">${
      result
        ? dashboard()
        : `<section class="load" role="status">${
            progress
              ? `<div class="spinner"></div><h2>${t('Comparing text locally…', '正在本地比对文本…')}</h2><button class="btn" id="cancel">${t('Cancel', '取消')}</button>`
              : `<h2>${t('Comparison stopped', '比对已停止')}</h2><p>${esc(failed ? errorText(failed, zh) : t('No results were saved.', '没有保存结果。'))}</p>
    <button class="btn" id="retry">${t('Edit inputs', '编辑输入')}</button> <button class="btn" id="reset">${t('Try sample', '体验示例')}</button>`
          }</section>`
    }</main>
    <footer class="wrap"><div>${t('Built for local review', '本地比对工具')} · SplitEcho v${version} · ${url(repo + '/blob/main/docs/method.md', t('Method & tests', '方法与测试'))}</div>
    <div>${hasSample() ? url(dataset, 'BANKING77 © PolyAI') + ' · ' + url('https://creativecommons.org/licenses/by/4.0/', 'CC BY 4.0') + ' · ' : ''}${url(repo + '/releases/latest', t('Get extension', '下载插件'))}</div></footer>
    <dialog id="dialog" aria-labelledby="dialogtitle"></dialog>`
  el('import').onclick = () => openImport()
  el('privacy').onclick = help
  el<HTMLButtonElement>('import').disabled = progress
  el<HTMLButtonElement>('privacy').disabled = progress
  el('lang').onclick = () => {
    zh = !zh
    if (!extension && location.protocol !== 'file:') {
      const here = new URL(location.href)
      here.searchParams.set('lang', zh ? 'zh' : 'en')
      history.replaceState(null, '', here)
    }
    render()
  }
  if (!result) {
    if (progress)
      el('cancel').onclick = () => {
        request++
        fail('')
      }
    else {
      el('retry').onclick = () => openImport()
      el('reset').onclick = backToSample
    }
    return
  }
  el('help').onclick = help
  el('export').onclick = exportsDialog
  el('source').onclick = hasSample() ? help : () => openImport()
  if (!hasSample()) el('reset').onclick = backToSample
  el<HTMLInputElement>('threshold').oninput = (e) =>
    change(Number((e.target as HTMLInputElement).value))
  el('minus').onclick = () => change(p - 1)
  el('plus').onclick = () => change(p + 1)
  el('tip').onclick = () => change(p === 100 ? 85 : 100)
  const search = el<HTMLInputElement>('search')
  search.value = query
  search.oninput = () => {
    query = search.value
    pairIndex = 0
    filterRows()
  }
  refresh()
}
function backToSample() {
  p = 85
  void run()
}
function openImport(shelf?: Shelf) {
  showImport(zh, shelf ?? data?.inputs ?? {}, (d) => {
    p = 85
    void run(d)
  })
}

function dashboard() {
  const a = data.train,
    b = data.test
  return `<div class="meta">
    <button id="source"><span class="sample">${hasSample() ? t('SAMPLE', '示例') : t('CUSTOM', '导入')}</span>${esc(sourceName())} ${icon(hasSample() ? 'info' : 'down')}</button>
    <div class="meta-count">${fmt(a.rows.length)} ${t('train', '条训练文本')} <span>×</span> ${fmt(b.rows.length)} ${t('test', '条测试文本')}
    ${a.skipped + b.skipped ? ` · ${a.skipped + b.skipped} ${t('skipped', '条已跳过')}` : ''}</div>
    <div class="spacer"></div>${hasSample() ? '' : `<button id="reset" class="link">${t('Try sample', '体验示例')}</button>`}
    <button id="help" class="link">${icon('info')}${t('How it works', '检测原理')}</button>
    <button id="export" class="btn">${icon('download')} ${t('Export', '导出')} ${icon('down')}</button>
  </div>
  <section class="overview" aria-label="${t('Audit summary', '比对概要')}">
    <div class="summary" id="summary" aria-live="polite"></div>
    <div class="plot">
      <div class="plot-header"><div><h2>${t('Similarity threshold', '相似度阈值')}</h2><div class="muted">${t('Drag to see how many test rows match', '拖动曲线查看达到阈值的测试集条数')}</div></div>
      <div class="stepper"><button id="minus" aria-label="${t('Decrease threshold', '降低阈值')}">−</button>
      <output for="threshold" id="pct"></output><button id="plus" aria-label="${t('Increase threshold', '提高阈值')}">+</button></div></div>
      <div class="graph"><div id="curve"></div><input type="range" min="60" max="100" step="1" id="threshold" aria-label="${t('Similarity threshold', '相似度阈值')}"></div>
    </div>
  </section>
  <div id="toolbar"><div id="filters" role="group" aria-label="${t('Filter matches', '筛选匹配')}"></div>
    <label class="search">${icon('find')}<input type="search" id="search" spellcheck="false" autocomplete="off" placeholder="${t('Search text or #row', '搜索文本或 #行号')}" aria-label="${t('Search pairs', '搜索匹配')}"></label></div>
  <section class="review">
    <div class="queue"><div class="queue-top" id="queue-top"></div>
    <div id="list" aria-label="${t('Matching test rows', '匹配的测试文本')}"></div></div>
    <div class="inspect" id="inspect"></div>
  </section>
  <div class="under"><span>${icon('info')} ${t('Similarity is a signal for review. It cannot establish leakage on its own.', '相似度仅用于筛选，单凭匹配无法判定数据泄漏。')}</span>
  <button class="link" id="tip"></button></div>`
}

function change(value: number) {
  p = Math.max(MIN, Math.min(100, value))
  pairIndex = 0
  refresh()
}
function refresh() {
  if (!result) return
  rows = group(result, p)
  const c = counts(rows),
    n = data.test.rows.length
  const perc = ((100 * c.flagged) / n).toFixed(2)
  el('summary').innerHTML =
    `<div class="eyebrow"><span class="pulse"></span>${t('TEST ROWS TO REVIEW', '待复核测试文本')}</div>
    <div class="count"><strong id="total">${fmt(c.flagged)}</strong><span>/ ${fmt(n)}</span></div>
    <div class="share">${zh ? '占测试集 ' : ''}<b>${perc}%</b> ${t('of test data', '')} <span>·</span> ${fmt(c.pairs)} ${t('matching pairs', '对匹配')}</div>
    <div class="breakdown">${(['literal', 'normalized', 'similar'] as const).map((k) => `<div><strong>${fmt(c[k])}</strong><span>${names()[k]}</span></div>`).join('')}</div>`
  draw(bins, p, zh)
  el('tip').innerHTML =
    p === 100 ? t('Return to 85%', '回到 85%') + ' ↺' : t('Try 100%', '试试 100%') + ' →'
  filterRows()
}

let page = 0
const perPage = 80
function filterRows() {
  const c = counts(rows)
  const saved = (r: Group) => r.pairs.some((m) => flagged.has(id(m)))
  const amounts = { all: c.flagged, ...c, saved: rows.filter(saved).length }
  const q = query.trim().toLowerCase()
  const match = (r: Row) =>
    !q || q === '#' + r.n || r.text.toLowerCase().includes(q) || r.label.toLowerCase().includes(q)
  visible = []
  for (const g of rows) {
    if (
      mode === 'saved'
        ? !saved(g)
        : mode === 'labelDiff'
          ? !g.labelDiff
          : mode !== 'all' && mode !== g.kind
    )
      continue
    const testMatches = match(data.test.rows[g.b])
    const pairs = g.pairs.filter(
      (m) =>
        (mode !== 'labelDiff' || m.labelDiff) &&
        (mode !== 'saved' || flagged.has(id(m))) &&
        (testMatches || match(data.train.rows[m.a]))
    )
    if (pairs.length) visible.push({ ...g, pairs })
  }
  visible.sort((x, y) => score(y.pairs[0]) - score(x.pairs[0]) || x.b - y.b)
  if (!current()) {
    selected = visible[0]?.b ?? -1
    pairIndex = 0
  }
  page = Math.max(0, Math.floor(visible.findIndex((g) => g.b === selected) / perPage))
  el('filters').innerHTML = filters
    .filter((k) => k !== 'saved' || flagged.size > 0 || mode === 'saved')
    .map(
      (k) =>
        `<button data-filter="${k}" aria-pressed="${mode === k}">${k === 'saved' ? icon('flag') : ''}${names()[k]} <span>${fmt(amounts[k])}</span></button>`
    )
    .join('')
  el('filters')
    .querySelectorAll<HTMLButtonElement>('button')
    .forEach((b) => {
      b.onclick = () => {
        mode = b.dataset.filter as Filter
        selected = -1
        pairIndex = 0
        filterRows()
        el('filters')
          .querySelector<HTMLButtonElement>('[aria-pressed=true]')
          ?.focus({ preventScroll: true })
      }
    })
  drawQueue()
  detail()
}

function drawQueue() {
  const total = visible.length
  const start = page * perPage,
    end = Math.min(total, start + perPage)
  el('queue-top').innerHTML =
    `<b>${t('Test rows', '测试文本')}<span>${fmt(total)}</span></b>` +
    (total > perPage
      ? `<div class="pager">${square('prev-page', 'left', t('Previous page', '上一页'))}
      ${page + 1}/${Math.ceil(total / perPage)} ${square('next-page', 'right', t('Next page', '下一页'))}</div>`
      : `<span>${t('Similarity', '相似度')} ↓</span>`)
  if (total > perPage) {
    for (const step of [-1, 1]) {
      const button = el<HTMLButtonElement>(step < 0 ? 'prev-page' : 'next-page')
      button.disabled = step < 0 ? !page : end === total
      button.onclick = () => choose((page + step) * perPage)
    }
  }
  const list = el('list')
  list.innerHTML =
    visible
      .slice(start, end)
      .map((g, i) => {
        const m = g.pairs[0],
          r = data.test.rows[g.b]
        return `<button class="row" data-index="${i + start}" aria-pressed="${g.b === selected}">
      <span class="row-body"><span class="row-num">#${r.n} ${g.labelDiff ? `<span class="warn">${names().labelDiff}</span>` : ''} ${g.pairs.some((m) => flagged.has(id(m))) ? icon('flag') : ''}</span>
      <span class="excerpt" dir="auto">${esc(r.text.slice(0, 200))}</span></span>
      <span class="score ${m.kind}">${pairScore(m)}</span></button>`
      })
      .join('') || `<p class="none">${t('No matching rows', '没有匹配的条目')}</p>`
  list.querySelectorAll<HTMLButtonElement>('.row').forEach((b) => {
    b.onclick = () => choose(Number(b.dataset.index))
  })
  scrollActive()
}

function scrollActive() {
  const list = el('list'),
    active = list.querySelector<HTMLButtonElement>('[aria-pressed=true]')
  if (!active) return
  const y = active.getBoundingClientRect().top - list.getBoundingClientRect().top
  if (y < 0 || y + active.offsetHeight > list.clientHeight) list.scrollTop += y
}
function choose(which: number) {
  if (!visible[which]) return
  const old = page
  selected = visible[which].b
  pairIndex = 0
  page = Math.floor(which / perPage)
  if (old !== page) {
    el('list').scrollTop = 0
    drawQueue()
  } else {
    el('list')
      .querySelectorAll<HTMLButtonElement>('.row')
      .forEach((b) => b.setAttribute('aria-pressed', String(Number(b.dataset.index) === which)))
    scrollActive()
  }
  detail()
}

function highlighted(parts: Segment[]) {
  return parts
    .map(({ changed, text }) => {
      if (!changed) return esc(text)
      return (
        '<mark>' +
        esc(text)
          .replace(/\r/g, '␍')
          .replace(/\n/g, '↵')
          .replace(/\t/g, '⇥')
          .replace(/ {2,}|^ $/g, (s) => '·'.repeat(s.length)) +
        '</mark>'
      )
    })
    .join('')
}

function detail() {
  const g = current(),
    target = el('inspect')
  if (!g) {
    target.innerHTML = `<div class="empty">${icon('find')}<h3>${t('No rows in this view', '当前视图没有结果')}</h3>
    <p>${rows.length ? t('Clear the search or switch filters.', '清空搜索或切换筛选条件。') : t('Try a lower threshold. Other kinds of overlap may still exist.', '可以调低阈值。仍可能存在其他形式的重合。')}</p>
    ${rows.length ? `<button class="btn" id="show-all">${t('Show all matches', '查看全部匹配')}</button>` : ''}</div>`
    if (rows.length)
      el('show-all').onclick = () => {
        resetSelection()
        el<HTMLInputElement>('search').value = ''
        filterRows()
      }
    return
  }
  pairIndex = Math.min(pairIndex, g.pairs.length - 1)
  const m = g.pairs[pairIndex],
    a = data.train.rows[m.a],
    b = data.test.rows[m.b],
    index = visible.indexOf(g)
  const d = diff(a.text, b.text),
    isFlagged = flagged.has(id(m))
  const hint =
    m.kind === 'literal'
      ? t('Both text fields are identical.', '两条原文逐字相同。')
      : m.kind === 'normalized'
        ? t(
            'Equal after Unicode, case and whitespace normalization.',
            '统一 Unicode、大小写和空白后，两条文本相同。'
          )
        : m.shared === m.union
          ? t(
              'Same trigram set, different text. Check word order and repetition.',
              '三字符片段集合相同，但原文不同。请检查词序和重复词。'
            )
          : m.labelDiff
            ? t(
                'The labels differ. Check whether the wording changes the intent.',
                '标签不同。请核对文字差异是否改变了意图。'
              )
            : t(
                'Highlighted words or spaces differ. Read the pair in context.',
                '高亮标出了不同的词或空白。请结合语境复核。'
              )
  target.innerHTML = `<div class="detail-top">
      <div><span class="badge ${m.kind}">${names()[m.kind]}</span>
        <button id="explain-score" title="${t('Inspect similarity score', '查看相似度计算')}"><strong>${pairScore(m)}</strong> <span class="fraction">${m.shared}/${m.union} ${t('shared trigrams', '个共有三字符片段')}</span>${icon('info')}</button></div>
      <div class="nav">${square('prev', 'left', t('Previous test row (K)', '上一条测试文本 (K)'))}<span>${index + 1} / ${visible.length}</span>${square('next', 'right', t('Next test row (J)', '下一条测试文本 (J)'))}</div>
    </div>
    ${[a, b]
      .map(
        (r, i) => `<section class="snippet ${i ? 'test' : 'train'}">
      <div class="snippet-head"><b>${i ? t('TEST', '测试集') : t('TRAIN', '训练集')}</b><span class="row-id">#${r.n}</span>
      ${i === 0 && g.pairs.length > 1 ? `<select id="pair" aria-label="${t('Training match', '训练集匹配')}">${g.pairs.map((item, j) => `<option value="${j}" ${j === pairIndex ? 'selected' : ''}>${j + 1}/${g.pairs.length} · #${data.train.rows[item.a].n} · ${pairScore(item)}</option>`).join('')}</select>` : ''}
      <span class="spacer"></span>${r.label ? `<span class="label ${m.labelDiff ? 'mismatch' : ''}" title="${esc(r.label)}">${esc(r.label)}</span>` : ''}</div>
      <div class="quote" dir="auto">${highlighted(d[i])}</div></section>`
      )
      .join('')}
    <div class="detail-foot"><span>${icon('info')} ${hint}</span>
    <button class="flag" id="flag" aria-pressed="${isFlagged}" title="${t('Toggle review flag (F)', '切换标记 (F)')}">${icon('flag')} ${isFlagged ? t('Flagged', '已标记') : t('Flag pair', '标记此对')}</button></div>`
  for (const delta of [-1, 1]) {
    const btn = el<HTMLButtonElement>(delta < 0 ? 'prev' : 'next')
    btn.disabled = !visible[index + delta]
    btn.onclick = () => {
      choose(index + delta)
      el(btn.id).focus({ preventScroll: true })
    }
  }
  el('explain-score').onclick = () => inspectScore(a, b, m)
  if (g.pairs.length > 1)
    el('pair').onchange = (e) => {
      pairIndex = Number((e.target as HTMLSelectElement).value)
      detail()
      el('pair').focus({ preventScroll: true })
    }
  el('flag').onclick = () => {
    if (isFlagged) flagged.delete(id(m))
    else flagged.add(id(m))
    filterRows()
    el('flag')?.focus({ preventScroll: true })
  }
}

function dialog(title: string, body: string) {
  const d = el<HTMLDialogElement>('dialog')
  d.onclose = () => {
    if (!d.open) d.replaceChildren()
  }
  d.className = ''
  d.innerHTML = `<div class="dialog-title"><h2 id="dialogtitle">${title}</h2>${square('close', 'x', t('Close', '关闭'))}</div>${body}`
  el('close').onclick = () => d.close()
  d.showModal()
  return d
}
function help() {
  const stats = result?.stats
  dialog(
    t('How SplitEcho compares text', 'SplitEcho 的检测方法'),
    `<div class="explain">
    <h3>${t('One count per test row', '每条测试文本计一次')}</h3>
    <p>${t('Exact means the parsed texts match character for character. Normalized means they match only after Unicode NFKC, lowercasing, collapsing whitespace and trimming. Similar covers the remaining matches. Each test row takes its strongest class, in that order. Label differences can overlap any class.', '逐字相同指解析后的原文完全一致。归一化相同指经 Unicode NFKC 处理、转小写、合并空白并去除首尾空白后才相同。近似指其余达到阈值的匹配。每条测试文本按上述优先顺序归入一类。标签不同是额外的筛选条件。')}</p>
    <h3>${t('What does 100% mean?', '100% 代表什么？')}</h3>
    <p>${t('Take the set of distinct three-character windows in each normalized text. Their Jaccard score is the number of shared windows divided by all distinct windows across both texts. Strings under three Unicode code points use the full string. Sets lose order and frequency, so 100% can still mean different text.', '每条归一化文本按 Unicode 码点切成连续三个字符的片段，再去重。Jaccard 相似度等于共有片段数除以两条文本合并去重后的片段数。短于三个码点时用整个字符串。集合不保留次序和重复次数，所以 100% 也可能对应不同原文。')}</p>
    <p>${t('Scores below 100% are truncated to one decimal place for display. Matching uses the exact fraction. A label difference needs two nonblank, trimmed labels that differ. Row numbers start at 1 after any header. Blank text is skipped.', '低于 100% 的分数显示时截取到一位小数，判定使用精确分数。标签不同要求两侧去除首尾空白后都非空且不同。记录从 1 编号，不含表头，空文本跳过。')}</p>
    ${stats ? `<div class="fact">${t('At the 60% scan floor, the index sent', '在 60% 的扫描下限下，索引将')} <b>${fmt(stats.verified)}</b> ${t('of', '/')} ${fmt(stats.possible)} ${t('possible pairs to verification.', '个候选组合送入精确核验。')}</div>` : ''}
    <h3>${t('Local review', '本地复核')}</h3>
    <p>${t('Analysis stays in this tab. No uploads or analytics. The extension can fetch a public GitHub file on request and keeps staged inputs in browser session memory until cleared. Exported JSON and CSV include row numbers, scores, classes and flags without text or labels. Flags live only in this view.', '比对在当前标签页内完成，不上传原文，不采集分析数据。扩展只在你点击后请求 GitHub 公开文件，暂存区在清空或浏览器会话结束时释放。JSON 和 CSV 只导出行号、分数、类别和标记等信息，不含文本和标签。标记只保留到切换数据或刷新为止。')}</p>
    <p>${t('J / K move between test rows. F toggles the current pair’s flag. A selection menu appears for multiple matches.', '按 J / K 切换测试条目，F 标记或取消标记。若对应多条训练文本，可以用下拉框切换。')}</p>
    <h3>${t('Example and method', '示例与方法')}</h3>
    <p>${url(dataset, 'BANKING77')} © PolyAI Limited · ${url('https://creativecommons.org/licenses/by/4.0/', 'CC BY 4.0')} · ${url('https://arxiv.org/abs/2003.04807', 'Casanueva et al. (2020)')}. ${t('Original CSVs bundled losslessly. Comparisons and annotations added by SplitEcho.', '原始 CSV 无损打包，比对和标注由 SplitEcho 生成。')}</p>
    <p>${url(repo + '/blob/main/docs/method.md', t('Read the method and validation', '方法与验证'))} · ${url(repo + '/blob/main/NOTICE.md', t('Attribution', '来源与许可'))} · ${url(repo + '/issues/new', t('Report an issue', '反馈问题'))}</p>
  </div>`
  )
}
function download(text: string, type: string, path: string) {
  const a = document.createElement('a')
  const blob = URL.createObjectURL(new Blob([text], { type }))
  a.href = blob
  a.download = path
  a.click()
  setTimeout(() => URL.revokeObjectURL(blob), 60000)
}
function exportsDialog() {
  const report = evidence(data.train.rows, data.test.rows, rows, p, {
    train: data.train.skipped,
    test: data.test.skipped,
  })
  const marks = rows.flatMap((g) => g.pairs.map((m) => flagged.has(id(m))))
  const items = report.matches.map((pair, i) => ({ ...pair, flagged: marks[i] }))
  const count = marks.filter(Boolean).length
  const c = report.counts
  const link =
    live + '?lang=' + (zh ? 'zh' : 'en') + '&t=' + p + (selected >= 0 ? '&row=' + (selected + 1) : '')
  const dlg = dialog(
    t('Export audit', '导出比对结果'),
    `<p class="intro">${t('All pairs at the current threshold are included, independent of search and filters. No input text, filenames or label values are included.', '导出当前阈值下的所有匹配，不受搜索和筛选影响。不含原文、文件名或标签值。')}</p>
    <div class="fact">${p}% · ${c.flagged} ${t('test rows', '条测试文本')} · ${c.pairs} ${t('pairs', '对匹配')} · ${count} ${t('flagged pairs', '对已标记')}</div>
    <div class="choices">
    <button id="json">${icon('download')} ${t('Audit report', '比对报告')} <b>JSON</b></button>
    <button id="csv">${icon('download')} ${t('All matching pairs', '全部匹配对')} <b>CSV</b></button>
    <button id="flags" ${count ? '' : 'disabled'}>${icon('flag')} ${t('Flagged pairs only', '仅导出已标记的匹配对')} <b>CSV</b></button>
    ${hasSample() ? `<label class="share-url">${icon('link')} ${t('Link to this example', '分享此示例')}<input readonly id="link" value="${esc(link)}"></label>` : ''}</div>`
  )
  el('json').onclick = () => {
    download(
      JSON.stringify({ ...report, matches: items }, null, 2) + '\n',
      'application/json',
      stem + '.json'
    )
    dlg.close()
  }
  const stem = 'SplitEcho-' + p
  const csv = (only: boolean) => {
    const text =
      'test,train,kind,shared,union,labelDiff,flagged,thresholdPercent\r\n' +
      items
        .filter((item) => !only || item.flagged)
        .map(
          (i) =>
            [i.test, i.train, i.kind, i.shared, i.union, i.labelDiff, i.flagged, p].join(',') + '\r\n'
        )
        .join('')
    download(text, 'text/csv;charset=utf-8', stem + (only ? '-flagged' : '') + '.csv')
    dlg.close()
  }
  el('csv').onclick = () => csv(false)
  el('flags').onclick = () => csv(true)
  if (hasSample()) el('link').onclick = () => el<HTMLInputElement>('link').select()
}

document.addEventListener('keydown', (e) => {
  if (
    e.altKey ||
    e.ctrlKey ||
    e.metaKey ||
    !result ||
    el<HTMLDialogElement>('dialog').open ||
    (e.target as HTMLElement)?.matches('input,textarea,select,[contenteditable]')
  )
    return
  const k = e.key.toLowerCase()
  const i = visible.findIndex((g) => g.b === selected)
  if (k === 'j' || k === 'k') {
    e.preventDefault()
    choose(i + (k === 'j' ? 1 : -1))
  }
  if (k === 'f' && !e.repeat) el('flag')?.click()
})

async function init() {
  if (extension && params.has('import')) {
    let shelf: Shelf = {}
    if (params.get('import') === 'staged') {
      try {
        shelf = await chrome.storage.session.get(['train', 'test'])
      } catch {
        /* Local input still works. */
      }
    }
    render()
    openImport(shelf)
    el('dialog').addEventListener(
      'close',
      () => {
        if (!result && !progress && !failed) void run()
      },
      { once: true }
    )
  } else void run()
}

function inspectScore(a: Row, b: Row, pair: Pair) {
  const x = trigrams(normalize(a.text)),
    y = trigrams(normalize(b.text))
  const common = [...x].filter((k) => y.has(k))
  const trainOnly = [...x].filter((k) => !y.has(k))
  const testOnly = [...y].filter((k) => !x.has(k))
  function chips(grams: string[], title: string, style: string) {
    return `<section class="grams ${style}"><h3>${title} · ${fmt(grams.length)}</h3>
      <div>${
        grams
          .slice(0, 120)
          .map((s) => `<code dir="auto">${esc(s).replaceAll(' ', '·')}</code>`)
          .join('') || '—'
      }</div>
      ${grams.length > 120 ? `<small>${t('Showing the first 120.', '仅显示前 120 个。')}</small>` : ''}</section>`
  }
  dialog(
    t('Inside the score', '相似度是怎么算的'),
    `<div class="fact equation">
    ${fmt(pair.shared)} / ${fmt(pair.union)} = <b>${pairScore(pair)}</b> · ${t('Jaccard similarity', 'Jaccard 相似度')}</div>
    <p class="intro">${t('Each chip is a distinct three-character window after normalization. A dot marks a space. The score divides shared windows by the number of distinct windows in both sets combined. Shorter strings count as one unit.', '每个小块是归一化后连续三个字符组成的片段，圆点表示空格。共有片段数除以两边合并去重后的片段总数，即为分数。短于三个字符的文本算一个片段。')}</p>
    ${pair.shared === pair.union && pair.kind === 'similar' ? `<p class="reason">${t('Every window appears on both sides. A set ignores order and repetition, so the strings can still differ.', '两个集合包含完全一样的片段。集合不保留顺序和重复次数，因此句子仍可能不同。')}</p>` : ''}
    ${chips(common, t('Shared', '共有'), 'shared')}
    ${chips(trainOnly, t('Train only', '仅训练集') + ' #' + a.n, 'train')}
    ${chips(testOnly, t('Test only', '仅测试集') + ' #' + b.n, 'test')}`
  )
}

void init()
