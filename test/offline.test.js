import { test, describe, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { chromium, firefox, webkit } from 'playwright'
import { checkOffline, compareDelivery } from '../src/index.js'

const engines = { chromium, firefox, webkit }
for (const name of process.env.ENGINE ? [process.env.ENGINE] : Object.keys(engines)) {
  describe(name + ' / single-file delivery', { timeout: 90000 }, () => {
    let browser
    before(async () => { browser = await engines[name].launch() })
    after(async () => { await browser?.close() })
    const run = (html, options) => checkOffline(browser, html, { settleMs: 150, ...options })

    test('works after a real click', async () => {
      const r = await run('<button onclick="this.nextElementSibling.hidden=false">Show</button><div hidden>Open</div>', {
        ready: 'div', exercise: page => page.locator('button').click(),
      })
      assert.ok(r.ok, JSON.stringify(r))
      assert.equal(browser.contexts().length, 0)
    })
    test('missing script, image and click-time data stay local', async () => {
      const r = await run(`<script src="/missing.js"></script>
        <img src="https://example.invalid/picture.jpg?item=sensitive">
        <button onclick="fetch('/data.json').catch(()=>{})">Fetch</button>`, {
        exercise: page => page.click('button'),
      })
      assert.equal(r.ok, false)
      assert.ok(r.blocked.script >= 1 && r.blocked.image >= 1 && r.blocked.fetch >= 1, JSON.stringify(r))
      assert.ok(!JSON.stringify(r).includes('sensitive'))
    })
    test('page exception counts without revealing the message', async () => {
      const r = await run('<p>Page</p><script>throw Error("private message")</script>')
      assert.ok(r.pageErrors >= 1)
      assert.ok(!JSON.stringify(r).includes('private'))
      assert.equal(r.ok, false)
    })
    test('empty content and hidden readiness fail', async () => {
      assert.equal((await run('<main></main>')).ok, false)
      assert.equal((await run('<div hidden>Hi</div>', { ready: 'div' })).ok, false)
    })
    test('cleanup when a caller assertion fails', async () => {
      await assert.rejects(run('<p>Example</p>', { exercise: () => { throw new Error('caller') } }), /caller/)
      assert.equal(browser.contexts().length, 0)
    })
  })
}

test('compare exact bytes, status and MIME without exposing raw data', () => {
  const expected = Buffer.from('fictional build one')
  const latest = Buffer.from('fictional build two')
  const got = compareDelivery(expected, latest, { status: 404, contentType: 'text/html', expectedType: 'image/png' })
  assert.deepEqual(got.problems, ['different-bytes', 'unexpected-status', 'wrong-content-type'])
  assert.ok(!JSON.stringify(got).includes('fictional'))
  assert.ok(compareDelivery(expected, expected, {
    expectedType: 'text/html', contentType: 'Text/HTML; charset=utf-8', status: 200,
  }).ok)
  assert.throws(() => compareDelivery('text', latest))
})
