// <kit> screenshots [game-id] [--yes]   (the id only in a repo with several games in games/)
// Takes the screenshots for a web game's page, and its clip, by playing the game from its shot
// list, art/shots.json (shot-list.mjs has the format). Each entry is played in a fresh copy of the
// game in the headless browser, at 1280×800 with 1.5× pixels, so every screenshot is exactly
// 1920×1200: art/screenshots/<name>.png. The entry with "record" makes the clip, art/clip.webm, at
// 1280×800. Then it offers to list them in the manifest's "art": --yes writes them without asking,
// and where it can't ask (an agent, CI) it prints what to add.
//
// Every time in the list is wall-clock. A headless browser with no GPU runs a heavy game slower
// than real time, so give a wait longer than a player would need.
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { createInterface } from 'node:readline/promises'
import { CLIP, CMD, SHOT, VIEWPORT } from '../config.mjs'
import { startLocalRelay } from '../local-relay.mjs'
import { asInLauncher, buildFiles, launchBrowser, looksBlank } from '../pipeline.mjs'
import { display, findGame, listGames, outDir, readManifest, usesPhonePads, WORK_DIR } from '../repo.mjs'
import { serve } from '../server.mjs'
import { PAD_BUTTONS, parseShotList } from './shot-list.mjs'

const args = process.argv.slice(2)
const yes = args.includes('--yes')
const wanted = args.find((a) => !a.startsWith('--'))
const games = listGames()
const game = wanted ? findGame(wanted) : games.length === 1 ? games[0] : undefined
if (!game) {
  console.error(wanted ? `No game "${wanted}" here.` : `Usage: ${CMD} screenshots <game-id> [--yes]   (games: ${games.map((g) => g.id).join(', ') || 'none yet'})`)
  process.exit(1)
}

const EXAMPLE = `[
  { "name": "first-fight", "steps": [{ "press": "a" }, { "wait": 4000 }, { "hold": "rt", "ms": 600 }, { "snap": true }] },
  { "name": "clip", "record": 15000, "steps": [{ "press": "a" }, { "wait": 2000 }, { "roll": true }, { "stick": "left", "x": 1, "y": 0, "ms": 3000 }] }
]`
const listFile = join(game.dir, 'art', 'shots.json')
if (!existsSync(listFile)) {
  console.error(`There is no ${display(listFile)} yet. It lists the moments to show on the game's page, and how to get to each from the title, for example:

${EXAMPLE}

Each entry is one screenshot, saved as art/screenshots/<name>.png; the one with "record" is the clip (art/clip.webm, up to ${CLIP.maxSeconds} s).
Steps: "press" a button, "hold" a button for "ms", push a "stick" ("left" or "right", "x" and "y" from -1 to 1) for "ms",
a "key" (Playwright's key names), "wait" ms, "snap" (take the screenshot now), "roll" (start recording now).`)
  process.exit(1)
}
let list
try {
  list = JSON.parse(readFileSync(listFile, 'utf8'))
} catch (err) {
  console.error(`${display(listFile)} is not valid JSON: ${err.message}`)
  process.exit(1)
}
const { shots, clip, errors } = parseShotList(list, display(listFile))
if (errors.length) {
  for (const e of errors) console.error(`✗ ${e}`)
  process.exit(1)
}
if (!shots.length && !clip) {
  console.error(`${display(listFile)} is empty: add a shot, such as { "name": "first-fight", "steps": [{ "press": "a" }, { "wait": 3000 }] }`)
  process.exit(1)
}

// Build the game as the check does, into the kit's scratch folder, and serve it there.
const manifest = readManifest(game)
const out = outDir(game.id)
rmSync(out, { recursive: true, force: true })
mkdirSync(out, { recursive: true })
let webEntry
try {
  ;({ webEntry } = buildFiles(game, manifest, out))
} catch (err) {
  console.error(`✗ ${err.message}`)
  process.exit(1)
}
if (!webEntry) {
  console.error(`${game.id} has no web build to play, so ${CMD} screenshots can't take its pictures. Take them in the game itself at ${SHOT.width}×${SHOT.height} and list them in "art": { "screenshots": [...] }`)
  process.exit(1)
}
const relay = manifest.online || manifest.party || usesPhonePads(game.dir) ? await startLocalRelay() : null
const server = await serve({ '/': out }, relay ? { '/__net.json': JSON.stringify({ url: relay.url }) } : {}, { isolated: manifest.web?.isolated })
let browser
try {
  browser = await launchBrowser()
} catch (err) {
  console.error(`No headless browser (${String(err.message).split('\n')[0]}). Run \`${CMD} setup\` to install one, or set KIT_BROWSER to a Chrome or Chromium executable.`)
  await server.close()
  await relay?.close()
  process.exit(1)
}

const shotsDir = join(game.dir, 'art', 'screenshots')
const taken = []
const warnings = []
let recorded = null
/** A clip over CLIP.maxBytes is kept for a look, but not listed: the check would refuse it. */
let tooBig = false
try {
  for (const shot of shots) {
    const target = join(shotsDir, `${shot.name}.png`)
    console.log(`  ${shot.name}…`)
    const ok = await play(shot, { scale: SHOT.width / VIEWPORT.width }, async (page) => {
      const png = await page.screenshot({ type: 'png', timeout: 30_000 })
      mkdirSync(shotsDir, { recursive: true })
      writeFileSync(target, png)
      if (await looksBlank(page, png)) warnings.push(`${shot.name}: the screenshot is one flat colour. Wait longer before it (the game may still be loading), or check the steps reach the moment you want`)
    })
    if (ok) taken.push(`art/screenshots/${shot.name}.png`)
  }
  if (clip) {
    console.log(`  ${clip.name} (the clip, ${clip.record / 1000} s)…`)
    const scratch = join(WORK_DIR, 'clip', `${game.id}.webm`)
    rmSync(scratch, { force: true })
    let started = 0
    const ok = await play(
      clip,
      { scale: 1 },
      async (page) => {
        // The rest of the clip's time, after the steps that ran while it recorded.
        await page.waitForTimeout(Math.max(0, clip.record - (Date.now() - started)))
        await page.screencast.stop()
      },
      async (page) => {
        try {
          await page.screencast.start({ path: scratch, size: VIEWPORT })
          started = Date.now()
        } catch (err) {
          const why = /ffmpeg/i.test(err.message) ? `recording needs the video encoder that \`${CMD} setup\` installs with the headless browser (ffmpeg)` : String(err.message).split('\n')[0]
          throw new Error(`the clip wasn't recorded: ${why}`)
        }
      }
    )
    if (ok && existsSync(scratch)) {
      const target = join(game.dir, 'art', 'clip.webm')
      copyFileSync(scratch, target)
      recorded = 'art/clip.webm'
      const size = statSync(target).size
      if (size > CLIP.maxBytes) {
        const mb = (bytes) => (bytes / 1_000_000).toFixed(1)
        warnings.push(`the clip is ${mb(size)} MB, over the ${mb(CLIP.maxBytes)} MB the build takes, so it isn't listed: record a shorter one (lower "record"), or a moment with less moving at once`)
        tooBig = true
      }
    }
  }
} finally {
  await browser.close()
  await server.close()
  await relay?.close()
}

for (const w of warnings) console.log(`  ⚠ ${w}`)
if (taken.length || recorded) {
  console.log(`\nTook ${taken.length} screenshot(s)${recorded ? ' and the clip' : ''}. Open them and look:`)
  for (const file of [...taken, ...(recorded ? [recorded] : [])]) console.log(`  ${join(game.dir, file)}`)
}
if (taken.length < shots.length || (clip && !recorded)) {
  console.error(`\nFix what is wrong above and run ${CMD} screenshots again. ${display(game.manifestPath)} is unchanged.`)
  process.exit(1)
}

// List them in the manifest's "art", in the shot list's order (in place of any listed before).
const art = { ...(manifest.art ?? {}), ...(taken.length ? { screenshots: taken } : {}), ...(recorded && !tooBig ? { clip: recorded } : {}) }
const same = JSON.stringify(art.screenshots) === JSON.stringify(manifest.art?.screenshots) && art.clip === manifest.art?.clip
if (same) console.log(`\n${display(game.manifestPath)} already lists them.`)
else if (await allowed()) {
  writeFileSync(game.manifestPath, JSON.stringify({ ...manifest, art }, null, 2) + '\n')
  console.log(`\nListed them in ${display(game.manifestPath)} ("art": ${[taken.length && 'screenshots', recorded && !tooBig && 'clip'].filter(Boolean).join(' and ')}).`)
} else {
  console.log(`\nTo show them on the game's page, set this in ${display(game.manifestPath)} (or run again with --yes):\n  "art": ${JSON.stringify(art, null, 2).replaceAll('\n', '\n  ')}`)
}
process.exit(tooBig ? 1 : 0)

/** Whether to write the manifest: --yes, or the person says so in a terminal. Anywhere else, no. */
async function allowed() {
  if (yes) return true
  if (!(process.stdin.isTTY && process.stdout.isTTY)) return false
  const rl = createInterface({ input: process.stdin, output: process.stdout })
  const answer = await rl.question(`\nList them in ${display(game.manifestPath)}'s "art"? [Y/n] `)
  rl.close()
  return !/^n(o)?$/i.test(answer.trim())
}

/**
 * Play one entry in a fresh copy of the game: its own browser window (so nothing is saved from
 * the one before), the launcher's object and a controller the steps hold and push. `roll` runs at
 * the entry's "roll" step, or after its last step; `done` runs at its "snap", or after its last
 * step. Returns false (and says why) when the entry couldn't be played to the end.
 */
async function play(entry, { scale }, done, roll = null) {
  const context = await browser.newContext({ viewport: VIEWPORT, deviceScaleFactor: scale })
  const crashes = []
  try {
    await asInLauncher(context)
    // A standard controller the steps press: __kitPad.buttons by PAD_BUTTONS' order, __kitPad.axes (left x, y, right x, y).
    await context.addInitScript(() => {
      const pad = (window.__kitPad = { buttons: Array(17).fill(false), axes: [0, 0, 0, 0] })
      const button = (pressed) => ({ pressed, touched: pressed, value: pressed ? 1 : 0 })
      const read = () => ({ id: 'Headless check gamepad (STANDARD GAMEPAD)', index: 0, connected: true, mapping: 'standard', timestamp: performance.now(), axes: [...pad.axes], buttons: pad.buttons.map(button), vibrationActuator: null })
      Object.defineProperty(Navigator.prototype, 'getGamepads', { value: () => [read(), null, null, null] })
      window.addEventListener('load', () => setTimeout(() => window.dispatchEvent(Object.assign(new Event('gamepadconnected'), { gamepad: read() })), 100))
    })
    const page = await context.newPage()
    page.on('pageerror', (err) => crashes.push(err.message))
    await page.goto(`${server.url}/${webEntry}`, { waitUntil: 'load', timeout: 30_000 })
    // The game has drawn a couple of frames and settled on its title.
    await page.waitForFunction(() => window.__kitFrames >= 2, null, { timeout: 30_000 }).catch(() => {})
    await page.waitForTimeout(600)

    const frames = async (n) => {
      const target = (await page.evaluate(() => window.__kitFrames).catch(() => 0)) + n
      await page.waitForFunction((t) => window.__kitFrames >= t, target, { timeout: 5000 }).catch(() => {})
    }
    const setButton = (name, down) => page.evaluate(([i, d]) => (window.__kitPad.buttons[i] = d), [PAD_BUTTONS.indexOf(name), down])
    /** Keep something down for `ms` and at least two of the game's frames, so it is read. */
    const keep = async (ms) => Promise.all([page.waitForTimeout(ms), frames(2)])
    const steps = entry.steps ?? []
    for (const step of steps) {
      if (step.roll) await roll(page)
      else if (step.snap) break
      else if (step.press) {
        await setButton(step.press, true)
        await frames(3)
        await setButton(step.press, false)
        await frames(3)
      } else if (step.hold) {
        await setButton(step.hold, true)
        await keep(step.ms)
        await setButton(step.hold, false)
        await frames(2)
      } else if (step.stick) {
        const first = step.stick === 'left' ? 0 : 2
        await page.evaluate(([i, x, y]) => ((window.__kitPad.axes[i] = x), (window.__kitPad.axes[i + 1] = y)), [first, step.x ?? 0, step.y ?? 0])
        await keep(step.ms)
        await page.evaluate((i) => ((window.__kitPad.axes[i] = 0), (window.__kitPad.axes[i + 1] = 0)), first)
        await frames(2)
      } else if (step.key) {
        await page.keyboard.down(step.key)
        await keep(step.ms ?? 0)
        await page.keyboard.up(step.key)
        await frames(2)
      } else if (step.wait !== undefined) await page.waitForTimeout(step.wait)
    }
    // No "roll": the steps get to the moment, then it records.
    if (roll && !steps.some((s) => s.roll)) await roll(page)
    await done(page)
    if (crashes.length) warnings.push(`${entry.name}: the game crashed while it played: ${crashes[0]}`)
    return true
  } catch (err) {
    console.error(`  ✗ ${entry.name}: ${String(err.message).split('\n')[0]}${crashes.length ? ` (the game crashed: ${crashes[0]})` : ''}`)
    return false
  } finally {
    await context.close()
  }
}
