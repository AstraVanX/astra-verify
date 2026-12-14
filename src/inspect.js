import { readFile } from 'node:fs/promises'
import { checkOffline } from './offline.js'

const catalogURL = new URL('../skills/website-regression/assets/catalog.json', import.meta.url)

let guide
async function signals() {
  if (!guide) {
    const data = JSON.parse(await readFile(catalogURL, 'utf8'))
    const index = new Map(data.checks.filter(c => c.signal).map(c => [c.signal, c.id]))
    guide = { version: data.version, index }
  }
  return guide
}

// Self-contained. No DOM content, supplied selectors, hrefs, URLs or images
// are serialized into the report. Ordinals refer to the current DOM order.
function collect() {
  const findings = []
  const nodes = [...document.querySelectorAll('*')]
  const numbers = new Map(nodes.map((n, i) => [n, i + 1]))
  let truncated = false
  const add = (signal, element, evidence = {}, severity = 'review') => {
    if (findings.length >= 500) {
      truncated = true
      return
    }
    findings.push({ signal, element: numbers.get(element) ?? 0, evidence, severity })
  }
  const normalize = value => (value || '').replace(/\s+/g, ' ').trim()
  const positive = node => node.getClientRects().length > 0
  const visibleStyle = node => {
    for (let p = node; p; p = p.parentElement) {
      // Closed details can retain layout boxes. Only the first summary
      // and its children are interactive while the disclosure is closed.
      if (p !== node && p.tagName === 'DETAILS' && !p.open &&
          !p.querySelector(':scope > summary')?.contains(node)) return false
      const s = getComputedStyle(p)
      if (s.display === 'none' || s.visibility !== 'visible' || s.contentVisibility === 'hidden') return false
    }
    return true
  }
  const transparent = node => {
    for (let p = node; p; p = p.parentElement) {
      if (Number(getComputedStyle(p).opacity) === 0) return true
    }
    return false
  }
  const labels = node => {
    const ids = (node.getAttribute('aria-labelledby') || '').split(/\s+/).filter(Boolean)
    const refs = ids.map(id => document.getElementById(id)?.textContent || '').join(' ')
    return normalize(refs) || normalize(node.getAttribute('aria-label')) ||
      normalize([...node.labels || []].map(n => n.innerText).join(' ')) ||
      normalize(node.getAttribute('alt')) || normalize(node.getAttribute('title'))
  }
  const area = document.documentElement
  const width = area.clientWidth
  const height = area.clientHeight
  const overflow = Math.max(0, area.scrollWidth - width)
  if (overflow > 1) add('page-overflow', area, { extraPx: overflow })
  if (document.fonts?.status === 'loading') add('font-loading', area)
  if (!document.querySelector('link[rel~="icon" i][href]')) add('icon-reference', document.head)
  const charset = document.head?.querySelector('meta[charset],meta[http-equiv="content-type" i]')
  if (!charset || [...document.head.children].some(el =>
    ['SCRIPT', 'STYLE'].includes(el.tagName) && (el.compareDocumentPosition(charset) & Node.DOCUMENT_POSITION_FOLLOWING))) {
    add('charset-position', document.head, { missing: !charset })
  }
  for (const meta of document.querySelectorAll('meta[name="robots" i]')) {
    if (meta.content.toLowerCase().split(/[,\s]+/).some(v => v === 'noindex' || v === 'none')) {
      add('robots-noindex', meta)
    }
  }
  // Inspect declarations only. No activation, submission or field values.
  for (const el of document.querySelectorAll('button,input')) {
    if (!el.form || el.matches(':disabled') || !['submit','image'].includes(el.type)) continue
    const keys = ['formaction','formmethod','formenctype','formnovalidate','formtarget']
    if (keys.some(k => el.hasAttribute(k))) {
      add('submit-override', el, {
        action: el.hasAttribute('formaction'), method: el.hasAttribute('formmethod'),
        encoding: el.hasAttribute('formenctype'), target: el.hasAttribute('formtarget'),
        skipValidation: el.hasAttribute('formnovalidate'),
      })
    }
  }
  for (const main of document.querySelectorAll('main,[role="main"]')) {
    if (!normalize(main.innerText) && !main.querySelector('img,svg,canvas,video,iframe,input')) add('empty-main', main)
  }
  for (const meter of document.querySelectorAll('progress,[role="progressbar"]')) {
    if (!labels(meter)) add('progress-name', meter)
  }
  for (const link of document.querySelectorAll('a[href]')) {
    const value = link.getAttribute('href').trim()
    if (/^(mailto|tel):(?:\?.*)?$/i.test(value)) add('empty-contact', link, {}, 'error')
    if (!value.startsWith('#') || value.length === 1 || value.includes(':~:')) continue
    let id
    try { id = decodeURIComponent(value.slice(1)) } catch {
      add('fragment-target', link, { malformed: true })
      continue
    }
    const target = document.getElementById(id) || [...document.getElementsByName(id)].find(n => n.tagName === 'A')
    if (!target && id.toLowerCase() !== 'top') add('fragment-target', link)
    if (target === link || (target?.contains(link) && !link.relList.contains('bookmark'))) add('self-fragment', link)
  }
  const images = new Map()
  for (const img of document.images) {
    if (!img.currentSrc && !img.hasAttribute('src') && !img.hasAttribute('srcset')) continue
    if (!visibleStyle(img)) continue
    const r = img.getBoundingClientRect()
    if (!img.complete) add('pending-image', img, { lazy: img.loading === 'lazy' })
    else if (!img.naturalWidth) add('broken-image', img, {}, 'error')
    else if (positive(img)) {
      if (transparent(img)) add('transparent-image', img)
      if (r.width > img.naturalWidth * 1.2 && r.width > 40 &&
          !/\.svg(?:[?#]|$)|^data:image\/svg/i.test(img.currentSrc)) {
        add('soft-image', img, { renderedPx: Math.round(r.width), naturalPx: img.naturalWidth })
      }
      if (r.width >= 100 && r.height >= 60 && img.currentSrc) {
        if (images.has(img.currentSrc)) add('repeated-photo', img, { first: images.get(img.currentSrc) })
        else images.set(img.currentSrc, numbers.get(img))
      }
    }
  }
  for (const el of document.querySelectorAll('video,canvas,iframe')) {
    if (!visibleStyle(el)) continue
    const r = el.getBoundingClientRect()
    if (r.width === 0 || r.height === 0) add('flat-media', el)
    if (el.tagName === 'CANVAS' && (!el.width || !el.height)) add('canvas-size', el, {}, 'error')
  }
  for (const br of document.querySelectorAll('br')) {
    if (getComputedStyle(br).display !== 'none' || !visibleStyle(br.parentElement)) continue
    if (/[a-z]$/i.test(br.previousSibling?.textContent || '') && /^[a-z]/i.test(br.nextSibling?.textContent || '')) {
      add('joined-words', br)
    }
  }
  const glyph = /[\u2190-\u21ff\u23e9-\u23fa\u260e\u2709\u25b6\u25c0\u27a1\u2b05\u2b06\u2b07]|\p{Emoji_Presentation}/u
  const controls = document.querySelectorAll(
    'a[href],button,input:not([type=hidden]),select,textarea,[role=button],[role=tab],[tabindex]')
  for (const control of controls) {
    if (control.matches(':disabled,[inert]') || control.closest('[inert]') ||
        !positive(control) || !visibleStyle(control)) continue
    const rect = control.getBoundingClientRect()
    const text = normalize(control.innerText)
    const accessible = labels(control)
    const isAction = control.matches('a,button,[role="button"],[role="tab"]')
    if (isAction && !text && !accessible &&
        !control.querySelector('img[alt]:not([alt=""]),svg title,[aria-label]') &&
        !control.matches('input[value]')) add('control-name', control)
    if (isAction && text && control.hasAttribute('aria-label') && accessible &&
        !accessible.toLowerCase().includes(text.toLowerCase())) add('label-conflict', control)
    if (isAction && [text, getComputedStyle(control, '::before').content,
      getComputedStyle(control, '::after').content].some(v => glyph.test(v))) add('symbol-glyph', control)
    if (transparent(control) && control.tabIndex >= 0) add('transparent-control', control)
    if (control.matches('input,select,textarea,a[href^="mailto:"],a[href^="tel:"]') &&
        (rect.left < -1 || rect.right > width + 1)) add('control-overflow', control)
    if (control.getAttribute('aria-expanded') === 'true') {
      const group = control.getAttribute('aria-controls')
      const panel = group && document.getElementById(group)
      if (group && (!panel || !positive(panel) || !visibleStyle(panel) || transparent(panel) ||
          !panel.getBoundingClientRect().height)) add('expanded-hidden', control)
    }
    if (control.tagName === 'SELECT' && !control.multiple && control.options.length) {
      const style = getComputedStyle(control)
      const ctx = document.createElement('canvas').getContext('2d')
      if (ctx) {
        ctx.font = [style.fontStyle, style.fontWeight, style.fontSize, style.fontFamily].join(' ')
        let longest = 0
        for (const option of control.options) longest = Math.max(longest, ctx.measureText(option.label).width)
        const room = control.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight)
        if (longest > room + 1) add('select-width', control, { neededPx: Math.ceil(longest), roomPx: Math.floor(room) })
      }
    }
    const x = rect.left + rect.width / 2
    const y = rect.top + rect.height / 2
    if (x < 0 || y < 0 || x >= width || y >= height) continue
    const hit = document.elementFromPoint(x, y)
    if (!hit || control.contains(hit) || hit.closest('label')?.control === control) continue
    if (isAction && getComputedStyle(control).pointerEvents !== 'none') add('covered-target', control)
    if (control === document.activeElement) add('focus-covered', control)
  }
  for (const menu of document.querySelectorAll('nav,[role=menu],[role=navigation]')) {
    if (!visibleStyle(menu) || !positive(menu) || transparent(menu)) continue
    const box = menu.getBoundingClientRect()
    if (box.left < -1 || box.right > width + 1 || menu.scrollWidth > menu.clientWidth + 1) add('menu-overflow', menu)
  }
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
    for (const anim of document.getAnimations?.() || []) {
      if (anim.playState === 'running' && anim.effect?.getTiming().iterations === Infinity) {
        add('reduced-loop', anim.effect.target)
      }
    }
  }
  const resources = new Map()
  for (const entry of performance.getEntriesByType('resource')) {
    if (!['img','link','css'].includes(entry.initiatorType) || !(entry.transferSize > 0)) continue
    const n = resources.get(entry.name) || 0
    resources.set(entry.name, n + 1)
  }
  for (const img of document.images) {
    const transfers = resources.get(img.currentSrc)
    if (transfers > 1) add('duplicate-image-fetch', img, { transfers })
  }
  return { viewport: { width, height, dpr: devicePixelRatio }, elements: nodes.length, truncated, findings }
}

export async function inspectPage(page) {
  const { index } = await signals()
  const result = await page.evaluate(collect)
  for (const item of result.findings) {
    const id = index.get(item.signal)
    if (!id) throw new Error('Unknown inspection signal')
    item.id = id
  }
  return result
}

export async function inspectHTML(browser, html, options = {}) {
  const { index, version } = await signals()
  const { viewports = [{ width: 1280, height: 800 }, { width: 390, height: 844 }], settleMs = 350,
    reducedMotion = 'no-preference' } = options
  if (!Array.isArray(viewports) || !viewports.length || viewports.length > 8 ||
      !viewports.every(v => ['width', 'height'].every(k => Number.isInteger(v?.[k]) && v[k] > 0 && v[k] <= 8192))) {
    throw new TypeError('Use one to eight viewports with integer dimensions between 1 and 8192')
  }
  const views = []
  for (const { width, height } of viewports) {
    let snapshot
    const offline = await checkOffline(browser, html, {
      viewport: { width, height }, reducedMotion, settleMs,
      afterSettle: async page => { snapshot = await inspectPage(page) },
    })
    const blocked = Object.values(offline.blocked).reduce((sum, n) => sum + n, 0)
    if (blocked) snapshot.findings.push({
      id: index.get('offline-dependency'), signal: 'offline-dependency', severity: 'review',
      element: 0, evidence: { requests: blocked },
    })
    views.push({ ...snapshot, offline })
  }
  const needsReview = views.some(view => view.findings.length || view.truncated || !view.offline.ok)
  return { kind: 'astra-inspection', schema: 1, version, needsReview, views }
}
