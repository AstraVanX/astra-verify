import { test, describe, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { chromium, firefox, webkit } from 'playwright'
import { inspectPage, inspectHTML, checkOffline } from '../src/index.js'

const catalog = JSON.parse(await readFile(new URL('../skills/website-regression/assets/catalog.json', import.meta.url)))
const signals = new Map(catalog.checks.filter(x => x.signal).map(x => [x.signal, x.id]))
const engines = { chromium, firefox, webkit }
const valid = `<!doctype html><html lang="en"><head><meta charset="utf-8">
<link rel="icon" href="data:,"><title>Note</title></head>
<body><main><h1 id="tea">Tea</h1><button>Menu</button>
<a href="#tea">Go to tea</a></main></body></html>`
const invalid = `<!doctype html><html><head><style>
  body{margin:0} button,nav{display:block}
  #focus{position:absolute;left:5px;top:8px;height:30px;width:70px}
  #cover{position:absolute;left:0;top:0;width:120px;height:50px;background:white}
  nav{width:1600px}select{width:24px}input{width:1800px}
  @keyframes forever { to { transform:translateX(1px) } }
  .loop{animation:forever 3s linear infinite}
</style></head><body>
<button id="focus" autofocus>Go</button><div id="cover"></div>
<main></main><div style="height:60px"></div>
<nav><a href="#unavailable">Secret Name</a><a id="self" href="#self">Self</a></nav>
<progress max="10" value="3"></progress><button></button><a href="mailto:">Email</a>
<button aria-label="Delete order">Keep order</button>
<button style="opacity:0">Invisible</button>
<button aria-expanded="true" aria-controls="panel">Toggle</button><div id="panel" hidden>More</div>
<button>Go &#x2192;</button><div class="loop">Moving</div>
<select><option>A very long choice that cannot fit in a tiny box</option></select><input>
<p>Two<br style="display:none">words</p>
<img src="data:image/png;base64,AA==" alt="Missing">
<canvas width="0" height="0"></canvas><video style="height:0"></video>
<img width="110" height="64" alt="One" src="data:image/gif;base64,R0lGODlhAQABAIAAAAUEBAAAACwAAAAAAQABAAACAkQBADs=">
<img width="110" height="64" style="opacity:0" alt="Two" src="data:image/gif;base64,R0lGODlhAQABAIAAAAUEBAAAACwAAAAAAQABAAACAkQBADs=">
<script src="/unused.js?query=internal-example"></script>
</body></html>`

for (const name of process.env.ENGINE ? [process.env.ENGINE] : Object.keys(engines)) {
  describe(name + ' / inspect', { timeout: 120000 }, () => {
    let browser
    before(async () => { browser = await engines[name].launch() })
    after(async () => { await browser?.close() })

    test('a compact clean page has no initial signals in either layout', async () => {
      const report = await inspectHTML(browser, valid, { settleMs: 90 })
      assert.equal(report.needsReview, false, JSON.stringify(report))
      assert.deepEqual(report.views.map(v => v.viewport.width), [1280, 390])
      assert.equal(browser.contexts().length, 0)
    })

    test('known faults link to the guide and disclose no sample content', async () => {
      const result = await inspectHTML(browser, invalid, {
        viewports: [{ width: 390, height: 844 }], reducedMotion: 'reduce',
      })
      assert.equal(result.needsReview, true)
      const found = result.views[0].findings
      for (const item of found) assert.equal(signals.get(item.signal), item.id)
      const codes = new Set(found.map(f => f.signal))
      for (const signal of ['empty-contact','progress-name','control-name','offline-dependency',
        'covered-target','broken-image','reduced-loop','fragment-target','soft-image','charset-position',
        'page-overflow','label-conflict','transparent-image','empty-main','repeated-photo','transparent-control',
        'control-overflow','canvas-size','expanded-hidden','self-fragment','joined-words','flat-media',
        'icon-reference','menu-overflow','symbol-glyph','select-width']) {
        assert.ok(codes.has(signal), 'missing ' + signal + ' in ' + [...codes])
      }
      const text = JSON.stringify(result)
      for (const privateText of ['Secret Name','unavailable','internal-example','unused.js','Delete order','data:image']) {
        assert.ok(!text.includes(privateText))
      }
    })

    test('bookmark links and closed details do not create spurious hit failures', async () => {
      const page = await browser.newPage()
      try {
        await page.setContent(`<details id="note"><summary>Example</summary>
          <a rel="bookmark" href="#note">Direct link</a><button></button></details>`)
        const read = async () => (await inspectPage(page)).findings.map(item => item.signal)
        const closed = await read()
        for (const code of ['covered-target', 'self-fragment', 'control-name']) assert.ok(!closed.includes(code))
        await page.click('summary')
        const open = await read()
        assert.ok(open.includes('control-name'))
        assert.ok(!open.includes('self-fragment'))
      } finally {
        await page.close()
      }
    })

    test('focus hidden by a covering layer is independently reported', async () => {
      const page = await browser.newPage()
      try {
        await page.setContent('<button>Read</button><div style="position:fixed;inset:0;background:white"></div>')
        await page.locator('button').focus()
        const { findings } = await inspectPage(page)
        assert.ok(findings.some(f => f.signal === 'focus-covered'))
        await page.locator('div').evaluate(el => el.remove())
        assert.ok(!(await inspectPage(page)).findings.some(f => f.signal === 'focus-covered'))
      } finally {
        await page.close()
      }
    })

    test('pending image and loading fonts are distinct from broken images', async () => {
      const page = await browser.newPage()
      try {
        await page.route('https://assets.invalid/**', route => route.abort())
        await page.setContent(valid)
        // Override deterministic inputs in this synthetic fixture only.
        await page.evaluate(() => {
          const img = document.createElement('img')
          img.setAttribute('src', 'data:,')
          Object.defineProperty(img, 'complete', { value: false })
          document.body.appendChild(img)
          Object.defineProperty(document.fonts, 'status', { value: 'loading' })
        })
        const codes = (await inspectPage(page)).findings.map(f => f.signal)
        assert.ok(codes.includes('pending-image'))
        assert.ok(codes.includes('font-loading'))
        assert.ok(!codes.includes('broken-image'))
      } finally {
        await page.close()
      }
    })

    test('duplicate transfer signal requires actual transfer size in the input', async () => {
      const page = await browser.newPage()
      try {
        await page.setContent(valid)
        await page.evaluate(() => {
          const img = new Image()
          img.src = 'data:image/gif;base64,R0lGODlhAQABAIAAAAUEBAAAACwAAAAAAQABAAACAkQBADs='
          document.body.appendChild(img)
          window.timing = (size) => {
            const request = { name: img.currentSrc, initiatorType: 'img', transferSize: size }
            Object.defineProperty(performance, 'getEntriesByType', {
              configurable: true, value: () => [request, request],
            })
          }
        })
        await page.locator('img').evaluate(img => img.decode())
        for (const size of [120, 0]) {
          await page.evaluate(n => window.timing(n), size)
          const report = await inspectPage(page)
          assert.equal(report.findings.some(f => f.signal === 'duplicate-image-fetch'), size > 0)
        }
      } finally {
        await page.close()
      }
    })

    test('launch warnings distinguish intended defaults and never submit a form', async () => {
      const page = await browser.newPage()
      try {
        await page.setContent(`<meta name="Robots" content="follow, NOINDEX">
          <form id="demo"><input value="private-field"><button>Save</button>
          <button type="button" formnovalidate>Preview</button>
          <button disabled formaction="/skip">Later</button></form>
          <button form="demo" formaction="/private-path" formmethod="post">Finish</button>`)
        await page.evaluate(() => document.addEventListener('submit', event => {
          event.preventDefault()
          window.submitted = true
        }))
        const hits = async () => (await inspectPage(page)).findings.filter(f => ['AV-415','AV-418'].includes(f.id))
        const found = await hits()
        assert.deepEqual(found.map(f=>f.id).sort(), ['AV-415','AV-418'])
        assert.equal(found.find(f=>f.id==='AV-415').evidence.method,true)
        assert.doesNotMatch(JSON.stringify(found),/private-field|private-path/)
        assert.equal(await page.evaluate(() => Boolean(window.submitted)), false)
        await page.evaluate(() => {
          document.querySelector('meta').content = 'index, follow, noimageindex'
          document.querySelector('button[form]').remove()
        })
        assert.deepEqual(await hits(),[])
        await page.evaluate(() => { document.querySelector('meta').content = 'none' })
        assert.deepEqual((await hits()).map(f=>f.id),['AV-418'])
      } finally {
        await page.close()
      }
    })

    test('invalid viewports cannot silently yield an empty pass', async () => {
      for (const viewports of [[], [{width: 0,height: 200}], [{width: 250,height: 1.25}]]) {
        await assert.rejects(inspectHTML(browser, valid, { viewports }), TypeError)
      }
    })

    test('a control added by interaction can be inspected explicitly', async () => {
      let signalsSeen
      await checkOffline(browser, valid, {
        exercise: page => page.evaluate(() => document.body.insertAdjacentHTML('beforeend','<button></button>')),
        afterSettle: async page => { signalsSeen = (await inspectPage(page)).findings },
      })
      assert.ok(signalsSeen.some(f => f.id === 'AV-016'))
    })
  })
}
