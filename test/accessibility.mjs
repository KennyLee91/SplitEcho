import assert from 'node:assert/strict'
import { start, demo } from './start.mjs'

const { context, page } = await start({ extension: false })
try {
  await page.addInitScript({ path: 'node_modules/axe-core/axe.min.js' })
  for (const [lang, width] of [
    ['en', 1360],
    ['zh', 390],
  ]) {
    await page.setViewportSize({ width, height: 860 })
    await page.goto(demo + '?lang=' + lang)
    await page.locator('#total').waitFor()
    for (const surface of ['main', 'import', 'export', 'explain-score', 'help']) {
      if (surface !== 'main') await page.locator('#' + surface).click()
      const issues = await page.evaluate(async () => {
        const report = await window.axe.run()
        return report.violations.map((v) => [
          v.id,
          v.impact,
          v.nodes.map((n) => [n.target, n.failureSummary]),
        ])
      })
      assert.deepEqual(issues, [], JSON.stringify(issues))
      console.log('axe · ' + lang + ' · ' + width + 'px · ' + surface + ' passed')
      if (surface !== 'main') await page.keyboard.press('Escape')
    }
  }
} finally {
  await context.close()
}
