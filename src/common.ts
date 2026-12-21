export const repo = 'https://github.com/KennyLee91/SplitEcho'
export const live = 'https://kennylee91.github.io/SplitEcho/'
export const dataset =
  'https://github.com/PolyAI-LDN/task-specific-datasets/tree/57ec275d8078af65b7731c2a98be812d844a6d6b/banking_data'
export const version = '1.0.0'
export const mark =
  '<svg aria-hidden="true" viewBox="0 0 40 40" fill="none"><rect width="40" height="40" rx="12" fill="#5143dc"/><g stroke-width="4"><circle cx="15" cy="20" r="8.2" stroke="white"/><circle cx="25" cy="20" r="8.2" stroke="#9efada"/><path d="M6.8 20a8.2 8.2 0 0 1 16.4 0" stroke="white"/></g></svg>'
const paths = {
  github:
    '<path fill="currentColor" stroke="none" d="M12 1a11 11 0 0 0-3.48 21.44c.55.1.75-.24.75-.53v-2.06c-3.06.66-3.7-1.3-3.7-1.3-.5-1.28-1.22-1.62-1.22-1.62-1-.68.08-.67.08-.67 1.1.08 1.68 1.13 1.68 1.13.99 1.68 2.58 1.2 3.21.92.1-.7.39-1.2.7-1.47-2.44-.28-5-1.22-5-5.44 0-1.2.43-2.18 1.14-2.95-.12-.28-.5-1.4.1-2.91 0 0 .93-.3 3.03 1.13a10.6 10.6 0 0 1 5.52 0c2.1-1.43 3.03-1.13 3.03-1.13.6 1.51.22 2.63.1 2.91.71.77 1.14 1.75 1.14 2.95 0 4.23-2.57 5.16-5.01 5.43.39.34.74 1.01.74 2.04v3.04c0 .29.2.63.76.53A11 11 0 0 0 12 1Z"/>',
  download: '<path d="M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5"/>',
  upload: '<path d="M12 16V3m-5 5 5-5 5 5M4 15v5h16v-5"/>',
  shield: '<path d="M12 2 4 5v6q0 7 8 11 8-4 8-11V5Z"/><path d="m8.5 11.5 2.4 2.4 4.6-5"/>',
  external: '<path d="M6 18 18 6M6 6h12v12"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 7v.1"/>',
  left: '<path d="m14 6-6 6 6 6"/>',
  right: '<path d="m10 6 6 6-6 6"/>',
  down: '<path d="m6 9 6 6 6-6"/>',
  x: '<path d="M6 18 18 6M6 6l12 12"/>',
  find: '<circle cx="10" cy="10" r="6.5"/><path d="m15 15 5 5"/>',
  flag: '<path d="M5 21V4q4-2 7 0t7 0v10q-4 2-7 0t-7 0"/>',
  check: '<path d="m5 12 4 4 10-10"/>',
  data: '<ellipse cx="12" cy="5" rx="8" ry="3"/><path d="M4 5v14a8 3 0 0 0 16 0V5M4 12a8 3 0 0 0 16 0"/>',
  file: '<path d="M5 3h9l5 5v13H5zM14 3v5h5M9 12h6m-6 4h6"/>',
  swap: '<path d="M4 8h15l-4-4m5 12H5l4 4"/>',
  link: '<path d="m9 15 6-6m-3-2 2-2a4 4 0 1 1 6 6l-2 2m-6 4-2 2a4 4 0 1 1-6-6l2-2"/>',
}
export const icon = (key: keyof typeof paths) =>
  '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round">' +
  paths[key] +
  '</svg>'
export const escape = (input: string) =>
  input.replace(
    /[&<>"']/g,
    (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]!
  )
export function el<T extends HTMLElement = HTMLElement>(id: string) {
  return document.getElementById(id) as T
}
export type Source = { name: string; raw: string; mode: 'auto' | 'lines' | 'tsv' | 'csv' | 'jsonl' }
export type Shelf = { train?: Source; test?: Source }
export const locale = () => {
  const lang = new URLSearchParams(location.search).get('lang')
  return lang === 'zh' || (!lang && navigator.language.toLowerCase().startsWith('zh'))
}
