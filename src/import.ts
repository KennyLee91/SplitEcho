import { el, escape, icon, type Source, type Shelf } from './common.ts'
import { parse, infer, select, maxBytes, decode, errorText, type Format, type Split } from './input.ts'

export type Draft = Source & { text?: string; label?: string }
export type Inputs = { train: Draft; test: Draft }
export type Data = { train: Split; test: Split; inputs?: Inputs }
export const blank = (): Draft => ({ name: '', raw: '', mode: 'auto' })
const sides = ['train', 'test'] as const
type Side = (typeof sides)[number]

export function showImport(zh: boolean, shelf: Shelf | Inputs, start: (data: Data) => void) {
  const t = (en: string, cn: string) => (zh ? cn : en)
  const dialog = el<HTMLDialogElement>('dialog')
  const drafts: Inputs = {
    train: { ...(shelf.train ?? blank()) },
    test: { ...(shelf.test ?? blank()) },
  }
  const formats: [Format, string][] = [
    ['auto', t('Auto', '自动')],
    ['csv', 'CSV'],
    ['tsv', 'TSV'],
    ['jsonl', 'JSONL'],
    ['lines', t('Lines', '逐行')],
  ]
  const key = (s: Side) => (s === 'train' ? t('Train', '训练集') : t('Test', '测试集'))
  const timers: Partial<Record<Side, number>> = {}
  const tickets = { train: 0, test: 0 }
  dialog.className = 'wide'
  dialog.innerHTML = `<div class="dialog-title"><h2 id="dialogtitle">${t('Compare your splits', '比对自己的数据')}</h2>
    <button class="square" id="close" aria-label="${t('Close', '关闭')}">${icon('x')}</button></div>
    <p class="intro">${t(
      'Drop a UTF-8 file on each side or paste text. CSV and TSV need a header. Up to 6 MiB and 50,000 records per side.',
      '在两侧拖入 UTF-8 文件或粘贴文本。CSV 和 TSV 需带表头。每份文件最多 6 MiB、50,000 条记录。'
    )}</p>
    <div class="inputs">${sides
      .map(
        (s) => `<section class="entry" id="entry-${s}">
      <div class="entry-title"><h3>${key(s)}</h3>
      <label class="file-btn" for="file-${s}">${icon('upload')} ${t('Choose file', '选择文件')}
      <input type="file" id="file-${s}" accept=".csv,.tsv,.jsonl,.ndjson,.txt,text/plain,text/csv"></label></div>
      <div class="picked" id="picked-${s}"></div>
      <textarea id="raw-${s}" aria-label="${key(s)}" spellcheck="false" autocomplete="off" autocapitalize="off" placeholder="${t('Paste or drop data here', '粘贴或拖入数据')}"></textarea>
      <div class="field-grid">
      <label>${t('Format', '格式')}<select id="format-${s}">${formats.map(([v, n]) => `<option value="${v}">${n}</option>`).join('')}</select></label>
      <label>${t('Text', '文本')}<select id="text-${s}"></select></label>
      <label>${t('Label', '标签')}<select id="label-${s}"></select></label></div>
      <div class="feedback" role="status" id="feedback-${s}"></div>
    </section>`
      )
      .join('')}</div>
    <div class="actions"><span>${icon('shield')} ${t('Analysis runs on this device', '数据在本机比对')}</span>
      <button class="btn quiet" id="swap">${icon('swap')} ${t('Swap', '交换')}</button>
      <button class="btn primary" id="compare">${t('Compare splits', '开始比对')} ${icon('right')}</button></div>`
  const raw = (s: Side) => el<HTMLTextAreaElement>('raw-' + s)
  const control = (s: Side, f: string) => el<HTMLSelectElement>(f + '-' + s)
  const busy = new Set<Side>()
  function problem(s: Side, err: unknown) {
    const note = el('feedback-' + s)
    note.className = 'feedback error'
    note.textContent = errorText(err, zh)
  }
  function preview(s: Side, strict = false): Split | undefined {
    clearTimeout(timers[s])
    const d = drafts[s]
    const info = el('feedback-' + s)
    info.className = 'feedback'
    info.textContent = ''
    const text = control(s, 'text'),
      label = control(s, 'label')
    text.innerHTML = label.innerHTML = ''
    text.disabled = label.disabled = true
    el('picked-' + s).textContent = d.name || t('Pasted text or file', '粘贴文本或文件')
    if (!d.raw && !strict) return
    try {
      const table = parse(d.raw, d.mode, d.name)
      const fields = table.fields,
        recommended = infer(fields)
      const options = fields.map((f) => `<option value="${escape(f)}">${escape(f)}</option>`).join('')
      text.innerHTML = options
      label.innerHTML = `<option value="">${t('None', '无')}</option>` + options
      text.value = d.text && fields.includes(d.text) ? d.text : recommended.text
      label.value =
        d.label === '' || (d.label && fields.includes(d.label)) ? d.label : recommended.label
      if (label.value === text.value) label.value = ''
      for (const option of label.options) option.disabled = option.value === text.value
      text.disabled = fields.length < 2
      label.disabled = fields.length < 2
      d.text = text.value
      d.label = label.value
      const result = select(table, { text: d.text, label: d.label })
      const count = result.rows.length.toLocaleString('en-US')
      info.textContent =
        `${count} ${t('rows', '条')} · ${table.format === 'lines' ? t('lines', '逐行') : table.format.toUpperCase()}` +
        (result.skipped
          ? ` · ${t('Skipped', '跳过')} ${result.skipped} ${t('blank or missing', '条空值或缺失值')}`
          : '')
      return result
    } catch (e) {
      problem(s, e)
    }
  }
  function fill(s: Side) {
    raw(s).value = drafts[s].raw
    control(s, 'format').value = drafts[s].mode
    preview(s)
  }
  function invalidate(s: Side) {
    tickets[s]++
    busy.delete(s)
    el<HTMLButtonElement>('compare').disabled = el<HTMLButtonElement>('swap').disabled = busy.size > 0
  }
  async function useFile(s: Side, file: File) {
    clearTimeout(timers[s])
    const ticket = ++tickets[s]
    drafts[s] = blank()
    fill(s)
    busy.add(s)
    el<HTMLButtonElement>('compare').disabled = el<HTMLButtonElement>('swap').disabled = true
    try {
      if (file.size > maxBytes) throw new Error('SIZE')
      const content = decode(await file.arrayBuffer())
      if (ticket !== tickets[s] || !dialog.isConnected || !dialog.open) return
      drafts[s] = { name: file.name, raw: content, mode: 'auto' }
      fill(s)
    } catch (e) {
      if (ticket === tickets[s]) problem(s, e)
    } finally {
      if (ticket === tickets[s]) invalidate(s)
    }
  }
  for (const s of sides) {
    fill(s)
    const entry = el('entry-' + s)
    entry.ondragover = (e) => {
      e.preventDefault()
      entry.classList.add('over')
    }
    entry.ondragleave = () => entry.classList.remove('over')
    entry.ondrop = (e) => {
      e.preventDefault()
      entry.classList.remove('over')
      const f = e.dataTransfer?.files[0]
      if (f) void useFile(s, f)
    }
    const file = el<HTMLInputElement>('file-' + s)
    file.onchange = () => {
      const f = file.files?.[0]
      if (f) void useFile(s, f)
      file.value = ''
    }
    raw(s).oninput = () => {
      invalidate(s)
      const d = drafts[s]
      d.raw = raw(s).value
      d.name = ''
      d.text = d.label = undefined
      clearTimeout(timers[s])
      timers[s] = window.setTimeout(() => preview(s), 200)
    }
    control(s, 'format').onchange = () => {
      const d = drafts[s]
      d.mode = control(s, 'format').value as Format
      d.text = d.label = undefined
      preview(s)
    }
    for (const field of ['text', 'label'] as const)
      control(s, field).onchange = () => {
        drafts[s][field] = control(s, field).value
        preview(s)
      }
  }
  el('swap').onclick = () => {
    const first = drafts.train
    drafts.train = drafts.test
    drafts.test = first
    for (const s of sides) fill(s)
  }
  el('compare').onclick = () => {
    const train = preview('train', true),
      test = preview('test', true)
    if (!train || !test) return
    dialog.close()
    start({ train, test, inputs: drafts })
  }
  el('close').onclick = () => dialog.close()
  dialog.onclose = () => {
    for (const s of sides) {
      clearTimeout(timers[s])
      tickets[s]++
    }
    if (!dialog.open) dialog.replaceChildren()
  }
  dialog.showModal()
}
