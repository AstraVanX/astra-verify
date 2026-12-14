#!/usr/bin/env node
import { readFile } from 'node:fs/promises'
import { parseArgs } from 'node:util'
import { checkOffline, compareDelivery, observeSwitch } from '../src/index.js'

const help = `Usage
  astra-verify demo [--browser chromium|firefox|webkit] [--json]
  astra-verify offline FILE.html [--ready CSS] [--browser NAME] [--json]
  astra-verify compare ORIGINAL RECEIVED [--json]

Use offline only with trusted HTML. It executes page scripts.
Exit codes: 0 as expected, 1 check failed, 2 input or environment error.`

async function demonstration(browser) {
  const page = await browser.newPage()
  const reports = {}
  try {
    for (const scenario of ['jump', 'fixed']) {
      await page.setContent(`<button>Choose tea</button>
        <p id="line">Tea for two</p><p id="result">Select a size</p>`)
      await page.evaluate(shouldJump => {
        const line = document.querySelector('#line')
        document.querySelector('button').onclick = () => {
          document.querySelector('#result').textContent = 'Two cups'
          if (!shouldJump) return
          line.style.transform = 'translateY(210px)'
          setTimeout(() => { line.style.transform = '' }, 180)
        }
      }, scenario === 'jump')
      // Let the synthetic page reach a clickable state before starting the
      // measurement. A trial does not fire the handler. The real click, start
      // to finish, must still meet the normal sampling requirements.
      await page.locator('button').click({ trial: true, timeout: 5000 })
      reports[scenario] = await observeSwitch(page, {
        anchor: '#line', result: '#result', expectedText: 'Two cups', settleMs: 450,
      }, () => page.locator('button').click({ timeout: 5000 }))
    }
    const axis = reports.jump.tracks.anchor.y
    const ok = reports.jump.status === 'fail' && reports.jump.problems.includes('anchor-y') &&
      axis.peak === 210 && axis.end === 0 && reports.fixed.status === 'pass'
    return { ok, ...reports }
  } finally {
    await page.close()
  }
}

async function run() {
  const { values, positionals: [command, ...args] } = parseArgs({
    allowPositionals: true,
    options: { json: { type: 'boolean' }, help: { type: 'boolean', short: 'h' },
      ready: { type: 'string' }, browser: { type: 'string' } },
  })
  if (values.help || !command) {
    console.log(help)
    return command || values.help ? 0 : 2
  }
  const count = { demo: 0, offline: 1, compare: 2 }
  const engine = values.browser ?? 'chromium'
  if (!Object.hasOwn(count, command) || args.length !== count[command] ||
    (command !== 'offline' && values.ready !== undefined) || (command === 'compare' && values.browser) ||
    !['chromium', 'firefox', 'webkit'].includes(engine)) {
    console.error(help)
    return 2
  }
  let report
  if (command === 'compare') {
    report = compareDelivery(await readFile(args[0]), await readFile(args[1]))
  } else {
    const pw = await import('playwright')
    const browser = await pw[engine].launch()
    try {
      report = command === 'demo' ? await demonstration(browser) :
        await checkOffline(browser, await readFile(args[0], 'utf8'), { ready: values.ready })
    } finally {
      await browser.close()
    }
  }
  if (values.json || command !== 'demo') console.log(JSON.stringify(report, null, 2))
  else {
    for (const name of ['jump', 'fixed']) {
      const { tracks, frames, status } = report[name]
      const { peak, end } = tracks.anchor.y
      console.log(`${name.padEnd(5)} | peak ${peak} px | end ${end} px | ${frames} frames | ${status}`)
    }
    if (report.ok) console.log('Both controls behaved as expected.')
    else {
      console.error('Unexpected control result.')
      for (const name of ['jump', 'fixed']) {
        const { issues, problems, maxGapMs } = report[name]
        console.error(name, { issues, problems, maxGapMs })
      }
    }
  }
  return report.ok ? 0 : 1
}

try {
  process.exitCode = await run()
} catch (error) {
  const hint = error.code === 'ERR_MODULE_NOT_FOUND' ? 'Install playwright and its browser first.' :
    'Check the arguments, file, selector and Playwright browser installation.'
  console.error('Unable to finish. ' + hint)
  process.exitCode = 2
}
