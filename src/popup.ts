import { icon, mark, el, escape, locale, type Source, type Shelf } from './common.ts'
import { clipLimit, rawFile, fetchText, readSelection } from './capture.ts'
import { errorText } from './input.ts'

const zh = locale()
const t = (en: string, cn: string) => (zh ? cn : en)
document.documentElement.lang = zh ? 'zh-CN' : 'en'
const slots = ['train', 'test'] as const
const label = (key: (typeof slots)[number]) =>
  key === 'train' ? t('Train', '训练集') : t('Test', '测试集')
const buttons = (kind: string) =>
  '<div class="group">' +
  slots
    .map(
      (key) =>
        '<button data-kind="' +
        kind +
        '" data-slot="' +
        key +
        '">' +
        t('Use as ', '设为') +
        label(key) +
        '</button>'
    )
    .join('') +
  '</div>'

async function main() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true })
  const file = rawFile(tab?.url ?? '')
  const shelf: Shelf = await chrome.storage.session.get([...slots])
  el('popup').innerHTML =
    '<header>' +
    mark +
    'SplitEcho<span>' +
    t('Text overlap', '跨集文本查重') +
    '</span></header>' +
    (file
      ? '<article><h2>' +
        icon('github') +
        ' ' +
        escape(file.name) +
        '</h2><p>' +
        t(
          'Fetch this public file from raw.githubusercontent.com without cookies. Only use this on public repositories.',
          '从 raw.githubusercontent.com 读取完整文件，不带登录信息。仅用于公开仓库。'
        ) +
        '</p>' +
        buttons('raw') +
        '</article>'
      : '') +
    '<article><h2>' +
    t('Selected text', '网页选区') +
    '</h2><p>' +
    t(
      'Highlight lines in a page first. Each line becomes one record.',
      '先在网页选中文本。每行将作为一条记录。'
    ) +
    '</p>' +
    buttons('selection') +
    '</article><div id="shelf"></div><p role="status" id="state"></p><button id="open"></button>' +
    '<div class="links"><button id="demo">' +
    t('Try BANKING77', '体验示例') +
    '</button><button id="local">' +
    t('Open local files', '打开本地文件') +
    '</button></div>' +
    '<footer>' +
    t(
      'Up to 1.5 MB per capture. Staged text stays in browser session memory until cleared or the session ends.',
      '每次最多暂存 1.5 MB，内容仅保存在当前浏览器会话的内存中，直到清空或会话结束。'
    ) +
    '</footer>'
  function render() {
    el('shelf').innerHTML = slots
      .map((key) => {
        const item = shelf[key]
        return (
          '<section><b>' +
          label(key) +
          '</b><span>' +
          (item ? escape(item.name) : t('Empty', '未选择')) +
          '</span>' +
          (item
            ? '<button data-remove="' +
              key +
              '" aria-label="' +
              t('Remove ', '移除') +
              label(key) +
              '">' +
              icon('x') +
              '</button>'
            : '') +
          '</section>'
        )
      })
      .join('')
    el('open').textContent =
      shelf.train && shelf.test
        ? t('Compare splits →', '比较数据 →')
        : t('Review inputs →', '配置输入 →')
    el('shelf')
      .querySelectorAll<HTMLButtonElement>('[data-remove]')
      .forEach((button) => {
        button.onclick = async () => {
          const key = button.dataset.remove as keyof Shelf
          await chrome.storage.session.remove([key])
          delete shelf[key]
          el('state').textContent = ''
          render()
        }
      })
  }
  render()
  const controls = [...document.querySelectorAll<HTMLButtonElement>('[data-kind]')]
  controls.forEach((button) => {
    button.onclick = async () => {
      controls.forEach((b) => (b.disabled = true))
      el('state').textContent = t('Reading…', '正在读取…')
      const slot = button.dataset.slot as keyof Shelf
      try {
        let item: Source
        if (button.dataset.kind === 'raw' && file) {
          item = { name: file.name, raw: await fetchText(file.url), mode: 'auto' }
        } else {
          if (!tab?.id) throw new Error('SELECT')
          const [{ result }] = await chrome.scripting.executeScript({
            target: { tabId: tab.id },
            func: readSelection,
          })
          if (!result?.trim()) throw new Error('SELECT')
          item = {
            raw: result,
            mode: 'lines',
            name: t('Selection', '选区') + ' · ' + result.split(/\r\n?|\n/).length + t(' lines', ' 行'),
          }
        }
        if (new TextEncoder().encode(item.raw).length > clipLimit) throw new Error('CLIP')
        if (!item.raw.trim()) throw new Error('EMPTY')
        await chrome.storage.session.set({ [slot]: item })
        shelf[slot] = item
        render()
        el('state').textContent = ''
      } catch (e) {
        const key = e instanceof Error ? e.message : ''
        el('state').textContent =
          key === 'CLIP'
            ? t('Over 1.5 MB. Try local import.', '文件超过 1.5 MB，请使用本地导入。')
            : key === 'ENCODING' || key === 'EMPTY'
              ? errorText(e, zh)
              : button.dataset.kind === 'raw'
                ? t(
                    'Could not load this public file. Try importing a local copy.',
                    '无法读取公开文件，请尝试本地导入。'
                  )
                : t(
                    'Select some text on a regular web page and reopen SplitEcho.',
                    '请在普通网页选中文本后重新打开插件。'
                  )
      } finally {
        controls.forEach((b) => (b.disabled = false))
      }
    }
  })
  function open(mode: string) {
    return chrome.tabs.create({ url: chrome.runtime.getURL('index.html' + mode) })
  }
  el('open').onclick = () => open('?import=staged')
  el('local').onclick = () => open('?import=local')
  el('demo').onclick = () => open('')
}
main().catch(() => {
  el('popup').textContent = t('Reopen SplitEcho to try again.', '请重新打开插件。')
})
