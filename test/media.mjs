// Rebuild the public walkthrough and cards from the same fixture and browser UI.
import assert from 'node:assert/strict'
import { readFileSync, writeFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { PNG } from 'pngjs'
import gifenc from 'gifenc'
import { mark, escape } from '../src/common.ts'
import { compare, group, counts } from '../src/engine.ts'
import { parse, select } from '../src/input.ts'
import { diff } from '../src/diff.ts'
import { start, demo, out } from './start.mjs'

const { GIFEncoder, quantize, applyPalette } = gifenc
const [train, test] = JSON.parse(gunzipSync(readFileSync('src/banking77.gz'))).map(
  (s) => select(parse(s, 'csv')).rows
)
const result = compare(train, test)
const hits = group(result, 85),
  totals = counts(hits)
const example = hits.find((g) => g.b === 897).pairs[0]
assert.equal(example.kind, 'similar')
assert.equal(example.shared, example.union)
const originals = [train[example.a], test[example.b]]
const quotes = diff(...originals.map((r) => r.text)).map((parts) =>
  parts.map((x) => (x.changed ? '<mark>' + escape(x.text) + '</mark>' : escape(x.text)))
    .join('').replace(' do you support?', '<br>do you support?')
)
writeFileSync('docs/mark.svg', mark.replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" ') + '\n')
const { context, page, errors } = await start({ extension: false, width: 1200, height: 920 })
const loc = (s) => page.locator(s)
const gif = GIFEncoder()
async function frame(delay) {
  const { data, width, height } = PNG.sync.read(await page.screenshot({ animations: 'disabled' }))
  const palette = quantize(data, 192)
  gif.writeFrame(applyPalette(data, palette), width, height, { palette, delay })
}
async function click(selector, before, after) {
  const control = loc(selector)
  await control.hover()
  await frame(before)
  await control.click()
  await frame(after)
}
try {
  await page.goto(demo + '?lang=en')
  await loc('#total').waitFor()
  await page.screenshot({ path: 'docs/preview.png' })
  await page.evaluate(() => {
    const node = document.createElement('div')
    node.style.cssText =
      'position:fixed;pointer-events:none;inset:-80px auto auto -80px;filter:drop-shadow(0 1px 3px #19133150);z-index:100'
    node.innerHTML =
      '<svg viewBox="0 0 28 32" style="width:26px;height:30px"><path fill="#22223e" stroke="white" stroke-width="2.1" stroke-linejoin="round" d="M2 2 3 25 10 20 15 30 21 27 15 17 25 17Z"/></svg>'
    document.body.append(node)
    window.addEventListener('mousemove', (e) => {
      node.style.left = e.clientX - 2 + 'px'
      node.style.top = e.clientY - 2 + 'px'
    })
  })
  await frame(1600)
  const rect = await loc('#threshold').boundingBox()
  const pointer = async (p) =>
    page.mouse.move(rect.x + 8 + ((rect.width - 16) * (p - 60)) / 40, rect.y + rect.height * 0.56)
  await pointer(85)
  await page.mouse.down()
  for (const p of [87, 89, 90, 92, 94, 96, 98, 100]) {
    await pointer(p)
    await frame(p === 90 ? 700 : p === 100 ? 1300 : 110)
  }
  await page.mouse.up()
  assert.equal(await loc('#total').innerText(), '9')
  await click('#explain-score', 450, 2200)
  await page.keyboard.press('Escape')
  await click('#tip', 350, 650)
  await click('[data-filter=labelDiff]', 450, 1250)
  await click('.row:has-text("#1673")', 350, 1800)
  await click('#flag', 350, 600)
  await click('#export', 400, 1500)
  gif.finish()
  writeFileSync('docs/demo.gif', gif.bytes())
  await page.goto(demo + '?lang=zh')
  await loc('#total').waitFor()
  await page.screenshot({ path: 'docs/preview-zh.png' })
  await page.goto('about:blank')
  await page.setViewportSize({ width: 1280, height: 672 })
  for (const zh of [false, true]) {
    const t = (a, b) => (zh ? b : a)
    await page.setContent(`<!doctype html><html lang="${t('en', 'zh-CN')}"><meta charset="utf-8"><style>
    *{box-sizing:border-box}
    body{background:#1e1e38;font:24px/1.4 "Segoe UI","Microsoft YaHei",sans-serif;color:white;width:1280px;height:672px;margin:0;overflow:hidden}
    body:before{position:absolute;content:"";left:716px;top:-138px;width:668px;height:668px;border-radius:50%;border:1px solid #706ba6;background:#29284d;box-shadow:0 0 0 44px #2c2a514c,0 0 0 92px #2a295039,0 0 0 142px #2a29502c}
    body:after{position:absolute;content:"";left:584px;top:-200px;width:644px;height:644px;border-radius:50%;border:1px solid #6761ae55;z-index:0}
    header,footer{position:absolute;display:flex;align-items:center;justify-content:space-between;left:58px;right:58px;z-index:1}
    header{top:46px}header div{display:flex;gap:13px;align-items:center;font-size:39px;font-weight:740;letter-spacing:-1.6px}
    header svg{width:51px;height:51px}header span{font-size:17px;font-weight:600;letter-spacing:1.4px;color:#d8d5ff}
    main{position:absolute;left:58px;top:142px;bottom:130px;width:493px;display:flex;flex-direction:column;justify-content:center}
    h1{font-size:${zh ? 61 : 69}px;line-height:1.11;margin:0;letter-spacing:${zh ? '-1px' : '-2.7px'};font-weight:710}
    em{font-style:normal;color:#a1f9db}
    p{color:#dfdff2;font-size:25px;line-height:1.53;margin:26px 0 0;width:460px}
    section{position:absolute;z-index:1;left:567px;top:136px;right:58px;bottom:113px;border-radius:25px;background:white;box-shadow:0 17px 46px #100f294d;padding:32px 33px;color:#20213a;display:flex;flex-direction:column;justify-content:space-between}
    article{padding-bottom:24px;border-bottom:1px solid #dfdfeb}
    article span{color:#147961;font-size:17px;letter-spacing:1.5px;font-weight:700}
    article strong{color:#73768a;font:18px Consolas,monospace;margin-left:11px}
    article div{margin-top:12px;line-height:1.34;font-size:31px;font-weight:570;letter-spacing:-.55px;text-wrap:balance}
    mark{color:#08553e;background:#b7f3df;border-radius:6px;padding:0 2px}
    article+article mark{background:#dfdbff;color:#4332ad}
    article+article span{color:#5143dc}
    aside{display:flex;align-items:center;justify-content:space-between;font-size:19px;color:#585a76;font-weight:570}
    aside b{color:#5143dc;font-size:27px;letter-spacing:-.7px}
    footer{bottom:42px;font-size:18px;color:#c0bfda}footer b{font-size:20px;font-weight:570;color:#e4e3f8}
    </style><header><div>${mark}SplitEcho</div><span>${t('TRAIN / TEST OVERLAP', '训练集与测试集查重')}</span></header>
    <main><h1>${t('Why do these<br>sentences<br>score <em>100%</em>?', '词序变了，<br>为什么相似度<br>还是 <em>100%</em>？')}</h1>
    <p>${t('Both contain the same ' + example.shared + ' distinct<br>three-character sequences.', '逐字滑动，每次取 3 个字符。<br>两句得到的 ' + example.shared + ' 种片段完全相同。')}</p></main>
    <section>${quotes.map((q, i) => `<article><span>${i ? t('TEST', '测试集') : t('TRAIN', '训练集')}</span><strong>#${originals[i].n}</strong><div>${q}</div></article>`).join('')}
    <aside>${t('Character-trigram Jaccard', '三字符片段的 Jaccard 相似度')} <b>${example.shared} / ${example.union} = 100%</b></aside></section>
    <footer><b>github.com/KennyLee91/SplitEcho</b><span>BANKING77 © PolyAI · CC BY 4.0</span></footer></html>`)
    await page.screenshot({ path: zh ? out + '/social-zh.png' : 'docs/social.png' })
  }
  assert.deepEqual(errors, [])
  console.log('Walkthrough and cards generated for ' + totals.flagged + ' test rows.')
} finally {
  await context.close()
}
