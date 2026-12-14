// Self-contained for Playwright serialization and the downloadable lab.
export function startMonitor({ anchor, container, result, expectedText, trace }) {
  const unique = selector => {
    const nodes = document.querySelectorAll(selector)
    return nodes.length === 1 ? nodes[0] : null
  }
  const marker = unique(anchor)
  const scroller = container ? unique(container) : null
  if (!marker) throw new Error('Anchor must resolve to one element')
  if (container && (!scroller || !scroller.contains(marker) || marker === scroller)) {
    throw new Error('Container must resolve to one ancestor of the anchor')
  }
  const normalize = text => String(text).trim().replace(/\s+/g, ' ')
  function shown(node) {
    if (!node || !node.isConnected) return false
    const rect = node.getBoundingClientRect()
    let left = Math.max(rect.left, 0)
    let right = Math.min(rect.right, innerWidth)
    let top = Math.max(rect.top, 0)
    let bottom = Math.min(rect.bottom, innerHeight)
    for (let p = node; p; p = p.parentElement) {
      if (p !== node && p.tagName === 'DETAILS' && !p.open &&
          !p.querySelector(':scope > summary')?.contains(node)) return false
      const style = getComputedStyle(p)
      if (Number(style.opacity) === 0 || style.visibility !== 'visible' ||
          style.display === 'none' || style.contentVisibility === 'hidden') return false
      if (p === node || (style.overflowX === 'visible' && style.overflowY === 'visible')) continue
      const r = p.getBoundingClientRect()
      if (style.overflowX !== 'visible') {
        left = Math.max(left, r.left + p.clientLeft)
        right = Math.min(right, r.left + p.clientLeft + p.clientWidth)
      }
      if (style.overflowY !== 'visible') {
        top = Math.max(top, r.top + p.clientTop)
        bottom = Math.min(bottom, r.top + p.clientTop + p.clientHeight)
      }
    }
    return right > left && bottom > top
  }

  if (!shown(marker)) throw new Error('The reading anchor must start in view')
  const textOf = node => normalize(node?.innerText ?? node?.textContent ?? '')
  const matches = node => Boolean(node) && textOf(node) === normalize(expectedText)
  const initial = unique(result)
  const initiallyMatched = matches(initial) && shown(initial)
  const axis = () => ({ peak: 0, atMs: 0, end: 0 })
  const track = () => ({ x: axis(), y: axis() })
  const tracks = { anchor: track(), page: track() }
  if (scroller) tracks.container = track()
  const offsets = () => {
    const box = marker.getBoundingClientRect()
    const values = { anchor: [box.left, box.top], page: [scrollX, scrollY] }
    if (scroller) values.container = [scroller.scrollLeft, scroller.scrollTop]
    return values
  }
  const origin = offsets()
  const t0 = performance.now()
  let last = 0
  let maxGapMs = 0
  let frames = 0
  let raf
  let stopped = false
  const issues = new Set()
  const samples = []
  const visibility = () => {
    if (document.hidden) issues.add('hidden-page')
  }
  document.addEventListener('visibilitychange', visibility)
  visibility()
  function sample(kind) {
    const t = performance.now() - t0
    maxGapMs = Math.max(maxGapMs, t - last)
    last = t
    if (kind === 'frame') frames++
    if (unique(anchor) !== marker || !marker.isConnected) {
      issues.add('anchor-replaced')
      return
    }
    if (scroller && (unique(container) !== scroller || !scroller.contains(marker))) {
      issues.add('container-replaced')
      return
    }
    const values = offsets()
    const point = { ms: t }
    for (const [name, position] of Object.entries(values)) {
      const delta = position.map((v, i) => v - origin[name][i])
      for (const [i, key] of ['x', 'y'].entries()) {
        const stat = tracks[name][key]
        stat.end = delta[i]
        if (Math.abs(delta[i]) > stat.peak) {
          stat.peak = Math.abs(delta[i])
          stat.atMs = t
        }
      }
      point[name] = delta
    }
    if (trace && samples.length < 5000) samples.push(point)
    else if (trace) issues.add('trace-limit')
  }
  function frame() {
    if (stopped) return
    sample('frame')
    raf = requestAnimationFrame(frame)
  }
  function stop() {
    stopped = true
    cancelAnimationFrame(raf)
    document.removeEventListener('visibilitychange', visibility)
  }
  sample('start')
  raf = requestAnimationFrame(frame)
  return {
    stop,
    finish() {
      stop()
      sample('end')
      const nodes = document.querySelectorAll(result)
      const final = nodes.length === 1 ? nodes[0] : null
      return {
        tracks, frames, maxGapMs, elapsedMs: last, issues: [...issues],
        result: { count: nodes.length, visible: shown(final), matches: matches(final), initiallyMatched },
        anchorVisible: shown(marker),
        ...(trace ? { samples } : {}),
      }
    },
  }
}
