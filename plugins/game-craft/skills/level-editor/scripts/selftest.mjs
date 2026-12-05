#!/usr/bin/env node
// Builds every example editor (or the inputs you name) and, when Playwright is installed, opens
// each page headless and uses it the way the owner will: drag a piece, undo, add a piece from the
// palette, paint a tile (tiles shape), and Copy JSON. Prints PASS or FAIL per page.
//   node <skill-dir>/scripts/selftest.mjs [out-dir] [editor-input.json …]
import { readFileSync, readdirSync, writeFileSync, mkdirSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { dirname, join, resolve, basename } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { checkInput, buildPage } from '../editor/build.mjs'

const HERE = dirname(fileURLToPath(import.meta.url))
const [outArg, ...inputs] = process.argv.slice(2)
const out = resolve(outArg ?? join(tmpdir(), 'level-editor-selftest'))
const files = inputs.length ? inputs.map((f) => resolve(f)) : readdirSync(join(HERE, '..', 'examples')).filter((f) => f.endsWith('.json')).map((f) => join(HERE, '..', 'examples', f))
mkdirSync(out, { recursive: true })

let failed = 0
const pages = []
for (const f of files) {
  const input = JSON.parse(readFileSync(f, 'utf8'))
  const problems = checkInput(input)
  if (problems.length) { failed++; console.log(`FAIL ${basename(f)}: ${problems.join(' ')}`); continue }
  const html = join(out, basename(f, '.json') + '.html')
  writeFileSync(html, buildPage(input))
  pages.push({ name: basename(f, '.json'), html, shape: input.config.shape })
  console.log(`built ${html}`)
}

let chromium = null
try { ({ chromium } = createRequire(import.meta.url)('playwright')) } catch {}
if (!chromium) {
  console.log('Playwright is not installed, so the pages were built but not opened. Install it (the playwright package and its Chromium) and run this again for the full check.')
  process.exit(failed ? 1 : 0)
}

const browser = await chromium.launch()
for (const pg of pages) {
  const p = await browser.newPage({ viewport: { width: 1400, height: 900 } })
  const errs = []
  p.on('pageerror', (e) => errs.push(e.message))
  p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()) })
  await p.addInitScript(() => { Object.defineProperty(navigator, 'clipboard', { value: { writeText: async (t) => { window.__copied = t } } }) })
  await p.goto(pathToFileURL(pg.html).href)
  await p.waitForTimeout(300)
  const bad = []
  const changes = () => p.locator('#changes li').count()
  if (await changes()) bad.push('the changes list is not empty at load')

  // drag the first piece that can be moved
  const piece = p.locator('#map [data-id]:not(.ghost):not(.lock)').first()
  if (await piece.count()) {
    const b = await piece.boundingBox()
    await p.mouse.move(b.x + b.width / 2, b.y + b.height / 2)
    await p.mouse.down(); await p.mouse.move(b.x + b.width / 2 + 60, b.y + b.height / 2 + 30, { steps: 6 }); await p.mouse.up()
    if (!(await changes())) bad.push('dragging a piece made no change')
    await p.click('#undo')
    if (await changes()) bad.push('undo did not take the drag back')
  } else bad.push('no piece to drag')

  // add a piece from the palette (a click drops it in the middle of the view)
  const add = p.locator('#pal button[data-k]:not([data-k=""]):not([data-k="__note"])').last()
  await add.click()
  if (!(await changes())) bad.push('adding from the palette made no change')

  // paint a tile
  if (pg.shape === 'tiles') {
    await p.click('#tbrush')
    const m = await p.locator('#map').boundingBox()
    const before = await changes()
    await p.mouse.click(m.x + m.width * 0.5, m.y + m.height * 0.3)
    await p.click('#tsel')
    if ((await changes()) <= before && !(await p.locator('#changes').innerText()).includes('Painted')) bad.push('painting a tile made no change')
  }

  await p.click('#copy')
  const copied = await p.evaluate(() => window.__copied)
  try {
    const o = JSON.parse(copied)
    if (!o.level || !Array.isArray(o.changes) || !o.changes.length) bad.push('Copy JSON is missing the level or the changes')
  } catch { bad.push('Copy JSON gave no JSON') }

  await p.screenshot({ path: pg.html.replace(/\.html$/, '.png') })
  if (errs.length) bad.push('page errors: ' + errs.join(' | '))
  if (bad.length) failed++
  console.log(`${bad.length ? 'FAIL' : 'PASS'} ${pg.name}${bad.length ? ': ' + bad.join('; ') : ''}`)
  await p.close()
}
await browser.close()
process.exit(failed ? 1 : 0)
