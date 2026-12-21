import { setTimeout as delay } from 'node:timers/promises'
import assert from 'node:assert/strict'

// Only our unpacked ZIP in an isolated, disposable browser. Chrome represents
// extension popups as independent targets outside Playwright's page list.
export async function popupFor(page, base) {
  const browser = page.context().browser()
  const br = await browser.newBrowserCDPSession()
  await page.bringToFront()
  await page.waitForFunction(() => document.hasFocus())
  const previous = new Set(
    (await br.send('Target.getTargets')).targetInfos
      .filter((t) => t.url === base + 'popup.html')
      .map((t) => t.targetId)
  )
  const tabs = await br.send('Target.getTargets', { filter: [{ type: 'tab' }] })
  const tab = tabs.targetInfos.find((t) => t.url === page.url())
  assert.ok(tab, 'Fixture tab was not found')
  await br.send('Extensions.triggerAction', { id: new URL(base).host, targetId: tab.targetId })
  let target
  for (let i = 0; i < 40 && !target; i++) {
    const { targetInfos } = await br.send('Target.getTargets')
    target = targetInfos.find((t) => t.url === base + 'popup.html' && !previous.has(t.targetId))
    if (!target) await delay(50)
  }
  assert.ok(target, 'SplitEcho did not open')
  const { sessionId } = await br.send('Target.attachToTarget', {
    targetId: target.targetId,
    flatten: false,
  })
  const listeners = new Map()
  let counter = 0
  br.on('Target.receivedMessageFromTarget', (e) => {
    if (e.sessionId !== sessionId) return
    const response = JSON.parse(e.message)
    const resolve = listeners.get(response.id)
    if (resolve) {
      listeners.delete(response.id)
      resolve(response)
    }
  })
  async function send(method, params = {}) {
    const id = ++counter
    const response = new Promise((resolve) => listeners.set(id, resolve))
    const timeout = setTimeout(
      () => listeners.get(id)?.({ error: { message: 'Popup command timed out' } }),
      8000
    )
    try {
      await br.send('Target.sendMessageToTarget', {
        sessionId,
        message: JSON.stringify({ method, id, params }),
      })
      const reply = await response
      if (reply.error) throw new Error(reply.error.message)
      return reply.result
    } finally {
      clearTimeout(timeout)
    }
  }
  async function inspect(expression) {
    const r = await send('Runtime.evaluate', { expression, returnByValue: true })
    if (r.exceptionDetails)
      throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text)
    return r.result.value
  }
  const body = () => inspect('document.body.innerText')
  async function until(expr, ms = 5000) {
    const deadline = Date.now() + ms
    while (Date.now() < deadline) {
      if (await inspect(expr)) return
      await delay(60)
    }
    throw Error('Popup expectation failed · ' + expr + ' · ' + (await body()))
  }
  await until('!!document.querySelector("#open")')
  return {
    body,
    until,
    inspect,
    click: (selector) => inspect('document.querySelector(' + JSON.stringify(selector) + ').click()'),
    shot: async () =>
      Buffer.from((await send('Page.captureScreenshot', { format: 'png' })).data, 'base64'),
    close: async () => {
      await br.send('Target.closeTarget', { targetId: target.targetId }).catch(() => {})
      await br.detach()
    },
  }
}
