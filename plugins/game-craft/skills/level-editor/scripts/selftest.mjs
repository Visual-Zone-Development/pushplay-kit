#!/usr/bin/env node
// Builds every example editor (or the inputs you name) and, when Playwright is installed, opens
// each page headless and uses it the way the owner will: drag a piece, undo, add a piece from the
// palette, paint a tile (tiles shape), and Copy JSON. A blocks input also gets its walkthrough
// (<name>-walk.html), which is walked: forward from a spawn, sideways, and up a ramp if there is
// one. Prints PASS or FAIL per page.
//   node <skill-dir>/scripts/selftest.mjs [out-dir] [editor-input.json …]
// The walkthrough loads three.js r128 from cdnjs. Where that can't be reached, set THREE_MIN_JS to a
// local three.min.js (r128) and the test serves it in the CDN's place; without one it says the
// walkthrough was built but not walked.
import { readFileSync, readdirSync, writeFileSync, mkdirSync, existsSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { dirname, join, resolve, basename } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { checkInput, buildPage } from '../editor/build.mjs'
import { checkWalk, walkPage, walkData } from '../walk/build.mjs'

const HERE = dirname(fileURLToPath(import.meta.url))
const [outArg, ...inputs] = process.argv.slice(2)
const out = resolve(outArg ?? join(tmpdir(), 'level-editor-selftest'))
const files = inputs.length ? inputs.map((f) => resolve(f)) : readdirSync(join(HERE, '..', 'examples')).filter((f) => f.endsWith('.json')).map((f) => join(HERE, '..', 'examples', f))
mkdirSync(out, { recursive: true })

let failed = 0
const pages = [], walks = []
const todo = files.map((f) => ({ f, input: JSON.parse(readFileSync(f, 'utf8')) }))
// With no input named, the mirrored blocks examples are also built as half-turn levels
// (config.mirror "turn"): one side kept, the other made from it by a half turn about the centre.
if (!inputs.length) {
  const levelSymmetry = new Function(readFileSync(join(HERE, '..', 'editor', 'mirror.js'), 'utf8') + '\nreturn levelSymmetry')()
  for (const { f, input } of [...todo]) {
    const c = input.config
    if (c.shape !== 'blocks' || !['x', 'y'].includes(c.mirror)) continue
    const sym = levelSymmetry('turn', c.bounds, c.mirrorKinds), a = c.mirror, side = (it) => ('x0' in it ? (it[a + '0'] + it[a + '1']) / 2 : it[a]) - sym.mid[a]
    const keep = input.level.items.filter((it) => side(it) < -1e-6), mid = input.level.items.filter((it) => Math.abs(side(it)) <= 1e-6)
    const same = (p, q) => ['kind', 'x', 'y', 'x0', 'x1', 'y0', 'y1', 'rise'].every((k) => p[k] === q[k])
    const centre = mid.filter((it) => same(sym.twin(it), it) || mid.some((q) => q !== it && same(sym.twin(it), q)))
    todo.push({ f: f.replace(/\.json$/, '-turn.json'), input: { config: { ...c, title: c.title + ', turned', mirror: 'turn' }, level: { ...input.level, items: [...keep, ...keep.map((it) => ({ ...it, ...sym.twin(it) })), ...centre] } } })
  }
}
for (const { f, input } of todo) {
  const problems = checkInput(input)
  if (problems.length) { failed++; console.log(`FAIL ${basename(f)}: ${problems.join(' ')}`); continue }
  const html = join(out, basename(f, '.json') + '.html')
  writeFileSync(html, buildPage(input))
  pages.push({ name: basename(f, '.json'), html, shape: input.config.shape, mirror: input.config.mirror })
  console.log(`built ${html}`)
  if (input.config.shape !== 'blocks') continue
  const wrong = checkWalk(input)
  if (wrong.length) { failed++; console.log(`FAIL ${basename(f)} walkthrough: ${wrong.join(' ')}`); continue }
  const walk = join(out, basename(f, '.json') + '-walk.html')
  writeFileSync(walk, walkPage(input))
  walks.push({ name: basename(f, '.json') + ' walkthrough', html: walk, data: walkData(input) })
  console.log(`built ${walk}`)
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
  const lopsided = async () => (await p.locator('#checks').innerText()).includes('no copy on the other side')
  if (pg.mirror && await lopsided()) bad.push('pieces have no copy on the other side at load')

  // drag a piece that can be moved: the first, or on a half-turn level the first that is not at
  // the centre, where a piece is its own copy and stays put
  const movable = p.locator('#map [data-id]:not(.ghost):not(.lock)')
  let piece = movable.first()
  if (pg.mirror === 'turn') {
    const m = await p.locator('#map').boundingBox(), off = async (l) => { const b = await l.boundingBox(); return Math.hypot(b.x + b.width / 2 - m.x - m.width / 2, b.y + b.height / 2 - m.y - m.height / 2) }
    for (const l of await movable.all()) if (await off(l) > 40) { piece = l; break }
  }
  if (await piece.count()) {
    const b = await piece.boundingBox()
    await p.mouse.move(b.x + b.width / 2, b.y + b.height / 2)
    await p.mouse.down(); await p.mouse.move(b.x + b.width / 2 + 60, b.y + b.height / 2 + 30, { steps: 6 }); await p.mouse.up()
    if (!(await changes())) bad.push('dragging a piece made no change')
    if (pg.mirror && await lopsided()) bad.push('dragging a piece left it without its copy on the other side')
    if (await p.locator('#undo').isEnabled()) await p.click('#undo')
    if (await changes()) bad.push('undo did not take the drag back')
  } else bad.push('no piece to drag')

  // add a piece from the palette (a click drops it in the middle of the view)
  const add = p.locator('#pal button[data-k]:not([data-k=""]):not([data-k="__note"])').last()
  await add.click()
  if (!(await changes())) bad.push('adding from the palette made no change')
  if (pg.mirror && await lopsided()) bad.push('a piece added from the palette has no copy on the other side')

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

// ---- the walkthroughs: walk them with the keyboard ----
const three = [process.env.THREE_MIN_JS, (() => { try { return createRequire(join(process.cwd(), 'x.js')).resolve('three/build/three.min.js') } catch { return null } })()].find((f) => f && existsSync(f))
for (const pg of walks) {
  const p = await browser.newPage({ viewport: { width: 1280, height: 800 } })
  const errs = []
  p.on('pageerror', (e) => errs.push(e.message))
  if (three) await p.route('**/three.min.js', (r) => r.fulfill({ contentType: 'text/javascript', body: readFileSync(three, 'utf8') }))
  await p.goto(pathToFileURL(pg.html).href).catch(() => {})
  await p.waitForTimeout(500)
  if (!(await p.evaluate(() => !!window.THREE))) {
    console.log(`SKIP ${pg.name}: built, but three.js could not be loaded from the CDN here, so it was not walked. Set THREE_MIN_JS to a local three.min.js (r128) and run this again.`)
    await p.close(); continue
  }
  const bad = []
  const pos = () => p.evaluate(() => window.__walk.pos())
  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y)
  // hold a key for a set time of the walk's own clock, so a slow renderer can't change the answer
  const hold = (code, secs) => p.evaluate(([code, secs]) => { const w = window.__walk; w.keys.add(code); for (let i = 0; i < secs * 120; i++) w.step(1 / 120); w.keys.delete(code) }, [code, secs])
  const { body, spawns, ramps, flip } = pg.data
  if (!errs.length) {
    // the real keyboard, from the first spawn: the position must change
    await p.click('#start')
    const a = await pos()
    await p.keyboard.down('KeyW'); await p.waitForTimeout(700); await p.keyboard.up('KeyW')
    const b = await pos()
    if (!(dist(a, b) > body.radius)) bad.push(`holding W did not move the walker (${JSON.stringify(a)} to ${JSON.stringify(b)})`)
    // a second of walking covers the walk speed, in open space; and left is the editor's left
    const mid = { x: (pg.data.bounds.x0 + pg.data.bounds.x1) / 2, y: flip * (pg.data.bounds.z0 + pg.data.bounds.z1) / 2 }
    if (spawns.length) {
      await p.keyboard.press('Digit1')
      const s = await pos()
      if (!spawns[0].at.some((m) => dist(s, { x: m.x, y: flip * m.z }) < 1e-6)) bad.push('key 1 did not go to a spawn of the first kind')
      await hold('KeyW', 0.5)
      const f = await pos()
      if (!(dist(s, f) > 0.1 * body.walkSpeed)) bad.push('walking forward from the spawn went nowhere')
      if (!(dist(f, mid) < dist(s, mid)) && spawns[0].yaw === null) bad.push('a spawn that faces the centre walked away from it')
    }
    await p.evaluate(([x, y]) => window.__walk.place(x, y, 0), [mid.x, mid.y])
    await p.keyboard.press('KeyF') // fly on, so nothing is in the way
    const o = await pos(); await hold('KeyA', 0.2); const l = await pos()
    // facing +x, the left hand is at +y where +y is drawn up the page (flipV) and at -y where it is drawn down
    if (!((l.y - o.y) * -flip > 0)) bad.push(`facing +x, a step left went to ${l.y > o.y ? '+y' : '-y'}: the level is mirrored`)
    await p.keyboard.press('KeyF') // fly off
    // up the first ramp, from just before its low edge to near its top
    const r = ramps[0]
    if (r) {
      const along = r.rise[1] === 'x' ? r.x1 - r.x0 : r.z1 - r.z0, up = r.rise[0] === '+' ? 1 : -1
      const cx = (r.x0 + r.x1) / 2, cz = (r.z0 + r.z1) / 2, back = along / 2 - along * 0.05
      const [x, z, facing] = r.rise[1] === 'x' ? [cx - up * back, cz, up > 0 ? 0 : 180] : [cx, cz - up * back, (up > 0) === (flip > 0) ? 90 : 270]
      await p.evaluate(([x, y, facing, h]) => window.__walk.place(x, y, facing, h), [x, flip * z, facing, r.y0 + (r.y1 - r.y0) * 0.05])
      const low = await pos()
      await hold('KeyW', (along * 0.8) / body.walkSpeed)
      const high = await pos()
      if (!(high.h - low.h > (r.y1 - r.y0) * 0.5)) bad.push(`walking up a ramp that rises ${r.y1 - r.y0} went from height ${low.h.toFixed(2)} to ${high.h.toFixed(2)}`)
    }
    await p.keyboard.press('Digit1')
    await p.waitForTimeout(200)
    await p.screenshot({ path: pg.html.replace(/\.html$/, '.png') })
  }
  if (errs.length) bad.push('page errors: ' + errs.join(' | '))
  if (bad.length) failed++
  console.log(`${bad.length ? 'FAIL' : 'PASS'} ${pg.name}${bad.length ? ': ' + bad.join('; ') : ''}`)
  await p.close()
}
await browser.close()
process.exit(failed ? 1 : 0)
