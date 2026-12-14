import { setTimeout as delay } from 'node:timers/promises'
import { startMonitor } from './monitor.js'
export { checkOffline } from './offline.js'
export { compareDelivery } from './delivery.js'
export { inspectPage, inspectHTML } from './inspect.js'

function settings(options) {
  const defaults = {
    tolerance: 3, settleMs: 650, maxGapMs: 150, minFrames: 4, trace: false, requireChange: true,
  }
  const opts = { ...defaults, ...options }
  for (const key of ['anchor', 'result', 'expectedText']) {
    if (typeof opts[key] !== 'string' || !opts[key].trim()) throw new TypeError('Missing ' + key)
  }
  if (opts.container !== undefined && (typeof opts.container !== 'string' || !opts.container.trim())) {
    throw new TypeError('container must be a CSS selector')
  }
  for (const [key, min] of Object.entries({ tolerance: 0, settleMs: 0, minFrames: 1, maxGapMs: 1 })) {
    if (!Number.isFinite(opts[key]) || opts[key] < min) throw new RangeError('Invalid ' + key)
  }
  if (opts.settleMs > 60000 || !Number.isInteger(opts.minFrames)) throw new RangeError('Invalid timing')
  if (typeof opts.trace !== 'boolean' || typeof opts.requireChange !== 'boolean') {
    throw new TypeError('trace and requireChange must be booleans')
  }
  return opts
}

function judge(data, options) {
  const { tolerance, minFrames, maxGapMs, requireChange, settleMs } = options
  const problems = []
  const gaps = [...data.issues]
  if (data.frames < minFrames) gaps.push('too-few-frames')
  if (data.maxGapMs > maxGapMs) gaps.push('sampling-gap')
  for (const [name, track] of Object.entries(data.tracks)) {
    for (const axis of ['x', 'y']) {
      if (track[axis].peak > tolerance) problems.push(name + '-' + axis)
    }
  }
  if (data.result.count !== 1) problems.push('result-count')
  else {
    if (!data.result.visible) problems.push('result-hidden')
    if (!data.result.matches) problems.push('wrong-result')
  }
  if (requireChange && data.result.initiallyMatched) problems.push('result-already-present')
  if (!data.anchorVisible) problems.push('anchor-hidden')
  const status = gaps.length ? 'inconclusive' : problems.length ? 'fail' : 'pass'
  return { ...data, issues: gaps, problems, status, limits: { tolerance, settleMs, minFrames, maxGapMs } }
}

/** Observe a same-document action, including its execution time and a post-action window. */
export async function observeSwitch(page, options, action) {
  if (typeof action !== 'function') throw new TypeError('Supply an action callback')
  const opts = settings(options)
  const { anchor, container, result, expectedText, trace } = opts
  const handle = await page.evaluateHandle(startMonitor, { anchor, container, result, expectedText, trace })
  let finished = false
  try {
    await action()
    await delay(opts.settleMs)
    const data = await handle.evaluate(state => state.finish())
    finished = true
    return judge(data, opts)
  } finally {
    if (!finished) await handle.evaluate(state => state.stop()).catch(() => {})
    await handle.dispose().catch(() => {})
  }
}

export class SwitchError extends Error {
  constructor(report) {
    const details = [...report.issues, ...report.problems].map(code => {
      const [track, axis] = code.split('-')
      const stats = report.tracks[track]?.[axis]
      return stats ? code + ' peaked at ' + stats.peak.toFixed(1) + 'px (' +
        stats.atMs.toFixed(0) + 'ms), ended at ' + stats.end.toFixed(1) + 'px' : code
    })
    super('Switch ' + report.status + ' | ' + details.join(', '))
    this.name = 'SwitchError'
    this.report = report
  }
}

export async function expectStableSwitch(page, options, action) {
  const report = await observeSwitch(page, options, action)
  if (report.status !== 'pass') throw new SwitchError(report)
  return report
}
