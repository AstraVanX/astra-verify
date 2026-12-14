import { readFile, writeFile } from 'node:fs/promises'

const read = name => readFile(new URL(name, import.meta.url), 'utf8')
const catalog = JSON.parse(await read('../skills/website-regression/assets/catalog.json'))
const license = (await read('../LICENSE')).trim()
const style = (await read('./guide/guide.css')).trim()
const controls = (await read('./guide/guide.js')).trim()
const payload = JSON.stringify(catalog).replaceAll('<', '\\u003c')
const output = (await read('./guide/template.html'))
  .replace('<!-- LICENSE -->', () => '<!--\n' + license + '\n-->')
  .replace('/* STYLE */', () => style)
  .replace('/* CONTROLS */', () => controls.replace('/* CATALOG */', () => payload))
if (!output.includes('AV-414') || output.includes('/* CATALOG */')) throw new Error('Incomplete guide')
const file = '../docs/checks.html'
if (process.argv.includes('--check')) {
  if (output !== await read(file)) throw new Error('Rebuild with node tools/build-checks.mjs')
} else {
  await writeFile(new URL(file, import.meta.url), output)
}
