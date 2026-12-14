import { readFile, writeFile } from 'node:fs/promises'
const read = path => readFile(new URL(path, import.meta.url), 'utf8')
const monitor = (await read('../src/monitor.js')).replace('export function startMonitor', 'function startMonitor')
const template = await read('./lab/template.html')
const css = await read('./lab/layout.css')
const behavior = await read('./lab/controls.js')
const license = await read('../LICENSE')
const output = template.replace('/* STYLE */', () => css.trimEnd())
  .replace('/* BEHAVIOR */', () => [monitor, behavior].map(x => x.trimEnd()).join('\n'))
  .replace('<!-- LICENSE -->', () => '<!--\n' + license.trimEnd() + '\n-->')
if (!output.includes('function startMonitor(')) throw new Error('Missing monitor in the lab')
if (process.argv.includes('--check')) {
  if (output !== await read('../docs/index.html')) throw new Error('Rebuild with node tools/build-demo.mjs')
} else {
  await writeFile(new URL('../docs/index.html', import.meta.url), output)
}
