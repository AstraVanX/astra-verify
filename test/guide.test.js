import assert from 'node:assert/strict'
import { test, describe, before, after } from 'node:test'
import { readFile } from 'node:fs/promises'
import { chromium, firefox, webkit } from 'playwright'
import { inspectHTML } from '../src/index.js'

const get = path => readFile(new URL(path, import.meta.url),'utf8')
const guide = await get('../docs/checks.html')
const sample = await get('../examples/checkout.html')
const catalog = JSON.parse(await get('../skills/website-regression/assets/catalog.json'))
const engines = { chromium, firefox, webkit }
const jsonFile = object => ({name:'test.json', mimeType:'application/json', buffer:Buffer.from(JSON.stringify(object))})

async function readExport(page) {
  const [file] = await Promise.all([page.waitForEvent('download'), page.locator('#save').click()])
  const chunks = []
  for await (const data of await file.createReadStream()) chunks.push(data)
  return Buffer.concat(chunks).toString('utf8')
}

for (const name of process.env.ENGINE ? [process.env.ENGINE] : Object.keys(engines)) {
  describe(name + ' / website guide', { timeout: 180000 }, () => {
    let browser
    before(async () => { browser = await engines[name].launch() })
    after(async () => { await browser?.close() })
    async function visit(width, exercise, offline=true) {
      const page = await browser.newPage({ viewport:{width,height:800}, locale:'en-US', offline })
      // Block all external requests, including on engines where offline
      // emulation also makes file inputs unreadable.
      await page.route(/^https?:/, route => route.abort('internetdisconnected'))
      const errors = []
      const requests = []
      page.on('pageerror', e => errors.push(e.name))
      page.on('request', r => { if (/^https?:/.test(r.url())) requests.push(r.resourceType()) })
      page.setDefaultTimeout(8000)
      try {
        await page.setContent(guide)
        await page.locator('details[open]').first().waitFor()
        await exercise(page)
        assert.deepEqual(errors, [])
        assert.deepEqual(requests, [])
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
      } finally {
        await page.close()
      }
    }

    test('all 420 records are reachable across pages and in an export', async () => {
      await visit(1280, async page => {
        const details = page.locator('details')
        assert.equal(await details.first().getAttribute('id'), 'AV-344')
        const exported = await readExport(page)
        assert.equal((exported.match(/^## AV-\d+/gm) || []).length, catalog.checks.length)
        assert.equal((exported.match(/Not checked/g) || []).length, catalog.checks.length)
        const seen = []
        for (let i=0; i<Math.ceil(catalog.checks.length/12); i++) {
          seen.push(...await details.evaluateAll(rows => rows.map(row => row.id)))
          if (await page.locator('#next').isDisabled()) break
          await page.locator('#next').click()
        }
        assert.deepEqual(seen.sort(),catalog.checks.map(row => row.id))
        assert.ok(await page.locator('#next').isDisabled())
        await page.locator('#previous').click()
        assert.ok(await page.locator('#next').isEnabled())
      })
    })

    test('keep launch and live checks separate, including filtered exports', async () => {
      await visit(390, async page => {
        await page.click('[data-plan="launch"]')
        assert.equal(await page.innerText('#summary'),'24 checks')
        await page.selectOption('#state-AV-001','unclear')
        let report = await readExport(page)
        assert.match(report,/Before launch.*24\/24/)
        assert.match(report,/Needs evidence 1/)
        assert.match(report,/Not checked 23/)
        assert.match(report,/Release blockers/)
        assert.ok(!report.includes('AV-418'))
        await page.selectOption('#status','unclear')
        assert.match(await readExport(page),/Before launch.*1\/24/)
        await page.click('[data-plan="live"]')
        assert.equal(await page.innerText('#summary'),'10 checks')
        await page.click('#language')
        report = await readExport(page)
        assert.ok(report.includes('AV-418') && !report.includes('AV-001'))
        assert.match(report,/上线后复核.*10\/10/)
        assert.match(report,/未检查 10/)
      })
    })

    test('rank English and Chinese symptoms, use plans and retain manual outcomes', async () => {
      await visit(360, async page => {
        for (const [phrase,id] of [
          ['a slow earlier image wins after I switch gallery photos','AV-122'],
          ['我点菜单里那条小箭头，刚刚弹出来就自己收起来了。应该复测哪里？','AV-373'],
          ['连续点击跳动','AV-344'],
          ['AV-414','AV-414'],
        ]) {
          await page.fill('#q',phrase)
          assert.equal(await page.locator('details').first().getAttribute('id'),id)
        }
        await page.fill('#q','zznonsensenevermatches')
        assert.ok(await page.locator('#save').isDisabled())
        await page.click('#reset')
        for (const [key,plan] of Object.entries(catalog.playbooks)) {
          await page.selectOption('#plan',key)
          assert.equal(await page.locator('#summary').innerText(),plan.ids.length+' checks')
          assert.equal(await page.locator('details').first().getAttribute('id'),plan.ids[0])
        }
        await page.click('#reset')
        await page.selectOption('#topic','mobile')
        assert.equal(await page.locator('#summary').innerText(),'40 checks')
        await page.click('#reset')
        await page.check('#auto')
        assert.equal(await page.locator('#summary').innerText(),'32 checks')
        await page.fill('#q','AV-370')
        await page.selectOption('#state-AV-370','problem')
        await page.click('#language')
        assert.equal(await page.locator('#state-AV-370').inputValue(),'problem')
        await page.click('#reset')
        await page.selectOption('#status','problem')
        assert.equal(await page.locator('details').count(),1)
        assert.match(await readExport(page),/发现问题/)
      })
    })

    test('load a real two-viewport report without marking a single pass', async () => {
      const report = await inspectHTML(browser,sample,{ settleMs:100 })
      assert.ok(report.needsReview)
      assert.equal(report.views.length,2)
      for (const view of report.views) {
        assert.deepEqual(view.findings.map(x => x.id).sort(), ['AV-012','AV-079','AV-372'])
      }
      await visit(1024, async page => {
        await page.click('#paste')
        await page.fill('#json',JSON.stringify(report))
        await page.click('#read')
        await page.waitForSelector('#active:not([hidden])')
        assert.equal(await page.inputValue('#json'),'')
        assert.equal(await page.locator('details').count(),3)
        assert.match(await page.locator('#progress').innerText(), /^0 marked/)
        const output = await readExport(page)
        for (const expected of ['AV-012','AV-079','AV-372','1280 × 800','390 × 844','DOM ']) {
          assert.ok(output.includes(expected),expected)
        }
        assert.ok(!output.includes('Tea for two'))
        assert.equal((output.match(/Not checked/g) || []).length,3)
        await page.click('#clearReport')
        assert.equal(await page.locator('#summary').innerText(),'420 checks')
      })
    })

    test('practice on the built-in sample without carrying outcomes into a review', async () => {
      const actual = await inspectHTML(browser,sample,{settleMs:100})
      await visit(320, async page => {
        await page.click('#trySample')
        await page.waitForSelector('#active:not([hidden])')
        assert.match(await page.innerText('#picked'), /Sample checkout/)
        const expected = new Set()
        for (const view of actual.views) {
          for (const hit of view.findings) {
            expected.add(hit.id)
            const evidence = await page.locator('#'+hit.id+' .positions').textContent()
            assert.ok(evidence.includes(view.viewport.width+' × '+view.viewport.height+' · DOM '+hit.element))
          }
        }
        assert.equal(await page.locator('details').count(), expected.size)
        await page.locator('details[open] select').first().selectOption('pass')
        assert.match(await readExport(page), /^# Sample checkout · Practice only/)
        await page.click('#language')
        assert.match(await page.innerText('#picked'),/虚构订单页/)
        await page.click('#clearReport')
        assert.match(await page.innerText('#progress'), /已标记 0/)
        assert.equal(await page.locator('details').count(),12)
        await page.selectOption('#state-AV-344','problem')
        assert.ok(await page.locator('#trySample').isHidden())
        assert.doesNotMatch(await readExport(page),/仅供练习/)
      })
    })

    test('a delayed file cannot overwrite a newer review', async () => {
      await visit(390, async page => {
        await page.evaluate(() => {
          Object.defineProperty(File.prototype,'text',{
            value:() => new Promise(resolve => { window.finishRead = resolve }),
          })
        })
        await page.setInputFiles('#upload',jsonFile({}))
        await page.waitForFunction(() => !!window.finishRead)
        await page.click('#trySample')
        await page.waitForSelector('#active:not([hidden])')
        await page.evaluate(() => window.finishRead('{"kind":"astra-inspection","schema":1,"views":[{"findings":[]}]}'))
        await page.click('#language')
        assert.equal(await page.locator('details').count(),3)
        assert.match(await page.innerText('#picked'),/虚构订单页/)
      })
    })

    test('the file picker maps a local file with remote requests blocked', async () => {
      const report = {kind:'astra-inspection',schema:1,views:[{findings:[{id:'AV-370',signal:'symbol-glyph'}]}]}
      await visit(390, async page => {
        await page.setInputFiles('#upload',jsonFile(report))
        await page.waitForSelector('#active:not([hidden])')
        assert.equal(await page.locator('details').count(),1)
        assert.ok(await page.locator('#AV-370').isVisible())
      }, false)
    })

    test('an unreadable file can be replaced by pasted JSON offline', async () => {
      await visit(390, async page => {
        const report = {kind:'astra-inspection',schema:1,views:[{findings:[{id:'AV-370',signal:'symbol-glyph'}]}]}
        await page.evaluate(() => {
          Object.defineProperty(File.prototype,'text',{
            value:async () => { throw new DOMException('Unavailable','NotReadableError') },
          })
        })
        await page.setInputFiles('#upload',jsonFile(report))
        await page.waitForSelector('#pasteBox:not([hidden])')
        await page.fill('#json',JSON.stringify(report))
        await page.click('#read')
        await page.waitForSelector('#active:not([hidden])')
        assert.ok(await page.locator('#AV-370').isVisible())
      })
    })

    test('rejected files cannot inject labels or overwrite outcomes', async () => {
      await visit(390, async page => {
        const report = {kind:'astra-inspection',schema:1,views:[{findings:[{id:'AV-370',signal:'wrong'}]}]}
        await page.click('#paste')
        await page.fill('#json',JSON.stringify(report))
        await page.click('#read')
        await page.waitForSelector('#notice.invalid')
        await page.click('#cancel')
        assert.equal(await page.locator('#summary').innerText(),'420 checks')
        await page.selectOption('#state-AV-344','pass')
        await page.setInputFiles('#upload',jsonFile({ ...report,views:[{findings:[]}]}))
        await page.getByText(/Export your marked list/).waitFor()
        assert.equal(await page.locator('#state-AV-344').inputValue(),'pass')
      })
    })
  })
}
