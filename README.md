# Astra Verify · Catch website bugs before launch

**Find the broken menu, misdirected form or stale download before your visitors do.**

[Run 24 pre-launch checks](https://astravanx.github.io/astra-verify/checks.html#launch) · [Check the live site in 10 steps](https://astravanx.github.io/astra-verify/checks.html#live)

[Browse 420 checks](https://astravanx.github.io/astra-verify/checks.html) · [中文](README.zh-CN.md) · [Download the guide](https://github.com/AstraVanX/astra-verify/releases/latest/download/checks.html) · [Install the skill](https://github.com/AstraVanX/astra-verify/releases/download/v0.2.0/website-regression-0.2.0.zip)

Would you trust a page that said “Saved”? In [the form example](https://astravanx.github.io/astra-verify/checks.html#AV-415),
pressing Enter can send a draft to the wrong endpoint. The confirmation looks
identical. Our [Playwright recipe](test/recipes.test.js) checks the request
behind the message with fictional data and intercepted destinations.

Start on a test copy. Export your observations, release blockers, missing
evidence and recovery steps. After deployment, open the public URL as a
signed-out visitor and check the actual build, deep links and indexing rules.

| What you have | Where to start |
| --- | --- |
| A visitor's description | Search the [English and Chinese guide](https://astravanx.github.io/astra-verify/checks.html) by symptom. No setup. |
| A new build | Choose a plan for pre-launch, live verification, redesign, storefront, forms, galleries, motion, mobile or offline handoff. |
| A trusted HTML file | Inspect two viewport sizes locally and open the resulting JSON in the guide. |
| A Playwright test | Assert the outcome and the movement during an action, or inspect a state you reached yourself. |
| A coding assistant | Give it the standalone [website-regression skill](skills/website-regression/SKILL.md) and the visitor's route. |

[Try a sample report](https://astravanx.github.io/astra-verify/checks.html#sample)
from a fictional checkout. Mark one of the three results, export a list
and exit the sample. Its practice marks stay separate from your own review.

[![The bilingual guide showing the starting state, action and measurement for a jump after an earlier selection.](media/checks.png)](https://astravanx.github.io/astra-verify/checks.html)

### Example · The menu blinks shut

Open [AV-373](https://astravanx.github.io/astra-verify/checks.html#AV-373).
Tap the icon itself, then the padding around it. Some menus replace the SVG
inside a click handler. A document listener checking the old target against
the new DOM can interpret that same click as an outside click.
[Compare both versions](test/recipes.test.js), then exercise dismissal,
reopening and navigation on the target device.

The catalog has **420 review prompts across 11 topics**. **32 browser signals**
point to related checks. The other checks include real interactions, device
tests, review of the source and design, and verification of the delivered
version. There is no overall score. A quiet measurement does not certify a site.

## Catch a 210 px jump that ends at 0 px

A switch can show the right text and finish at exactly the right position.
Your reader still lost their place. Measure the line they were reading
throughout the click, alongside the page and its scroll container.

[Try the motion lab](https://astravanx.github.io/astra-verify/) · [Offline HTML](https://github.com/AstraVanX/astra-verify/releases/latest/download/demo.html) · [Report a case](https://github.com/AstraVanX/astra-verify/issues/new/choose)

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

## Inspect a page and build a review list

Try the [fixture with three intentional issues](examples/checkout.html)
after the setup above. Run the following command on its own. It should exit
with **1** because the fixture needs review.

```sh
node bin/verify.js inspect examples/checkout.html --json > inspection.json
```

In the [guide](https://astravanx.github.io/astra-verify/checks.html), select
**Load file** or **Paste JSON**. The results should narrow to AV-012, AV-079 and
AV-372. The telephone or email destination, fragment target and option width
are reported at both viewport sizes. Only three rows need review. Open a row
to see the affected widths and DOM positions. Mark the outcome yourself and
export a Markdown checklist. The export covers all pages of the active filter.
Marks are temporary. Export before reloading. The guide processes the report
in the tab and accepts up to 8 MiB of JSON.

**Use trusted HTML only.** `inspect` and `offline` run page scripts in a new
Playwright context. They are not isolation tools for untrusted files. The
default inspection sizes are 1280 × 800 and 390 × 844 CSS pixels. Add
`--reduce` for a reduced-motion pass and `--browser webkit` or
`--browser firefox` to change engines. A nonempty report, a truncated scan
or an offline issue returns 1. A usage or environment failure returns 2.
Zero means no signals were found in these sampled states.

```js
import { inspectPage, inspectHTML } from '@astravanx/astra-verify'

// Use a page you already control. The inspector does not navigate or click.
await page.getByRole('button', { name: 'Menu' }).click()
const current = await inspectPage(page)
console.log(current.findings)

// Or check an in-memory copy of your own trusted document.
const report = await inspectHTML(browser, html, {
  viewports: [{ width: 360, height: 760 }],
  reducedMotion: 'reduce',
  settleMs: 500,
})
```

The initial scan covers the main document, without entering shadow roots
or other frames. Each finding has a check ID, a signal, a severity, numeric
or Boolean observations and a one-based DOM ordinal. Element 0 means the
document. Ordinals can change after a render. Inspect the same state.
For usability signals such as center-point obstruction, text fit or possible
icon substitution, verify the actual interaction. Intentional overflow,
placeholders and repeated imagery can be legitimate. The [catalog](skills/website-regression/assets/catalog.json)
describes each signal. Normal reports omit page text, URLs and selectors.
Review any manually added notes and local error logs before sharing.

## Use the guide as a skill or a CLI

Extract [website-regression-0.2.0.zip](https://github.com/AstraVanX/astra-verify/releases/download/v0.2.0/website-regression-0.2.0.zip)
into a trusted project's `.agents/skills/` folder. The entry should be
`.agents/skills/website-regression/SKILL.md`. Review the files first and
preserve existing skills. Ask `$website-regression` to check a specific flow.
The guide runs independently with Python 3.10+ and its standard library.

```sh
python skills/website-regression/scripts/guide.py --plan launch --format markdown
python skills/website-regression/scripts/guide.py --plan live --format markdown
python skills/website-regression/scripts/guide.py "menu closes on tap" --limit 5
python skills/website-regression/scripts/guide.py --plan gallery --format markdown
python skills/website-regression/scripts/guide.py --report inspection.json
python skills/website-regression/scripts/guide.py --list
```

Use `--all` for all matches, `--lang zh` for Chinese, `--id AV-344` for a
stable check or `--signals` to filter to checks with a browser signal.
The search ranks phrases and related terms, including overlapping Chinese
character pairs. Try a shorter symptom if a sentence misses your case.
The guide only prepares a plan. A human or a test runner must execute it.

## Add one assertion to an existing Playwright test

Install from the [GitHub release](https://github.com/AstraVanX/astra-verify/releases/tag/v0.2.0).
This package is ESM. Use your project's Playwright installation and page.

```sh
npm install --save-dev https://github.com/AstraVanX/astra-verify/releases/download/v0.2.0/astravanx-astra-verify-0.2.0.tgz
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

## Seven broken/fixed recipes

[Run or adapt the controls](test/recipes.test.js) for prior selection order,
rapid dialog reopening, clicks on replaced SVG children, late responses and
downloads, visible image retry, cold versus warm initialization and form submission with Enter. The copy
case checks the payload passed to a simulated copy handler. The download
uses the browser's actual file stream. No system clipboard access is needed.

```sh
npx playwright install chromium firefox webkit
npm test
node tools/build-demo.mjs --check
node tools/build-checks.mjs --check
python -m unittest discover -s test -p "test_*.py"
python tools/package_skill.py
```

Set `ENGINE` to `chromium`, `firefox` or `webkit` to test one engine.
The lab embeds the same [page monitor](src/monitor.js) as the library.
Rebuild with `node tools/build-demo.mjs` after changing the monitor or template.
Use `node tools/build-checks.mjs` after changing the guide or catalog.

[Type definitions](src/index.d.ts) · [Contributing](CONTRIBUTING.md) ·
[Changes](CHANGELOG.md) · [MIT](LICENSE) · [Astra Skills](https://github.com/AstraVanX/astra-skills)
