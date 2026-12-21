import assert from 'node:assert/strict'
import { writeFileSync } from 'node:fs'
import { start, out } from './start.mjs'
import { popupFor } from './popup.mjs'

const rev = '57ec275d8078af65b7731c2a98be812d844a6d6b'
const gh = 'https://github.com/PolyAI-LDN/task-specific-datasets/blob/' + rev + '/banking_data/'
const { context, page, base, errors } = await start()
try {
  for (const side of ['train', 'test']) {
    const response = await page.goto(gh + side + '.csv', {
      waitUntil: 'domcontentloaded',
      timeout: 45000,
    })
    assert.equal(response.status(), 200)
    assert.match(await page.title(), /\.csv/)
    const pop = await popupFor(page, base)
    const text = await pop.body()
    assert.ok(text.includes(side + '.csv'), text)
    await pop.click('[data-kind=raw][data-slot=' + side + ']')
    await pop.until('!document.querySelector("[data-kind=raw]").disabled', 20000)
    const feedback = await pop.inspect('document.querySelector("#state").textContent')
    assert.equal(feedback, '')
    assert.ok((await pop.inspect('document.querySelector("#shelf").innerText')).includes(side + '.csv'))
    console.log('Captured ' + side + '.csv through the extension action')
    if (side === 'test') {
      writeFileSync(out + '/captured.png', await pop.shot())
      const opened = context.waitForEvent('page', { timeout: 10000 })
      await pop.click('#open').catch(() => {})
      const viewer = await opened
      await viewer.locator('#compare').waitFor()
      assert.match(await viewer.locator('#feedback-train').innerText(), /10,003/)
      assert.match(await viewer.locator('#feedback-test').innerText(), /3,080/)
      await viewer.locator('#compare').click()
      assert.equal(await viewer.locator('#total').innerText(), '108')
      await viewer.locator('#search').fill('#898')
      assert.match(await viewer.locator('#inspect').innerText(), /39\/39/)
      await viewer.screenshot({ path: out + '/live-result.png' })
      console.log('Verified full CSV imports, 108 test rows and the 39/39 match')
    } else await pop.close()
  }
  assert.deepEqual(errors, [])
} finally {
  await context.close()
}
