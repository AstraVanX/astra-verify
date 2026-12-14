---
name: website-regression
description: Find and run relevant website regression checks for a specific symptom, page, redesign, delivery or release. Covers navigation, visual review, mobile, motion, forms and offline files. Supports English and Chinese queries and local Astra Verify inspection reports.
license: MIT
---

# Website regression checks

Use the user's actual route, starting state and device. A page that works on
a direct visit can fail after an earlier selection. When possible, compare
the shortest successful path and the failing path on the same build.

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
