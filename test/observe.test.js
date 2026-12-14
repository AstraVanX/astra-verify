import { test, describe, before, after, beforeEach, afterEach } from 'node:test'
import assert from 'node:assert/strict'
import { setTimeout as delay } from 'node:timers/promises'
import { chromium, firefox, webkit } from 'playwright'
import { observeSwitch, expectStableSwitch, SwitchError } from '../src/index.js'

const engines = { chromium, firefox, webkit }
const names = process.env.ENGINE ? [process.env.ENGINE] : Object.keys(engines)
const options = {
  anchor: '#reading', container: '#tray', result: '#selection', expectedText: 'Tea for two',
  settleMs: 310, trace: true, maxGapMs: 240,
}

for (const name of names) {
  describe(name + ' / same-page changes', { timeout: 120000 }, () => {
    let browser, page
    before(async () => { browser = await engines[name].launch() })
    after(async () => { await browser?.close() })
    beforeEach(async () => {
      page = await browser.newPage({ viewport: { width: 960, height: 640 } })
      page.setDefaultTimeout(4000)
      await page.setContent(`<!doctype html>
        <style>body{min-height:2400px} #tray{width:500px;height:340px;overflow:auto}
        #reading{width:300px;height:40px} #spacer{height:800px;width:1100px}</style>
        <button id="one">First</button><button id="two">Second</button>
        <div id="tray"><div id="reading">Paragraph five</div><div id="spacer"></div></div>
        <div id="box"><p id="selection">Choose a size</p></div>`)
    })
    afterEach(async () => { await page?.close() })

    const select = fn => page.evaluate(change => {
      document.querySelector('#selection').textContent = 'Tea for two'
      const marker = document.querySelector('#reading')
      const tray = document.querySelector('#tray')
      if (change === 'vertical') marker.style.transform = 'translateY(210px)'
      if (change === 'horizontal') marker.style.transform = 'translateX(-90px)'
      if (change === 'inner') tray.scrollTop = 80
      if (change === 'page') window.scrollTo(0, 70)
      if (change === 'subpixel') marker.style.transform = 'translateY(2.5px)'
      if (change === 'hidden') document.querySelector('#box').style.opacity = 0
      if (change === 'clipped') {
        const box = document.querySelector('#box')
        box.style.cssText = 'overflow:hidden;height:2px;width:180px'
        document.querySelector('#selection').style.transform = 'translateY(40px)'
      }
      if (change === 'offscreen') document.querySelector('#selection').style.transform = 'translateX(1500px)'
      if (change === 'duplicate') document.body.appendChild(document.querySelector('#selection').cloneNode(true))
      if (change === 'replace') marker.replaceWith(marker.cloneNode(true))
      if (change === 'late') setTimeout(() => { marker.style.transform = 'translateY(64px)' }, 460)
      setTimeout(() => {
        marker.style.transform = ''
        window.scrollTo(0, 0)
        tray.scrollTop = 0
      }, change === 'late' ? 640 : 140)
    }, fn)

    test('stable content updates pass, without returning the text', async () => {
      const report = await expectStableSwitch(page, options, () => select('fixed'))
      assert.equal(report.status, 'pass')
      assert.equal(report.samples.length, report.frames + 2)
      assert.ok(!JSON.stringify(report).includes('Tea for two'))
      assert.equal(report.tracks.anchor.y.peak, 0)
    })

    for (const [kind, track, axis, distance] of [
      ['vertical', 'anchor', 'y', 210], ['horizontal', 'anchor', 'x', 90],
      ['inner', 'container', 'y', 80], ['page', 'page', 'y', 70],
    ]) {
      test(kind + ' transient motion survives the return to zero', async () => {
        const report = await observeSwitch(page, options, () => select(kind))
        const stats = report.tracks[track][axis]
        assert.equal(report.status, 'fail')
        assert.equal(stats.peak, distance)
        assert.ok(stats.atMs > 0 && stats.atMs < report.elapsedMs)
        assert.equal(stats.end, 0)
        assert.ok(report.problems.includes(track + '-' + axis))
        assert.equal(report.result.matches, true)
      })
    }

    test('a longer window catches a jump at 460ms', async () => {
      const report = await observeSwitch(page, { ...options, settleMs: 830 }, () => select('late'))
      assert.equal(report.tracks.anchor.y.peak, 64)
      assert.ok(report.tracks.anchor.y.atMs >= 430)
      assert.equal(report.tracks.anchor.y.end, 0)
    })
    test('motion during an awaited action counts', async () => {
      const report = await observeSwitch(page, options, async () => {
        await select('vertical')
        await delay(260)
      })
      assert.equal(report.tracks.anchor.y.peak, 210)
      assert.equal(report.tracks.anchor.y.end, 0)
    })
    test('fractional motion within tolerance passes', async () => {
      const report = await expectStableSwitch(page, options, () => select('subpixel'))
      assert.ok(report.tracks.anchor.y.peak > 2)
    })
    for (const state of ['hidden', 'offscreen', 'clipped']) {
      test(state + ' text alone is insufficient', async () => {
        const report = await observeSwitch(page, options, () => select(state))
        assert.ok(report.result.matches)
        assert.equal(report.result.visible, false)
        assert.ok(report.problems.includes('result-hidden'))
      })
    }
    test('duplicate results are ambiguous', async () => {
      const r = await observeSwitch(page, options, () => select('duplicate'))
      assert.ok(r.problems.includes('result-count'))
    })
    test('a new DOM node at the same position is inconclusive', async () => {
      const r = await observeSwitch(page, options, () => select('replace'))
      assert.equal(r.status, 'inconclusive')
      assert.ok(r.issues.includes('anchor-replaced'))
    })
    test('too few frames is not a pass', async () => {
      const r = await observeSwitch(page, { ...options, minFrames: 10000 }, () => select('fixed'))
      assert.equal(r.status, 'inconclusive')
      assert.ok(r.issues.includes('too-few-frames'))
    })
    test('sparse samples remain inconclusive even with the correct final text', async () => {
      // Only the synthetic page uses this deliberately slow animation clock.
      await page.evaluate(() => {
        const raf = window.requestAnimationFrame.bind(window)
        window.requestAnimationFrame = callback => setTimeout(() => raf(callback), 90)
        window.cancelAnimationFrame = id => clearTimeout(id)
      })
      const r = await observeSwitch(page, { ...options, maxGapMs: 50, minFrames: 1 }, () => select('fixed'))
      assert.equal(r.status, 'inconclusive')
      assert.ok(r.result.matches)
      assert.ok(r.issues.includes('sampling-gap'))
    })
    test('wrong text and stale visible text do not pass', async () => {
      const r = await observeSwitch(page, { ...options, trace: false }, async () => {})
      assert.ok(r.problems.includes('wrong-result'))
      assert.equal('samples' in r, false)
      await select('fixed')
      const same = await observeSwitch(page, options, async () => {})
      assert.ok(same.problems.includes('result-already-present'))
      await expectStableSwitch(page, { ...options, requireChange: false }, async () => {})
    })
    test('the assertion throws with the report', async () => {
      await assert.rejects(expectStableSwitch(page, options, () => select('vertical')), err =>
        err instanceof SwitchError && err.message.includes('210.0px') && err.report.status === 'fail')
    })
    test('bad input does not run an action', async () => {
      for (const invalid of [{ anchor: 'missing' }, { tolerance: -1 }, { maxGapMs: 0 },
        { container: '#selection' }, { settleMs: NaN }, { minFrames: 1.5 }, { expectedText: '' }]) {
        let ran = false
        await assert.rejects(observeSwitch(page, { ...options, ...invalid }, () => { ran = true }))
        assert.equal(ran, false)
      }
    })
    test('the original action error is preserved', async () => {
      const error = new Error('unexpected click')
      await assert.rejects(observeSwitch(page, options, () => { throw error }), e => e === error)
      await expectStableSwitch(page, options, () => select('fixed'))
    })
  })
}
