import { setTimeout as delay } from 'node:timers/promises'

const address = 'https://document.invalid/index.html'

/** Exercise trusted, self-contained HTML in a fresh offline browser context. */
export async function checkOffline(browser, html, options = {}) {
  const { exercise, settleMs = 300, ready, viewport, reducedMotion, afterSettle } = options
  if (typeof html !== 'string' || !html.trim()) throw new TypeError('Supply non-empty HTML')
  if (!Number.isFinite(settleMs) || settleMs < 0 || settleMs > 60000) throw new RangeError('Invalid settleMs')
  if (ready !== undefined && (typeof ready !== 'string' || !ready.trim())) throw new TypeError('Invalid selector')
  if (exercise !== undefined && typeof exercise !== 'function') throw new TypeError('Invalid exercise')
  if (afterSettle !== undefined && typeof afterSettle !== 'function') throw new TypeError('Invalid afterSettle')
  const context = await browser.newContext({ serviceWorkers: 'block', acceptDownloads: false, viewport, reducedMotion })
  const blocked = {}
  let pageErrors = 0
  let popups = 0
  let dialogs = 0
  let served = false
  const count = kind => { blocked[kind] = (blocked[kind] ?? 0) + 1 }
  try {
    context.setDefaultTimeout(5000)
    await context.routeWebSocket(/.*/, ws => {
      count('websocket')
      return ws.close()
    })
    await context.route(/.*/, async route => {
      const req = route.request()
      if (!served && req.url() === address && req.isNavigationRequest()) {
        served = true
        return route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: '<!doctype html><title>Local check</title>' })
      }
      await route.abort('internetdisconnected')
    })
    const page = await context.newPage()
    context.on('page', child => {
      popups++
      child.close().catch(() => {})
    })
    page.on('dialog', dialog => {
      dialogs++
      dialog.dismiss().catch(() => {})
    })
    page.on('pageerror', () => { pageErrors++ })
    await page.goto(address, { waitUntil: 'load' })
    // A fresh origin gives relative links a base. Firefox and WebKit may
    // reject even a fulfilled navigation in a context born offline.
    // Offline failures can occur before route handlers run. Count the
    // request event, never record its URL, query, body or cookies.
    context.on('request', request => {
      if (!/^(?:data|blob|about):/i.test(request.url())) count(request.resourceType())
    })
    await context.setOffline(true)
    await page.setContent(html, { waitUntil: 'load' })
    if (exercise) await exercise(page)
    await delay(settleMs)
    if (afterSettle) await afterSettle(page)
    const state = await page.evaluate(selector => {
      const nodes = selector ? document.querySelectorAll(selector) : []
      const node = selector ? (nodes.length === 1 ? nodes[0] : null) : document.body
      let visible = Boolean(node && node.getClientRects().length)
      for (let p = node; p && visible; p = p.parentElement) {
        const style = getComputedStyle(p)
        visible = style.display !== 'none' && style.visibility === 'visible' && Number(style.opacity) > 0
      }
      const hasContent = !!node && (Boolean((node.innerText || '').trim()) ||
        Boolean(node.matches('img,svg,video,canvas,input') || node.querySelector('img,svg,video,canvas,input')))
      return {
        ready: visible && hasContent,
        brokenImages: [...document.images].filter(img => img.complete && !img.naturalWidth).length,
      }
    }, ready)
    const changedDocument = page.url().split('#')[0] !== address
    return {
      ok: served && state.ready && !state.brokenImages && !Object.keys(blocked).length &&
        !pageErrors && !popups && !dialogs && !changedDocument,
      ...state, changedDocument, blocked, pageErrors, popups, dialogs,
    }
  } finally {
    await context.close()
  }
}
