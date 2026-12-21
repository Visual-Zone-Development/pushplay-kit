// The TV pass (tv-pass.mjs): the five conditions a game meets to earn the TV label, each passing
// and failing, on small fixture games played in headless Chromium. The frame-rate tests don't
// depend on how fast this machine is: a fixture does work worth a fixed number of milliseconds of
// the machine it runs on (WORK in the test helper: measured as its page loads, and a busy machine
// can only make it heavier), and the pass slows the CPU a fixed number of times. The rule itself
// is tested on made-up frame times.
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { brand, RUNTIME_HEADER, TV_CPU_THROTTLE, TV_MIN_TEXT_PX, TV_PLAY_MS, TV_RUNTIME_KIT, TV_SETTLE_MS, TV_SLOW_FPS } from './config.mjs'
import { launchBrowser } from './pipeline.mjs'
import { usesMotion, validateIndex } from './repo.mjs'
import { serve } from './server.mjs'
import { frameStats, hintRuntime, slowSession, smallTextReason, tvCheck, tvLines, tvPassOf, tvSkipped } from './tv-pass.mjs'
import { fixtureGame } from './tv-pass.test-helper.mjs'

const scratch = mkdtempSync(join(tmpdir(), 'kit-tv-'))
afterAll(() => rmSync(scratch, { recursive: true, force: true }))
const folder = (name, files = {}) => {
  const dir = join(scratch, name)
  mkdirSync(dir, { recursive: true })
  for (const [file, text] of Object.entries(files)) writeFileSync(join(dir, file), text)
  return dir
}
/** Frame times `gap` ms apart for `seconds`, starting at 0. */
const steady = (gap, seconds) => Array.from({ length: Math.floor((seconds * 1000) / gap) + 1 }, (_, i) => i * gap)

describe('the slow-session rule, as the TV pass applies it', () => {
  it('a game at 60 or at 30 frames a second is not slow: the line is the app\'s 24', () => {
    expect(TV_SLOW_FPS).toBe(24)
    expect(slowSession(frameStats(steady(1000 / 60, 18), 0, 18_000))).toBe(false)
    expect(slowSession(frameStats(steady(1000 / 30, 18), 0, 18_000))).toBe(false)
    expect(slowSession(frameStats(steady(1000 / 25, 18), 0, 18_000))).toBe(false)
  })

  it('a game that averages under 24 frames a second over the play is slow', () => {
    expect(slowSession(frameStats(steady(1000 / 20, 18), 0, 18_000))).toBe(true)
    expect(slowSession(frameStats(steady(250, 18), 0, 18_000))).toBe(true)
  })

  it('one long hitch in otherwise smooth play does not make it slow, but shows in the 95th percentile only when hitches are common', () => {
    // 60 a second with a single 400 ms stall: still about 59 on average.
    const hitch = [...steady(1000 / 60, 9), ...steady(1000 / 60, 8.6).map((t) => t + 9400)]
    const stats = frameStats(hitch, 0, 18_000)
    expect(slowSession(stats)).toBe(false)
    expect(stats.medianMs).toBeCloseTo(16.7, 0)
    expect(stats.p95Ms).toBeCloseTo(16.7, 0)
    // Every tenth frame takes 100 ms: the median stays 16.7, the 95th percentile says 100.
    let t = 0
    const stutter = Array.from({ length: 600 }, (_, i) => (t += i % 10 === 9 ? 100 : 1000 / 60))
    const rough = frameStats(stutter, 0, t)
    expect(rough.medianMs).toBeCloseTo(16.7, 0)
    expect(rough.p95Ms).toBeCloseTo(100, 0)
  })

  it('a game that stops drawing is slow: frames are counted over the whole play, not up to the last one', () => {
    // Smooth for 4 s, then nothing for 14.
    const stats = frameStats(steady(1000 / 60, 4), 0, 18_000)
    expect(stats.fps).toBeLessThan(TV_SLOW_FPS)
    expect(slowSession(stats)).toBe(true)
    const none = frameStats([], 0, 18_000)
    expect(none).toMatchObject({ frames: 0, fps: 0, medianMs: 18_000, p95Ms: 18_000 })
    expect(slowSession(none)).toBe(true)
  })

  it('only the play after the settle time counts', () => {
    // Two slow seconds while the game settles, then 60 a second.
    const stamps = [...steady(200, 2), ...steady(1000 / 60, 18).map((t) => t + 2000)]
    expect(slowSession(frameStats(stamps, TV_SETTLE_MS, TV_PLAY_MS))).toBe(false)
    expect(frameStats(stamps, TV_SETTLE_MS, TV_PLAY_MS).seconds).toBe((TV_PLAY_MS - TV_SETTLE_MS) / 1000)
  })
})

describe('what the release index says about the TV pass', () => {
  const entry = { id: 'orbit', name: 'Orbit', assets: null, error: null }
  const index = (game) => ({ version: 1, games: { orbit: game }, repo: 'vzd/orbit', layout: 'single', kit: 26, updatedAt: '2026-11-01T00:00:00.000Z' })

  it('an index from an older kit, with no passes, is still valid and reads as skipped', () => {
    expect(validateIndex(index(entry))).toEqual([])
    expect(tvPassOf(entry)).toBe('skipped')
    expect(tvPassOf({ ...entry, passes: {} })).toBe('skipped')
    expect(tvPassOf(undefined)).toBe('skipped')
  })

  it('carries passes.tv, phonePads and motion under exactly those names', () => {
    for (const tv of ['pass', 'fail', 'skipped']) {
      const game = { ...entry, passes: { tv }, phonePads: true, motion: false }
      expect(validateIndex(index(game)), tv).toEqual([])
      expect(tvPassOf(game)).toBe(tv)
    }
    expect(validateIndex(index({ ...entry, passes: { tv: 'maybe' } }))).not.toEqual([])
    expect(validateIndex(index({ ...entry, phonePads: 'yes' }))).not.toEqual([])
    expect(validateIndex(index({ ...entry, motion: 1 }))).not.toEqual([])
  })

  it('says a game uses motion.js only when it is the kit\'s runtime file', () => {
    expect(usesMotion(folder('no-motion'))).toBe(false)
    expect(usesMotion(folder('own-motion', { 'motion.js': 'export const ease = (t) => t * t' }))).toBe(false)
    expect(usesMotion(folder('kit-motion', { 'motion.js': `${RUNTIME_HEADER}23 — shared runtime file\nexport const createMotion = () => {}` }))).toBe(true)
  })
})

describe('what the check prints about the TV pass', () => {
  const frames = { medianMs: 16.7, p95Ms: 33.4, fps: 58.2, seconds: 18, throttle: TV_CPU_THROTTLE, on: 'playing', judged: true }

  it('says the label is earned, with the median and 95th-percentile frame time', () => {
    expect(tvLines({ result: 'pass', reasons: [], frames })).toEqual([`TV label: earned. Frame time with the CPU slowed ${TV_CPU_THROTTLE}×: median 16.7 ms, 95th percentile 33.4 ms (58 drawn frames a second over 18 s of play).`])
  })

  it('says why it is not earned, that the game still passes, and the frame times all the same', () => {
    const lines = tvLines({ result: 'fail', reasons: ['Back did nothing', 'text too small'], frames: { ...frames, on: 'lobby' } })
    expect(lines[0]).toMatch(/^TV label: not earned\. The game still passes/)
    expect(lines.slice(1, 3)).toEqual(['  - Back did nothing', '  - text too small'])
    expect(lines[3]).toMatch(/median 16\.7 ms, 95th percentile 33\.4 ms .*on the lobby screen/)
    // ✗ is for what fails a build, ⚠ for notes to act on: the TV pass uses neither.
    expect(lines.join('\n')).not.toMatch(/[✗⚠]/)
  })

  it('says a 3D game\'s frame rate was measured but not judged, why, and that real TVs decide', () => {
    const slow3d = { medianMs: 100, p95Ms: 140, fps: 9.6, seconds: 18, throttle: TV_CPU_THROTTLE, on: 'playing', judged: false }
    const [line] = tvLines({ result: 'pass', reasons: [], frames: slow3d })
    expect(line).toMatch(/^TV label: earned\. Frame time with the CPU slowed 4×: median 100 ms, 95th percentile 140 ms \(10 drawn frames a second over 18 s of play\)\./)
    expect(line).toMatch(/Measured, not judged: .*3D.*the build server's software renderer, not a TV's graphics chip\. Real TVs decide: the app notes a game that ran slowly/)
    // A 2D game's line says nothing of the kind.
    expect(tvLines({ result: 'pass', reasons: [], frames }).join('\n')).not.toMatch(/not judged/)
    // It is said with the reasons too, when the game fails on something else.
    expect(tvLines({ result: 'fail', reasons: ['Back did nothing'], frames: slow3d }).at(-1)).toMatch(/median 100 ms.*Measured, not judged/)
  })

  it('says when it was not run, and why', () => {
    expect(tvLines(tvSkipped('KIT_SKIP_TV is set'))).toEqual(['TV label: not checked (KIT_SKIP_TV is set).'])
  })
})

describe('runtime files that follow the device hint', () => {
  const header = (v) => `${RUNTIME_HEADER}${v} — replaced by update-runtime\nexport const x = 1`

  it(`passes files from kit v${TV_RUNTIME_KIT} or later, and names the ones from before it`, () => {
    expect(hintRuntime(folder('current', { 'fit.js': header(26), 'save.js': header(27), 'settings.js': header(26), 'input.js': header(23) }))).toEqual({ kit: true, old: [] })
    expect(hintRuntime(folder('behind', { 'fit.js': header(20), 'save.js': header(26), 'settings.js': header(13) }))).toEqual({
      kit: true,
      old: [
        { file: 'fit.js', version: 20 },
        { file: 'settings.js', version: 13 }
      ]
    })
  })

  it('finds them in src/ too, and leaves a game that is not on the runtime files alone', () => {
    const dir = folder('bundled')
    folder('bundled/src', { 'fit.js': header(25) })
    expect(hintRuntime(dir)).toEqual({ kit: true, old: [{ file: 'src/fit.js', version: 25 }] })
    expect(hintRuntime(folder('own-engine', { 'fit.js': 'export const fit = () => {}' }))).toEqual({ kit: false, old: [] })
  })
})

describe('the TV pass, played', () => {
  let browser
  const servers = []
  beforeAll(async () => {
    browser = await launchBrowser()
  }, 60_000)
  afterAll(async () => {
    await browser?.close()
    await Promise.all(servers.map((s) => s.close()))
  })

  // For the tests about the frame rate: a longer play, with the CPU slowed as in a real build.
  const MEASURED = { playMs: 6000, throttle: TV_CPU_THROTTLE }
  /**
   * Play a fixture through the pass. The play is short and the CPU isn't slowed unless the test is
   * about the frame rate: slowed, a busy machine fails a light game, and the test with it.
   */
  const run = async (name, game = {}, { manifest = { inputs: ['gamepad', 'keyboard'] }, files = {}, ...options } = {}) => {
    const dir = folder(name, { 'index.html': fixtureGame(game), ...files })
    const server = await serve({ '/': dir })
    servers.push(server)
    return tvCheck(browser, { url: `${server.url}/index.html`, manifest, dir, playMs: 2000, throttle: 1, ...options })
  }
  const why = (tv) => tv.reasons.join('\n')

  it('a light 2D game that does all five earns the label, and its frame times are reported', async () => {
    const tv = await run('light', {}, MEASURED)
    expect(tv.reasons).toEqual([])
    expect(tv.result).toBe('pass')
    expect(tv.frames).toMatchObject({ throttle: TV_CPU_THROTTLE, on: 'playing', judged: true })
    expect(tv.frames.medianMs).toBeLessThan(1000 / TV_SLOW_FPS)
    expect(tv.frames.p95Ms).toBeGreaterThanOrEqual(tv.frames.medianMs)
  }, 60_000)

  it('1: fails a game that plays with neither a controller nor phones, without playing it', async () => {
    const started = Date.now()
    const tv = await run('keyboard-only', {}, { manifest: { inputs: ['keyboard', 'mouse'] } })
    expect(tv.result).toBe('fail')
    expect(why(tv)).toMatch(/doesn't play with what a TV has: "inputs" has no "gamepad"/)
    expect(tv.frames).toBeNull()
    expect(Date.now() - started).toBeLessThan(2000)
  }, 30_000)

  it('1: passes a game played with phones only (a party game, or one with phone-pads.js)', async () => {
    const phones = await run('phones-only', {}, { manifest: { inputs: ['touch'] }, phonePads: true })
    expect(why(phones)).toBe('')
    expect(phones.result).toBe('pass')
    // A party game is left in its lobby, which asks for the phones: the remote got it there.
    const party = await run('party-lobby', { enter: 'lobby' }, { manifest: { inputs: ['touch'], party: true } })
    expect(why(party)).toBe('')
    expect(party.frames.on).toBe('lobby')
  }, 60_000)

  it('1: fails when the remote\'s OK does nothing on the title', async () => {
    const tv = await run('remote-ignored', { enter: 'nothing' })
    expect(tv.result).toBe('fail')
    expect(why(tv)).toMatch(/the remote's OK did nothing on the first screen: state\.screen is still "title"/)
  }, 60_000)

  it('1: passes a game with no title screen, which is in play before the remote is touched', async () => {
    const tv = await run('no-title', { first: 'playing' })
    expect(why(tv)).toBe('')
    expect(tv.frames.on).toBe('playing')
  }, 60_000)

  it('1: passes when the remote reaches the screen that asks for a controller, and A starts play from there', async () => {
    const tv = await run('asks-for-controller', { enter: 'controller' })
    expect(why(tv)).toBe('')
    expect(tv.frames.on).toBe('playing')
  }, 60_000)

  it('1: fails when that screen is a dead end for a controller too', async () => {
    const tv = await run('dead-end', { enter: 'dead-end' })
    expect(why(tv)).toMatch(/after the remote's OK the game showed "dead-end", and A on a controller didn't start play from there/)
  }, 60_000)

  it('1 and 2: fails a game that does not say which screen it is on, because neither can be seen', async () => {
    const tv = await run('silent', { silent: true })
    expect(tv.result).toBe('fail')
    expect(why(tv)).toMatch(/can't see which screen the game is on/)
    expect(why(tv)).toMatch(/window\.__game = \{ state \}/)
  }, 60_000)

  it('2: passes when Back opens the pause menu, and fails when the game plays on behind the app\'s menu', async () => {
    expect(why(await run('back-pauses', { pauses: true }))).not.toMatch(/Back/)
    const tv = await run('back-ignored', { pauses: false })
    expect(tv.result).toBe('fail')
    expect(why(tv)).toMatch(new RegExp(`Back on the remote didn't open the game's menu: state\\.screen is "playing", not "paused".*window\\.${brand.slug}\\.onPause.*${brand.slug}:pause`))
  }, 60_000)

  it('2: a party game is judged on what the party check saw, since only phones get it into play', async () => {
    const lobby = { manifest: { inputs: ['touch'], party: true } }
    expect(why(await run('party-pauses', { enter: 'lobby' }, { ...lobby, partyBack: true }))).toBe('')
    expect(why(await run('party-plays-on', { enter: 'lobby' }, { ...lobby, partyBack: false }))).toMatch(/Back on the remote didn't open the game's menu during a party/)
    // The party check couldn't tell (the game wasn't in play): not held against it.
    expect(why(await run('party-unknown', { enter: 'lobby' }, { ...lobby, partyBack: null }))).toBe('')
  }, 90_000)

  it('3: fails a game that shows bars on a TV', async () => {
    const tv = await run('boxed', { canvas: 'boxed' })
    expect(tv.result).toBe('fail')
    expect(why(tv)).toMatch(/on a TV's 960×540 screen the game has bars: it draws 600×450 of it/)
  }, 60_000)

  it(`3: fails text under ${TV_MIN_TEXT_PX}px of an 800-tall space, and passes text at it`, async () => {
    const tiny = await run('tiny-text', { text: 11 })
    expect(tiny.result).toBe('fail')
    expect(why(tiny)).toMatch(/text is drawn too small to read from a sofa: 11px \(font "500 11px sans-serif", e\.g\. "small print"\)/)
    expect(why(await run('small-text', { text: TV_MIN_TEXT_PX }))).toBe('')
  }, 60_000)

  it('3: fails a game whose only small text is on its Settings screen, naming the screen, and still gets it into play', async () => {
    const tv = await run('small-settings', { menu: ['settings'], settingsText: 12 })
    expect(tv.result).toBe('fail')
    expect(tv.reasons).toHaveLength(1)
    expect(why(tv)).toMatch(/text is drawn too small to read from a sofa: 12px \(font "500 12px sans-serif", e\.g\. "small print"\) on the "settings" screen\./)
    // The tour left the title as it found it: OK still started play, and the frames are of play.
    expect(tv.frames.on).toBe('playing')
    // The same game with Settings at the floor earns the label.
    const fine = await run('fine-settings', { menu: ['settings'], settingsText: TV_MIN_TEXT_PX })
    expect(fine.reasons).toEqual([])
  }, 60_000)

  it('3: opens every item of the title menu, each named with its own small text, but never Quit to library or a value item', async () => {
    const tv = await run('small-everywhere', { menu: ['sound', 'settings', 'credits'], settingsText: 12, creditsText: 10 })
    // Choosing Quit to library crashes this fixture, which would be a reason of its own.
    expect(tv.reasons).toHaveLength(1)
    expect(why(tv)).toMatch(/12px \(font "500 12px sans-serif", e\.g\. "small print"\) on the "settings" screen; 10px \(font "500 10px sans-serif", e\.g\. "small print"\) on the "credits" screen\./)
    expect(tv.frames.on).toBe('playing')
  }, 60_000)

  it('3: measures Settings from the pause menu when the title menu has none', async () => {
    const tv = await run('settings-in-pause', { menu: [], settingsText: 12 })
    expect(tv.reasons).toHaveLength(1)
    expect(why(tv)).toMatch(/12px \(font "500 12px sans-serif", e\.g\. "small print"\) on the "settings" screen\./)
  }, 60_000)

  it('3: a title item that starts play too is looked at, and the game is opened again so the first item still starts it', async () => {
    const tv = await run('two-ways-in', { menu: ['versus', 'settings'], settingsText: 12 })
    expect(tv.reasons).toHaveLength(1)
    expect(why(tv)).toMatch(/on the "settings" screen\./)
    expect(tv.frames.on).toBe('playing')
  }, 60_000)

  it('3: text that is small on every screen is listed once, with the screens it was seen on', async () => {
    const tv = await run('small-all-over', { menu: ['settings'], text: 11 })
    expect(why(tv)).toMatch(/11px \(font "500 11px sans-serif", e\.g\. "small print"\) on the "title", "settings", "playing" and "paused" screens\./)
    expect(smallTextReason([{ font: '11px serif', game: 11, samples: ['a'], screens: [] }])).toMatch(/11px \(font "11px serif", e\.g\. "a"\)\. Keep every fillText/)
  }, 60_000)

  it('3: visiting the title menu adds no more than a few seconds to the pass', async () => {
    const timed = async (name, game) => {
      const started = Date.now()
      const tv = await run(name, game)
      expect(tv.reasons).toEqual([])
      return Date.now() - started
    }
    const plain = await timed('untoured', {})
    const toured = await timed('toured', { menu: ['settings', 'credits'] })
    expect(toured - plain).toBeLessThan(3000)
  }, 60_000)

  it(`4: fails a game whose runtime files are from before kit v${TV_RUNTIME_KIT}, saying to run update-runtime`, async () => {
    const old = { 'fit.js': `${RUNTIME_HEADER}20 — replaced by update-runtime\n`, 'save.js': `${RUNTIME_HEADER}26 — replaced by update-runtime\n` }
    const tv = await run('old-runtime', {}, { files: old })
    expect(tv.result).toBe('fail')
    expect(why(tv)).toMatch(/its runtime files are from before kit v26: fit\.js \(kit v20\)\./)
    expect(why(tv)).toMatch(/update-runtime/)
    const current = { 'fit.js': `${RUNTIME_HEADER}26 — replaced by update-runtime\n`, 'save.js': `${RUNTIME_HEADER}27 — replaced by update-runtime\n` }
    expect(why(await run('current-runtime', {}, { files: current }))).toBe('')
  }, 60_000)

  it('4: fails a game with no runtime files that draws the TV\'s full 2× picture, ignoring the device hint', async () => {
    const tv = await run('ignores-hint', { hint: false })
    expect(tv.result).toBe('fail')
    expect(why(tv)).toMatch(/it draws 1920×1080 pixels on a TV, the screen's full 2× size, so it doesn't follow the device hint/)
  }, 60_000)

  it('5: fails a game that keeps up on this machine but not on a quarter of its CPU, and reports its frame times', async () => {
    // 20 ms of work a frame: 50 frames a second here, 80 ms a frame once the CPU is slowed 4×.
    const slowed = await run('heavy', { work: 20 }, MEASURED)
    expect(slowed.result).toBe('fail')
    expect(slowed.frames.judged).toBe(true)
    expect(why(slowed)).toMatch(/it runs too slowly for a TV: with the CPU slowed 4×.* it averaged \d+ drawn frames a second over 4 s of play, and the app calls a game slow under 24/)
    expect(slowed.frames.fps).toBeLessThan(TV_SLOW_FPS)
    expect(slowed.frames.medianMs).toBeGreaterThan(1000 / TV_SLOW_FPS)
    expect(tvLines(slowed).at(-1)).toMatch(/Frame time with the CPU slowed 4×: median \d+(\.\d)? ms, 95th percentile \d+(\.\d)? ms/)
    // The same game with the CPU left alone runs well ahead of that (about four times, on a quiet
    // machine): it is the slowed CPU that fails it, not this machine.
    const unslowed = await run('heavy-unslowed', { work: 20 }, { ...MEASURED, throttle: 1 })
    expect(unslowed.frames.fps).toBeGreaterThan(slowed.frames.fps * 1.5)
  }, 90_000)

  it('5: a heavy WebGL game still earns the label: its frame times are measured and reported, not judged', async () => {
    // The same 20 ms of work a frame that fails the 2D game above, in a game that draws with WebGL.
    const tv = await run('heavy-webgl', { work: 20, webgl: true }, MEASURED)
    expect(tv.reasons).toEqual([])
    expect(tv.result).toBe('pass')
    expect(tv.frames).toMatchObject({ judged: false, on: 'playing', throttle: TV_CPU_THROTTLE })
    expect(tv.frames.fps).toBeLessThan(TV_SLOW_FPS)
    expect(tv.frames.medianMs).toBeGreaterThan(1000 / TV_SLOW_FPS)
    expect(tvLines(tv)).toHaveLength(1)
    expect(tvLines(tv)[0]).toMatch(/^TV label: earned\. Frame time with the CPU slowed 4×: median \d+(\.\d)? ms, 95th percentile \d+(\.\d)? ms .*Measured, not judged/)
  }, 60_000)

  it('5: a light WebGL game earns the label, and is told its frame rate was not judged either', async () => {
    const tv = await run('light-webgl', { webgl: true }, MEASURED)
    expect(tv.reasons).toEqual([])
    expect(tv.result).toBe('pass')
    expect(tv.frames.judged).toBe(false)
    expect(tv.frames.medianMs).toBeLessThan(1000 / TV_SLOW_FPS)
    expect(tvLines(tv)[0]).toMatch(/Measured, not judged/)
  }, 60_000)

  it('5: a heavy 2D game that only asks whether WebGL exists, on a canvas it never shows, is still judged and fails', async () => {
    const tv = await run('heavy-probes-webgl', { work: 20, probe: true }, MEASURED)
    expect(tv.frames.judged).toBe(true)
    expect(tv.result).toBe('fail')
    expect(why(tv)).toMatch(/it runs too slowly for a TV/)
  }, 60_000)

  it('5: counts the frames a game draws, not the frames it is offered: a game drawing every other frame reads half', async () => {
    const steady = { playMs: 4000, throttle: 1 }
    const every = await run('draws-every-frame', {}, steady)
    const half = await run('draws-every-other-frame', { drawEvery: 2 }, steady)
    // Headless Chromium offers about 60 frames a second; the capped game draws about 30 of them.
    expect(half.frames.fps).toBeLessThan(every.frames.fps * 0.65)
    expect(half.frames.fps).toBeGreaterThan(every.frames.fps * 0.35)
    expect(half.frames.medianMs).toBeGreaterThan(every.frames.medianMs * 1.5)
    expect(tvLines(half).join('\n')).toMatch(/\d+ drawn frames a second over \d+ s of play/)
  }, 60_000)

  it('5: a game that asks for frames but never draws reads as not drawing, and is slow', async () => {
    const tv = await run('never-draws', { drawEvery: Infinity }, { playMs: 4000, throttle: 1 })
    expect(tv.frames.fps).toBeLessThan(1)
    expect(tv.result).toBe('fail')
    expect(why(tv)).toMatch(/it runs too slowly for a TV: .* it averaged 0 drawn frames a second/)
  }, 60_000)

  it('5: a game with no canvas (drawn with the DOM) is counted by the frames it is offered, as before', async () => {
    const dom = `<!doctype html><html><body style="margin:0;background:#101420;color:#eef0f5;font:48px sans-serif"><div id="s"></div><script>
      const state = { screen: 'playing' }
      window.__game = { state }
      addEventListener('keydown', (e) => { if (e.code === 'Escape') state.screen = 'paused' })
      window[${JSON.stringify(brand.slug)}]?.onPause?.(() => (state.screen = 'paused'))
      const frame = () => { document.getElementById('s').textContent = state.screen + ' ' + Math.round(performance.now()); requestAnimationFrame(frame) }
      requestAnimationFrame(frame)
    </script></body></html>`
    const tv = await run('dom-game', {}, { files: { 'index.html': dom }, playMs: 4000, throttle: 1 })
    expect(tv.frames.fps).toBeGreaterThan(TV_SLOW_FPS)
    expect(why(tv)).not.toMatch(/too slowly/)
  }, 60_000)

  it('the other four conditions still apply to a WebGL game', async () => {
    const tv = await run('webgl-ignores-back', { webgl: true, pauses: false, hint: false })
    expect(tv.result).toBe('fail')
    expect(why(tv)).toMatch(/Back on the remote didn't open the game's menu/)
    expect(why(tv)).toMatch(/it draws 1920×1080 pixels on a TV/)
    expect(tv.frames.judged).toBe(false)
  }, 60_000)
})
