# Astra Verify

**Catch a 210 px jump that ends at 0 px.**

A switch can show the right text and finish at exactly the right position.
Your reader still lost their place. Measure the line they were reading
throughout the click, alongside the page and its scroll container.

[Try the live demo](https://astravanx.github.io/astra-verify/) · [中文](README.zh-CN.md) · [Offline HTML](https://github.com/AstraVanX/astra-verify/releases/latest/download/demo.html) · [Report a case](https://github.com/AstraVanX/astra-verify/issues/new/choose)

[![An actual sample trace from the kingfisher demo. Peak movement 210 pixels and final movement zero.](media/kingfisher.png)](https://astravanx.github.io/astra-verify/)

## Try the controls

Open the [single-file lab](https://github.com/AstraVanX/astra-verify/releases/latest/download/demo.html)
in a browser, or run the reproducible controls with Node.js 20+.

```sh
git clone https://github.com/AstraVanX/astra-verify.git
cd astra-verify
npm ci
npx playwright install chromium
npm run demo
```

The demo succeeds when it catches the broken version **and** accepts the fix.
Frame counts depend on your browser.

| Control | Peak Y | Final Y | Expected check |
| --- | ---: | ---: | --- |
| Jump during the update | 210 px | 0 px | Fail |
| Fixed | 0 px | 0 px | Pass |

## Add one assertion to an existing Playwright test

Install from the [GitHub release](https://github.com/AstraVanX/astra-verify/releases/tag/v0.1.0).
This package is ESM. Use your project's Playwright installation and page.

```sh
npm install --save-dev https://github.com/AstraVanX/astra-verify/releases/download/v0.1.0/astravanx-astra-verify-0.1.0.tgz
```

```js
import { expectStableSwitch } from '@astravanx/astra-verify'

// Put the reading row and button in view before starting.
const report = await expectStableSwitch(page, {
  anchor: '#reading-row',
  container: '#orders',
  result: '#selection',
  expectedText: 'Tea for two',
  tolerance: 3,
  settleMs: 800,
}, () => page.getByRole('button', { name: 'Tea' }).click())

console.log(report.tracks.anchor.y)
```

Use `observeSwitch` with the same arguments to get the report without a
test assertion. The observer starts **before** the callback and keeps recording
for `settleMs` **after** it resolves. No screenshot, URL, page text or selector
is stored in the report. Caller and Playwright exceptions propagate unchanged.

| Field | Meaning |
| --- | --- |
| `anchor` | Unique CSS selector for the same visible DOM node throughout the change |
| `container` | Optional unique ancestor whose scroll offsets matter |
| `result`, `expectedText` | Final element and exact rendered text after normalizing whitespace |
| `tolerance` | Maximum absolute displacement on each axis in CSS pixels, default 3 |
| `settleMs` | Observation window after the action, default 650, maximum 60,000 |
| `minFrames`, `maxGapMs` | At least 4 animation callbacks, with no gap over 150 ms by default |
| `requireChange` | Reject a visible result that already matched at the start, default true |
| `trace` | Include signed per-sample deltas and timing, default false |

Each axis has `peak` (absolute), `atMs` (time to first peak) and `end` (signed).
The report distinguishes `problems` such as a shifted anchor from sampling
`issues` such as a replaced anchor or a hidden tab. A gap makes the status
`inconclusive` even if there are also observed problems. `expectStableSwitch`
throws a `SwitchError` with `.report` for both failure and inconclusive results.
An invalid initial selector or a lost page context raises an ordinary error.

**Choose the right test.** Use this for in-place changes with a stable reading
anchor. Keep the tab visible. [Animation callbacks](https://developer.mozilla.org/en-US/docs/Web/API/Window/requestAnimationFrame)
can miss changes between samples and after the window. These are geometry
measurements, not a recording of painted pixels. The result check covers
geometry, ancestor clipping, visibility and zero opacity. It cannot prove
legibility, contrast or freedom from overlays. Use separate expectations for
intentional scrolling, full navigation, frames or a virtualized replacement node.

## Check a single-file delivery

```js
import { readFile } from 'node:fs/promises'
import { checkOffline } from '@astravanx/astra-verify'

const offline = await checkOffline(browser, await readFile('guide.html', 'utf8'), {
  ready: '#chapter',
  exercise: async page => {
    await page.getByRole('button', { name: 'Read' }).click()
  },
})
if (!offline.ok) throw new Error(JSON.stringify(offline))
```

A fresh context receives a blank mocked document, then goes offline before
the supplied HTML runs. The check counts attempted dependencies, broken
images, script errors, dialogs and popups. It never attaches your normal
profile. [Service workers are blocked](https://playwright.dev/docs/api/class-browsercontext#browser-context-route).
Use **trusted HTML only**. Scripts run in a real browser. This is a smoke
test of the declared interaction under a simulated origin. It cannot establish
that every feature works from a local file or isolate hostile code.
The default post-action window here is 300 ms.

## Did the deployed file change?

Compare build bytes with a response from your own existing delivery check.
The helper itself makes no request. A server rewrite, newline conversion or
changed content will all change the digest.

```js
import { compareDelivery } from '@astravanx/astra-verify'

const report = compareDelivery(buildBytes, await response.body(), {
  status: response.status(),
  expectedType: 'text/html',
  contentType: response.headers()['content-type'],
})
if (!report.ok) throw new Error(report.problems.join(', '))
```

From a checkout, `node bin/verify.js compare original.html received.html`
compares two saved files. `npm run offline` checks the shipped lab. Add
`--browser firefox` or `--browser webkit` to browser commands if installed.
CLI exit 0 means the check met expectations, 1 indicates a mismatch and 2
means a setup or usage problem. The CLI needs the `playwright` package for
browser commands. The byte comparison has no browser dependency.

## Six broken/fixed recipes

[Run or adapt the controls](test/recipes.test.js) for prior selection order,
rapid dialog reopening, clicks on replaced SVG children, late responses and
downloads, visible image retry, and cold versus warm initialization. The copy
case checks the payload passed to a simulated copy handler. The download
uses the browser's actual file stream. No system clipboard access is needed.

```sh
npx playwright install chromium firefox webkit
npm test
node tools/build-demo.mjs --check
```

Set `ENGINE` to `chromium`, `firefox` or `webkit` to test one engine.
The lab embeds the same [page monitor](src/monitor.js) as the library.
Rebuild with `node tools/build-demo.mjs` after changing the monitor or template.

[Type definitions](src/index.d.ts) · [Contributing](CONTRIBUTING.md) ·
[Changes](CHANGELOG.md) · [MIT](LICENSE) · [Astra Skills](https://github.com/AstraVanX/astra-skills)
