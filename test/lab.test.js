import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { chromium, firefox, webkit } from 'playwright'
import { checkOffline } from '../src/index.js'

const engines = { chromium, firefox, webkit }
const lab = await readFile(new URL('../docs/index.html', import.meta.url), 'utf8')
for (const name of process.env.ENGINE ? [process.env.ENGINE] : Object.keys(engines)) {
  test(name + ' / downloadable demo works offline', { timeout: 60000 }, async () => {
    const browser = await engines[name].launch()
    try {
      const report = await checkOffline(browser, lab, {
        ready: '#bird',
        exercise: async page => {
          const current = selector => page.locator(selector).innerText()
          await page.setViewportSize({ width: 390, height: 844 })
          assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= 390))
          const locale = await page.locator('html').getAttribute('lang')
          await page.locator('#locale').click()
          assert.notEqual(await page.locator('html').getAttribute('lang'), locale)
          if (locale === 'en') await page.locator('#locale').click()
          for (const [mode, peak] of [['jump', 210], ['side', 90], ['late', 210], ['hidden', 0]]) {
            await page.selectOption('#mode', mode)
            await page.locator('#run').click()
            await page.waitForFunction(() => !document.querySelector('#cursor').disabled)
            assert.equal(await current('#peak'), String(peak))
            assert.equal(await current('#end'), '0')
            assert.equal(await current('#state'), mode === 'hidden' ? 'Result hidden' : 'Jump detected')
            await page.locator('#cursor').press('End')
            assert.ok((await current('#point')).endsWith('· 0 px'))
          }
          await page.locator('#fix').click()
          await page.waitForFunction(() => !document.querySelector('#cursor').disabled)
          assert.equal(await current('#state'), 'Stable')
        },
      })
      assert.ok(report.ok, JSON.stringify(report))
    } finally {
      await browser.close()
    }
  })
}
