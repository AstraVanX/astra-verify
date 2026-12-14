---
name: website-regression
description: Check a website before launch, verify the live build after deployment or reproduce a reported bug. Covers navigation, visual review, mobile, motion, forms and offline files. Supports English and Chinese queries and local Astra Verify inspection reports.
license: MIT
---

# Website regression checks

Use the user's actual route, starting state and device. A page that works on
a direct visit can fail after an earlier selection. When possible, compare
the shortest successful path and the failing path on the same build.

## Reviewing a release

Choose the phase that can be tested now. A pre-launch review ends with
a recommendation. Do not deploy or roll back to complete a checklist.

- **Before launch** run `python scripts/guide.py --plan launch --format markdown`.
  Verify the candidate build, then follow one visitor from the entry page
  to a real outcome in a test environment. Compare clicks with Enter and
  inspect where each submission went. Try interruption and recovery.
- **After launch** use `python scripts/guide.py --plan live --format markdown`
  for an already public target. Start signed out at the intended URL.
  Match a changed detail and delivered assets to the candidate. Check a
  deep link on refresh. Leave unobserved metrics explicitly unknown.
- Record blockers, evidence gaps and acceptable risks separately. Distinguish
  a draft, an attempted handoff and a confirmed receipt. Give recovery steps
  for the exact build. A checklist count alone cannot decide readiness.

## Find a manageable set

From this skill folder, run [the local guide](scripts/guide.py) with Python
3.10+. It reads [the bundled catalog](assets/catalog.json) and optionally
a local inspection report. It does not open a site, run a scanned project,
install anything or transmit data.

```sh
python scripts/guide.py --list
python scripts/guide.py "menu" "tap" --limit 6
python scripts/guide.py "手机" "图标" --lang zh
python scripts/guide.py --plan forms --format markdown
python scripts/guide.py --id AV-344 --id AV-043
python scripts/guide.py --report inspection.json --format markdown
```

Select the best matching route. For a site-wide review, combine appropriate
plans, then look across topics for site-specific exceptions. Use `--all`
only for a full inventory. With no interpreter, read the relevant entries
from the bundled catalog. The short IDs identify checks, never people or sites.

## Exercise the behavior

- Start with a fresh context when the report mentions first use. Repeat in
  a warm one. Reproduce previous clicks, scrolling, interruptions and return.
- Record what changes, what remains in view and which element really receives
  the next input. Read back downloads and data after navigation when relevant.
- Use only approved targets. Prefer fictional inputs, local fixtures and test
  endpoints. Do not send real forms, create orders, change settings, modify
  production or publish as part of a review.
- A signal narrows the search. Check the actual behavior before marking a
  defect. A plan is not evidence and an empty report is not a pass.
- Match evidence to the [review method](references/evidence.md). Keep
  screenshots and traces local unless reviewed for sensitive content.

## Report

Lead with what a visitor could not do, or what was actually verified.
Give a check ID, build, environment, steps, expected and observed outcomes
and the smallest useful evidence per issue. State what remains untested.
After a change, rerun the original route and a neighboring working route
on the exact new delivery. Preserve earlier results as history.
