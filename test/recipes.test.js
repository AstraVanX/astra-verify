// Deliberately broken and repaired controls for seven everyday interaction bugs.
// Each case checks an observable outcome. A timeout or crash must never count
// as an expected failure.
import { test, describe, before, after, beforeEach, afterEach } from 'node:test'
import assert from 'node:assert/strict'
import { chromium, firefox, webkit } from 'playwright'
import { observeSwitch } from '../src/index.js'

const engines = { chromium, firefox, webkit }
for (const name of process.env.ENGINE ? [process.env.ENGINE] : Object.keys(engines)) {
  describe(name + ' / interaction recipes', { timeout: 120000 }, () => {
    let page, browser
    before(async () => { browser = await engines[name].launch() })
    after(async () => { await browser?.close() })
    beforeEach(async () => {
      page = await browser.newPage({ viewport: { width: 900, height: 620 } })
      page.setDefaultTimeout(5000)
    })
    afterEach(async () => { await page?.close() })

    for (const broken of [true, false]) {
      const state = broken ? 'broken' : 'fixed'

      test(state + ' / 1. the previous selection matters', async () => {
        await page.setContent(`<button id="a">First</button><button id="b">Second</button>
          <h2>Order</h2><p>Choose a drink</p>`)
        await page.evaluate(bug => {
          const line = document.querySelector('h2')
          const out = document.querySelector('p')
          document.querySelector('#a').onclick = () => { out.textContent = 'Coffee' }
          document.querySelector('#b').onclick = () => {
            if (bug && out.textContent === 'Coffee') {
              line.style.transform = 'translateY(80px)'
              setTimeout(() => { line.style.transform = '' }, 180)
            }
            out.textContent = 'Tea'
          }
        }, broken)
        const select = () => observeSwitch(page, {
          anchor: 'h2', result: 'p', expectedText: 'Tea', settleMs: 380, maxGapMs: 240,
        }, () => page.click('#b'))
        assert.equal((await select()).status, 'pass')
        await page.click('#a')
        const report = await select()
        assert.equal(report.status, broken ? 'fail' : 'pass')
        assert.equal(report.tracks.anchor.y.peak, broken ? 80 : 0)
        assert.equal(report.tracks.anchor.y.end, 0)
      })

      test(state + ' / 2. reopen a dialog and return focus and scroll', async () => {
        await page.setContent(`<style>body{height:2300px;padding-top:720px}</style>
          <button id="launch">Details</button><dialog><button id="close">Back</button></dialog>`)
        await page.evaluate(bug => {
          scrollTo(0, 600)
          const modal = document.querySelector('dialog')
          const launch = document.querySelector('#launch')
          let opens = 0
          launch.onclick = () => {
            launch.focus()
            modal.showModal()
            document.documentElement.style.overflow = 'hidden'
            opens++
          }
          document.querySelector('#close').onclick = () => {
            modal.close()
            if (!bug || opens === 1) document.documentElement.style.overflow = ''
            launch.focus({ preventScroll: true })
          }
        }, broken)
        const initial = await page.evaluate(() => scrollY)
        for (let i = 0; i < 2; i++) {
          await page.click('#launch')
          await page.click('#close')
          assert.ok(await page.locator('#launch').evaluate(el => el === document.activeElement))
          assert.equal(await page.evaluate(() => scrollY), initial)
        }
        const locked = await page.evaluate(() => getComputedStyle(document.documentElement).overflowY === 'hidden')
        assert.equal(locked, broken)
        if (!locked) {
          await page.mouse.move(400, 400)
          await page.mouse.wheel(0, 200)
          await page.waitForFunction(y => scrollY > y, initial)
        }
      })

      test(state + ' / 3. SVG click is still an inside click', async () => {
        await page.setContent(`<button aria-label="Menu" style="padding:20px"><svg width="30" height="30">
          <path fill="currentColor" d="M0 0H30V30H0Z"/></svg></button><nav hidden>Settings</nav><p>Outside</p>`)
        await page.evaluate(bug => {
          const trigger = document.querySelector('button')
          const panel = document.querySelector('nav')
          trigger.addEventListener('click', () => {
            panel.hidden = !panel.hidden
            trigger.querySelector('svg').innerHTML = '<circle cx="15" cy="15" r="14"/>'
          })
          document.addEventListener('click', event => {
            if (bug ? !trigger.contains(event.target) : !event.composedPath().includes(trigger)) panel.hidden = true
          })
        }, broken)
        await page.locator('path').click()
        assert.equal(await page.locator('nav').isVisible(), !broken)
        await page.click('p')
        assert.equal(await page.locator('nav').isVisible(), false)
        await page.locator('button').click({ position: { x: 8, y: 8 } })
        assert.equal(await page.locator('nav').isVisible(), true)
        await page.click('p')
        assert.equal(await page.locator('nav').isVisible(), false)
      })

      test(state + ' / 4. late response, copy payload and actual download', async () => {
        await page.setContent(`<button id="a">Amber</button><button id="b">Mint</button>
          <output></output><button id="copy">Copy</button><a download="choice.txt">Save</a>`)
        await page.evaluate(bug => {
          const pending = {}
          let current
          for (const id of ['a', 'b']) {
            document.getElementById(id).onclick = () => {
              current = id
              pending[id] = () => {
                const value = document.getElementById(id).textContent
                if (current === id) document.querySelector('output').textContent = value
                if (bug || current === id) {
                  document.querySelector('#copy').onclick = () => { window.copyPayload = value }
                  document.querySelector('a').href = URL.createObjectURL(new Blob([value], { type: 'text/plain' }))
                }
              }
            }
          }
          window.resolve = id => pending[id]()
        }, broken)
        await page.click('#a')
        await page.click('#b')
        await page.evaluate(() => { window.resolve('b'); window.resolve('a') })
        await page.click('#copy')
        const [file] = await Promise.all([page.waitForEvent('download'), page.click('a')])
        const bytes = []
        for await (const chunk of await file.createReadStream()) bytes.push(chunk)
        assert.equal(await page.locator('output').innerText(), 'Mint')
        assert.equal(await page.evaluate(() => window.copyPayload), broken ? 'Amber' : 'Mint')
        assert.equal(Buffer.concat(bytes).toString(), broken ? 'Amber' : 'Mint')
      })

      test(state + ' / 5. image retry repairs the visible image', async () => {
        await page.setContent(`<img id="main" width="60" height="60" alt="Cup" src="data:image/png;base64,AA==">
          <img id="preload" hidden alt=""><button>Retry</button>`)
        await page.evaluate(bug => {
          document.querySelector('button').onclick = () => {
            const node = document.querySelector(bug ? '#preload' : '#main')
            node.src = 'data:image/svg+xml,' + encodeURIComponent(
              '<svg xmlns="http://www.w3.org/2000/svg" width="60" height="60"><rect width="60" height="60"/></svg>')
          }
        }, broken)
        await page.click('button')
        await page.waitForFunction(() => [...document.images].some(img => img.naturalWidth > 0))
        const visible = page.locator('#main')
        assert.equal(await visible.isVisible(), true)
        assert.equal(await visible.evaluate(img => img.complete && img.naturalWidth > 0), !broken)
      })

      test(state + ' / 6. first visit versus warm state', async () => {
        await page.route('https://fixture.invalid/**', route => route.fulfill({
          contentType: 'text/html', body: `<button>Open</button><p>Closed</p>`,
        }))
        for (const warm of [false, true]) {
          await page.goto('https://fixture.invalid/start')
          await page.evaluate(bug => {
            const ready = localStorage.getItem('visited')
            localStorage.setItem('visited', '1')
            if (ready || !bug) document.querySelector('button').onclick = () => {
              document.querySelector('p').textContent = 'Open'
            }
          }, broken)
          await page.click('button')
          assert.equal(await page.locator('p').innerText(), broken && !warm ? 'Closed' : 'Open')
        }
      })

      test(state + ' / 7. Enter and both submit buttons reach the intended test endpoint', async () => {
        // A draft is the safe default. Both targets return the same visible
        // confirmation, so inspect the intercepted request as well.
        const draft = '<button name="choice" value="draft">Save draft</button>'
        const send = '<button name="choice" value="send" formaction="/send" formmethod="post">Send</button>'
        await page.route('https://fixture.invalid/**', route => {
          const start = new URL(route.request().url()).pathname === '/form'
          return route.fulfill({contentType:'text/html', body: start
            ? `<form action="/draft"><input name="item" required>${broken ? send+draft : draft+send}</form>`
            : '<p>Saved</p>'})
        })
        for (const action of ['Save draft','Send','Enter']) {
          await page.goto('https://fixture.invalid/form')
          await page.fill('input','tea')
          const [request] = await Promise.all([
            page.waitForRequest(r => r.isNavigationRequest()),
            action === 'Enter' ? page.press('input','Enter') : page.getByRole('button',{name:action}).click(),
          ])
          assert.equal(await page.innerText('p'),'Saved')
          const url = new URL(request.url())
          const data = new URLSearchParams(request.postData() || url.search)
          const sends = action === 'Send' || (broken && action === 'Enter')
          assert.equal(url.pathname,sends ? '/send' : '/draft')
          assert.equal(request.method(),sends ? 'POST' : 'GET')
          assert.equal(data.get('choice'),sends ? 'send' : 'draft')
          assert.equal(data.get('item'),'tea')
        }
      })
    }
  })
}
