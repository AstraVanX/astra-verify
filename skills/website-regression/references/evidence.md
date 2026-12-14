# Choosing the right evidence

| Method | Useful evidence |
| --- | --- |
| Check source | Current brief, asset rights, approved claims, actual editable revision |
| Visual review | Whole view at actual scale, relevant crop, beginning and ending of a transition |
| Try the flow | Starting state, action order, visible result, focus, output and return path |
| Device check | Target device and app, physical input, real display, audible output when relevant |
| Verify delivery | Released bytes, location, content type, delivered file and independent readback |
| Measure | Timestamped samples, compared quantities, thresholds and a counterexample |

An automated observation covers only the portion it measured. An emulator
can reproduce a layout without confirming a phone keyboard or speaker.
A hidden or replaced node, a stale revision or an interrupted test calls
for an explicit **unverified** result. Keep design approval distinct from a
functional test.

## Interpreting the catalog

Each check contains parallel Chinese and English text, a stable ID, topic
and primary method. A `signal` names a narrow measurement available in
Astra Verify. A `recipe` links to one of six synthetic regression patterns.
Neither is a result for your site. The catalog version identifies a revision
of the guide, not the build you are testing.

## Local inspection reports

The full Astra Verify repository includes a Node.js CLI. If available, run
`node bin/verify.js inspect trusted.html --json` from its root. Redirect stdout
to a local UTF-8 file, then use the guide's `--report` option. Use only
trusted HTML. It executes browser scripts. The standalone skill needs no
Node installation to read the guide or an existing JSON report.

## Minimal result

```text
AV-344 · example build B · narrow viewport · touch simulation
Open the second item directly. Then choose the first and return to the second.
Expected the text to change without moving the reading row.
Observed a temporary jump on the second route. Final offset was zero.
Status: reproduced. Physical device still unverified.
```

Use fictional labels in public examples. Never include credentials, customer
data, private URLs, chat transcripts or local file paths.
