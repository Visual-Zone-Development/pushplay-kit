// The TV pass: does this game earn the TV label?
//
// Every other pass of the check is required: a game that fails one isn't published. This one is
// EARNED. Failing it never fails the build or the check; it only decides whether the game is
// listed on a TV, and the check says why not in words a maker can act on.
//
// The game is opened as the mobile app shows it on a 1080p TV (VIEWPORT_TV, with the launcher's
// object saying `device: { kind: 'tv', performance: 'low' }`) and must meet five conditions:
//   1. It plays with what a TV has: a controller, or phones (a party or phone-pads.js game), and
//      the remote alone (OK is Enter, as the app sends it) gets from the title to play, or to the
//      screen that asks for a controller or phones.
//   2. Back opens its menu. The app opens its own menu on Back and tells the game it is paused
//      (the launcher object's onPause and the `<slug>:pause` event); the game's pause menu answers.
//   3. It reads from the sofa: no bars around the picture, and no text under TV_MIN_TEXT_PX, on
//      any screen the remote can reach from the title: the pass opens each item of the title menu
//      in turn (never Quit to library, and the one that starts play last), and Settings from the
//      pause menu when the title has none, and says which screen the small text was on.
//   4. It follows the device hint: its runtime files are from kit TV_RUNTIME_KIT or later.
//   5. It isn't grossly slow: TV_PLAY_MS of play with the CPU slowed TV_CPU_THROTTLE× must not
//      trip the app's slow-session rule, counted in frames the game DRAWS (an animation frame in
//      which it drew on a canvas), not frames the page is offered. The median and 95th-percentile
//      frame time are reported whether it does or not.
//      For a game that draws with WebGL (a 3D game) this one is REPORT-ONLY: measured and printed,
//      never a reason and never part of the result. The check draws WebGL with a software renderer
//      on the build server's CPU, which is far slower than a TV's graphics chip, so a slow result
//      here says nothing fair about a TV. Real TVs decide: the app notes a game that ran slowly.
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { brand, CMD, RUNTIME_HEADER_RE, TV_CPU_THROTTLE, TV_DEVICE, TV_LOOK_MS, TV_MIN_TEXT_PX, TV_PLAY_MS, TV_RUNTIME_FILES, TV_RUNTIME_KIT, TV_SETTLE_MS, TV_SLOW_FPS, TV_TOUR_ITEMS, TV_TOUR_MS, VIEWPORT_TV } from './config.mjs'

/** A TV pass that wasn't run, and why. Skipped never earns the label. */
export const tvSkipped = (why) => ({ result: 'skipped', why, reasons: [], frames: null })

/**
 * What a game's entry in a release index says about the TV pass. An index from a kit before v27
 * has no `passes`: that game hasn't been through the pass, which reads as skipped.
 */
export function tvPassOf(entry) {
  const tv = entry?.passes?.tv
  return tv === 'pass' || tv === 'fail' ? tv : 'skipped'
}

/**
 * Frame times between `from` and `to` (ms on the page's clock), from the time of every frame the
 * game drew (the animation frames in which it drew on a canvas; see `drawn` in tvCheck). `fps` is
 * frames over the whole stretch, so a page that stops drawing counts as slow; the median and the
 * 95th percentile are of the gaps between frames.
 */
export function frameStats(stamps, from, to) {
  const inside = stamps.filter((t) => t >= from && t <= to)
  const gaps = inside.slice(1).map((t, i) => t - inside[i]).sort((a, b) => a - b)
  const span = Math.max(1, to - from)
  // Nothing drawn, or one frame: the whole stretch was one frame.
  const at = (q) => (gaps.length ? gaps[Math.min(gaps.length - 1, Math.ceil(q * gaps.length) - 1)] : span)
  return { frames: gaps.length, seconds: span / 1000, fps: (gaps.length * 1000) / span, medianMs: at(0.5), p95Ms: at(0.95) }
}

/**
 * The app's slow-session rule, fitted to the pass. On a TV the app (pad-shell.ts `slow`,
 * SLOW_DEFAULTS) leaves out a game's first 20 s as loading, then calls the session slow once the
 * last 30 s of play average under 24 frames a second. The pass can't play for 50 s on every build,
 * so it differs in two ways:
 *   - No 20 s warm-up. The pass loads the game unslowed and knows when play has started, so it
 *     only leaves out TV_SETTLE_MS after the CPU is slowed.
 *   - The window is the rest of the play, TV_PLAY_MS − TV_SETTLE_MS (18 s), not 30 s. The average
 *     is taken over all of it, and a stall counts: nothing but the game can cause one here (the
 *     app forgives a stop of 5 s or more, because its menu or a hidden page can).
 * The frame rate is the same number, TV_SLOW_FPS: a game made to run at 30 isn't slow.
 */
export function slowSession(stats, fps = TV_SLOW_FPS) {
  return stats.fps < fps
}

/**
 * Whether a game's runtime files follow the device hint. `kit` is false for a game that isn't on
 * the runtime files at all; `old` lists the hint-following files that are from before
 * TV_RUNTIME_KIT, with the kit version each says it is from.
 */
export function hintRuntime(dir) {
  const found = []
  for (const sub of ['', 'src']) {
    for (const file of TV_RUNTIME_FILES) {
      const path = join(dir, sub, file)
      if (!existsSync(path)) continue
      const head = readFileSync(path, 'utf8').slice(0, 200)
      if (!RUNTIME_HEADER_RE.test(head)) continue
      found.push({ file: sub ? `${sub}/${file}` : file, version: Number(/ runtime v(\d+)/.exec(head)?.[1] ?? 0) })
    }
  }
  return { kit: found.length > 0, old: found.filter((f) => f.version < TV_RUNTIME_KIT) }
}

const ms = (n) => (n >= 100 ? String(Math.round(n)) : n.toFixed(1))
/** Said with the frame times of a game whose frame rate was measured and not judged (`frames.judged` false). */
const NOT_JUDGED = "Measured, not judged: this is a 3D (WebGL) game, drawn here by the build server's software renderer, not a TV's graphics chip. Real TVs decide: the app notes a game that ran slowly on one."
const frameLine = (f) =>
  `Frame time with the CPU slowed ${f.throttle}×: median ${ms(f.medianMs)} ms, 95th percentile ${ms(f.p95Ms)} ms (${Math.round(f.fps)} drawn frames a second over ${Math.round(f.seconds)} s${f.on === 'playing' ? ' of play' : ` on the ${f.on} screen`}).${f.judged === false ? ` ${NOT_JUDGED}` : ''}`

/** A title-menu item the tour never chooses: it leaves the game (createMenu's Quit to library, or a game's own Quit or Exit). */
const LEAVES = (item) => item.id === 'quit-to-library' || /^(quit|exit)\b/i.test(item.label)
/** The item that opens Settings, by its id or its label. */
const SETTINGS = (item) => /^(settings|options)$/i.test(String(item.id)) || /\b(settings|options)\b/i.test(item.label)
/** `"title", "playing" and "paused"`. */
const quoted = (names) => names.map((n) => `"${n}"`).join(', ').replace(/, ([^,]*)$/, ' and $1')

/**
 * Text the pass saw drawn too small, as one reason: each font with its size, an example or two and
 * the screens it was on (state.screen as the game says it; none for a game that doesn't say).
 */
export function smallTextReason(small) {
  const list = small
    .slice(0, 5)
    .map((t) => `${Math.round(t.game)}px (font "${t.font}", e.g. ${t.samples.map((x) => `"${x}"`).join(', ')})${t.screens?.length ? ` on the ${quoted(t.screens)} screen${t.screens.length > 1 ? 's' : ''}` : ''}`)
    .join('; ')
  return `on a TV, text is drawn too small to read from a sofa: ${list}${small.length > 5 ? ` and ${small.length - 5} more` : ''}. Keep every fillText at ${TV_MIN_TEXT_PX}px or more, measured in game units of an 800-tall space (menus and HUD read best at 24px and up)`
}

/** What the check and the build print about the TV pass, one line per entry. */
export function tvLines(tv) {
  if (tv.result === 'skipped') return [`TV label: not checked (${tv.why}).`]
  const frames = tv.frames ? [frameLine(tv.frames)] : []
  if (tv.result === 'pass') return [`TV label: earned. ${frames[0] ?? ''}`.trim()]
  return ["TV label: not earned. The game still passes and is published; it just isn't listed for TVs. Why:", ...tv.reasons.map((r) => `  - ${r}`), ...frames.map((f) => `  ${f}`)]
}

/**
 * Run the TV pass on a web game that is already being served. `dir` is the game's own folder (its
 * runtime files are read there), `phonePads` whether it takes phones through phone-pads.js,
 * `partyBack` what the party check saw when it sent a party game the app's pause during play
 * (true, false, or null when it couldn't tell). `playMs` and `throttle` are for the kit's tests.
 * Returns { result: 'pass' | 'fail', reasons, frames }; never throws. `frames` holds the frame
 * times and `judged`: false for a game that draws with WebGL, whose frame rate is reported but
 * never counted (see 5 at the top of this file).
 */
export async function tvCheck(browser, { url, manifest, dir, phonePads = false, partyBack = null, playMs = TV_PLAY_MS, throttle = TV_CPU_THROTTLE }) {
  const reasons = []
  const slug = brand.slug
  const done = (frames = null) => ({ result: reasons.length ? 'fail' : 'pass', reasons: [...new Set(reasons)], frames })

  // 1 (the first half). A TV has a remote, controllers you pair, and phones. Nothing else.
  const pad = Boolean(manifest.inputs?.includes('gamepad'))
  const phones = Boolean(manifest.party || phonePads)
  if (!pad && !phones) {
    reasons.push('it doesn\'t play with what a TV has: "inputs" has no "gamepad", and it is neither a party game nor a game with phone-pads.js. A TV has its remote, controllers and phones; a remote alone is for menus')
    // Not a game for a TV: it isn't played to find more reasons, which would slow down every build of it.
    return done()
  }

  // 4. The device hint. A game on the runtime files follows it when they are new enough; any other
  // game is judged by what it draws (below).
  const runtime = hintRuntime(dir)
  if (runtime.old.length) {
    const list = runtime.old.map((f) => `${f.file} (kit v${f.version})`).join(', ')
    reasons.push(`its runtime files are from before kit v${TV_RUNTIME_KIT}: ${list}. From v${TV_RUNTIME_KIT} they follow the TV's device hint (one pixel per CSS pixel, graphics starting on low). Run \`${CMD} update-runtime\`, check the game and push`)
  }

  const { deviceScaleFactor, ...viewport } = VIEWPORT_TV
  const size = `${viewport.width}×${viewport.height}`
  /** Open the game in `page`, from the start. */
  const load = async (page) => {
    await page.goto(url, { waitUntil: 'load', timeout: 20_000 })
    // A couple of frames and a moment to settle on the title, as the other passes give it.
    await page.waitForFunction(() => window.__kitTv.offered.length >= 2, null, { timeout: 10_000 }).catch(() => {})
    await page.waitForTimeout(600)
  }
  const open = async () => {
    const context = await browser.newContext({ viewport, deviceScaleFactor })
    const origin = new URL(url).origin
    await context.route('**/*', (route) => {
      const target = route.request().url()
      return target.startsWith(origin) || target.startsWith('data:') || target.startsWith('blob:') || manifest.online || manifest.party ? route.continue() : route.abort()
    })
    await context.addInitScript(
      ([slug, device, minText]) => {
        // The launcher's object as the app sets it on a TV, with pausing that works: Back on the
        // remote opens the app's menu, which pauses the game through these.
        const pause = new Set()
        const resume = new Set()
        const subscribe = (set) => (cb) => {
          if (typeof cb !== 'function') return () => {}
          set.add(cb)
          return () => set.delete(cb)
        }
        const fire = (set, event) => {
          for (const cb of set) {
            try {
              cb()
            } catch (err) {
              console.error(err)
            }
          }
          window.dispatchEvent(new Event(`${slug}:${event}`))
        }
        Object.defineProperty(window, slug, {
          value: Object.freeze({ version: 'check', gamingMode: true, inputMode: 'gamepad', device: Object.freeze(device), quit() {}, restart() {}, onPause: subscribe(pause), onResume: subscribe(resume) }),
          writable: false,
          configurable: false,
          enumerable: true
        })

        // Frames, two ways. `offered` is every animation frame the page is given. `drawn` is the
        // frames in which the game drew on a canvas: a draw call on a 2D or WebGL context stamps the
        // time of the animation frame it falls in, once per frame. A game that caps itself at 30
        // (it returns early from every other callback) is offered 60 frames a second and draws 30;
        // `drawn` is what the pass judges (`stamps()`). A game with no canvas on the page (one
        // drawn with the DOM) has no draw calls to see, so its offered frames are counted instead.
        const kit = (window.__kitTv = { offered: [], drawn: [], pad: false, a: false, player: null, small: new Map(), back: () => fire(pause, 'pause') })
        let frameAt = null
        let drewAt = null
        const raf = window.requestAnimationFrame.bind(window)
        const tick = (now) => {
          frameAt = now
          kit.offered.push(now)
          raf(tick)
        }
        raf(tick)
        const drew = () => {
          const at = frameAt ?? performance.now()
          if (at === drewAt) return
          drewAt = at
          kit.drawn.push(at)
        }
        const marks = (proto, names) => {
          if (!proto) return
          for (const name of names) {
            const fn = proto[name]
            if (typeof fn !== 'function') continue
            proto[name] = function (...args) {
              drew()
              return fn.apply(this, args)
            }
          }
        }
        marks(window.CanvasRenderingContext2D?.prototype, ['fillRect', 'strokeRect', 'clearRect', 'fill', 'stroke', 'fillText', 'strokeText', 'drawImage', 'putImageData'])
        marks(window.ImageBitmapRenderingContext?.prototype, ['transferFromImageBitmap'])
        const GL_DRAWS = ['clear', 'drawArrays', 'drawElements', 'drawArraysInstanced', 'drawElementsInstanced', 'drawRangeElements', 'blitFramebuffer']
        for (const GL of [window.WebGLRenderingContext, window.WebGL2RenderingContext]) {
          if (!GL) continue
          marks(GL.prototype, GL_DRAWS)
          // WebGL 1 instancing comes through an extension object, whose draws are its own.
          const getExtension = GL.prototype.getExtension
          GL.prototype.getExtension = function (name, ...rest) {
            const ext = getExtension.call(this, name, ...rest)
            if (ext && String(name) === 'ANGLE_instanced_arrays' && !ext.__kitMarked) {
              marks(ext, ['drawArraysInstancedANGLE', 'drawElementsInstancedANGLE'])
              ext.__kitMarked = true
            }
            return ext
          }
        }

        // A controller, once the pass pairs one (`pad`). `a` is the pass pressing A; `player` (a
        // start time) is somebody playing: the stick going round slowly, A every 2.5 s.
        const button = (pressed) => ({ pressed, touched: pressed, value: pressed ? 1 : 0 })
        const gamepad = () => {
          const t = kit.player === null ? null : performance.now() - kit.player
          const angle = t === null ? 0 : (t / 4000) * Math.PI * 2
          const a = kit.a || (t !== null && t % 2500 < 150)
          return {
            id: 'Headless check gamepad (STANDARD GAMEPAD)',
            index: 0,
            connected: true,
            mapping: 'standard',
            timestamp: performance.now(),
            axes: t === null ? [0, 0, 0, 0] : [0.8 * Math.cos(angle), 0.8 * Math.sin(angle), 0, 0],
            buttons: Array.from({ length: 17 }, (_, i) => button(i === 0 && a)),
            vibrationActuator: null
          }
        }
        Object.defineProperty(Navigator.prototype, 'getGamepads', { value: () => (kit.pad ? [gamepad(), null, null, null] : [null, null, null, null]) })
        kit.pair = () => {
          kit.pad = true
          window.dispatchEvent(Object.assign(new Event('gamepadconnected'), { gamepad: gamepad() }))
        }

        // Canvases the game got a WebGL context for. Seen as they are asked for, because a canvas
        // can't be asked afterwards: getContext with another type returns null. Only one that is on
        // the page counts (`webgl()`): a 2D game that asks once, on a canvas it never shows, to see
        // what the browser supports is not a 3D game.
        const gl = new Set()
        // Every canvas the game got any context for, the same way: whether there is one on the
        // page decides which frames are counted (`stamps()`).
        const drawing = new Set()
        const shown = (set) => [...set].some((c) => (c instanceof HTMLCanvasElement ? c.isConnected : true))
        for (const Canvas of [window.HTMLCanvasElement, window.OffscreenCanvas]) {
          if (!Canvas) continue
          const getContext = Canvas.prototype.getContext
          Canvas.prototype.getContext = function (type, ...rest) {
            const context = getContext.call(this, type, ...rest)
            if (context && /^(webgl2?|experimental-webgl)$/.test(String(type))) gl.add(this)
            if (context) drawing.add(this)
            return context
          }
        }
        kit.webgl = () => shown(gl)
        kit.stamps = () => (shown(drawing) ? kit.drawn : kit.offered)

        // Every fillText on a canvas that is on the page, sized in game units of an 800-tall space:
        // font px × the context's scale → canvas px, then relative to the canvas' height.
        const proto = CanvasRenderingContext2D.prototype
        const original = proto.fillText
        proto.fillText = function (text, ...rest) {
          try {
            if (kit.measure !== false && this.canvas?.isConnected) {
              const px = parseFloat(String(this.font).match(/(\d+(?:\.\d+)?)px/)?.[1] ?? '0')
              const m = this.getTransform()
              const game = (px * (Math.hypot(m.a, m.b) || 1) * 800) / (this.canvas.height || 1)
              const s = String(text).trim()
              if (px > 0 && s && game < minText - 0.25) {
                // Which screen it was on, as the game says it: the report names it.
                const on = window.__game?.state?.screen
                const where = on === undefined || on === null ? null : String(on)
                let seen = kit.small.get(this.font)
                if (!seen) kit.small.set(this.font, (seen = { font: this.font, game, samples: [], screens: [] }))
                if (seen.samples.length < 3 && !seen.samples.includes(s.slice(0, 40))) seen.samples.push(s.slice(0, 40))
                if (where !== null && seen.screens.length < 6 && !seen.screens.includes(where)) seen.screens.push(where)
              }
            }
          } catch {
            /* measuring only */
          }
          return original.call(this, text, ...rest)
        }
      },
      [slug, TV_DEVICE, TV_MIN_TEXT_PX]
    )
    try {
      const page = await context.newPage()
      page.on('pageerror', (err) => reasons.push(`the game crashed at TV size (${size}, with the TV's device hint): ${err.message}`))
      page.on('dialog', (dialog) => void dialog.dismiss().catch(() => {}))
      await load(page)
      return { context, page }
    } catch (err) {
      await context.close().catch(() => {})
      throw err
    }
  }
  const screen = (page) => page.evaluate(() => (window.__game?.state?.screen === undefined ? null : String(window.__game.state.screen))).catch(() => null)
  /** Until the game has left `from` (up to `timeout` ms), then a moment for it to settle. */
  const left = async (page, from, timeout = 2000) => {
    await page.waitForFunction((f) => String(window.__game?.state?.screen) !== f, from, { timeout }).catch(() => {})
    await page.waitForTimeout(300)
    return screen(page)
  }
  /** Until the game has left `from` (up to `timeout` ms), then a few frames to draw the new screen. */
  const moved = async (page, from, timeout = 800) => {
    await page.waitForFunction((f) => String(window.__game?.state?.screen) !== f, from, { timeout }).catch(() => {})
    await page.waitForTimeout(TV_LOOK_MS)
    return screen(page)
  }
  /** A key on the remote, held as a thumb holds it: menus read the arrows as held, not as tapped. */
  const tap = async (page, key) => {
    await page.keyboard.down(key)
    await page.waitForTimeout(70)
    await page.keyboard.up(key)
    await page.waitForTimeout(70)
  }
  /**
   * A menu the game shows the check (window.__game.titleMenu or pauseMenu, a createMenu or anything
   * with the same `items` and `selected`): its items and the id of the focused one. `open` is an
   * item Enter chooses: not disabled, and not one that holds a value. Null for any other menu.
   */
  const menuOf = (page, name) =>
    page
      .evaluate((name) => {
        const menu = window.__game?.[name]
        if (!menu || !Array.isArray(menu.items) || menu.selected?.id === undefined || menu.selected?.id === null) return null
        return {
          focused: String(menu.selected.id),
          items: menu.items.filter((it) => it && it.id !== undefined && it.id !== null).map((it) => ({ id: String(it.id), label: String(it.label ?? it.id), open: !it.disabled && !it.type }))
        }
      }, name)
      .catch(() => null)
  /** Move the focus of that menu to the item `id` with the remote's arrows. False when they can't get there. */
  const focus = async (page, name, id, count) => {
    const focused = () => page.evaluate((name) => String(window.__game?.[name]?.selected?.id), name).catch(() => null)
    for (const key of ['ArrowDown', 'ArrowRight']) {
      for (let i = 0; i <= count; i++) {
        if ((await focused()) === id) return true
        if (i < count) await tap(page, key)
      }
    }
    return false
  }

  /** Text drawn too small so far, by font, kept here because opening the game again starts the page's own list afresh. */
  const small = new Map()
  const collect = async (page) => {
    const found = await page.evaluate(() => [...window.__kitTv.small.values()]).catch(() => [])
    for (const t of found) {
      const seen = small.get(t.font)
      if (!seen) small.set(t.font, { ...t, samples: [...t.samples], screens: [...t.screens] })
      else {
        for (const s of t.samples) if (seen.samples.length < 3 && !seen.samples.includes(s)) seen.samples.push(s)
        for (const s of t.screens) if (seen.screens.length < 6 && !seen.screens.includes(s)) seen.screens.push(s)
      }
    }
  }
  /** Whether the tour opened Settings from the title menu: the pause menu's Settings is then the same screen. */
  let sawSettings = false
  /**
   * 3. Every screen the title menu opens, so the text on each is measured: each item in turn but
   * the focused one (it starts play, and stays last: `start` chooses it) and any that leaves the
   * game. The remote opens it (arrows, then OK); B, then the menu button, must come back to the
   * title. A screen neither leaves (play, a lobby), or an item that changes nothing the pass can
   * see, is left by opening the game again, so the title is as it was for what follows. Never a
   * reason by itself: a menu the pass can't read or steer is just not toured.
   */
  const tour = async (page) => {
    const home = await screen(page)
    const menu = home === null || going(home) ? null : await menuOf(page, 'titleMenu')
    if (!menu) return
    const until = Date.now() + TV_TOUR_MS
    const stops = menu.items.filter((it) => it.open && it.id !== menu.focused && !LEAVES(it)).slice(0, TV_TOUR_ITEMS)
    const again = async () => {
      await collect(page)
      await load(page)
      return (await screen(page)) === home && (await menuOf(page, 'titleMenu'))?.focused === menu.focused
    }
    for (const item of stops) {
      if (Date.now() > until) break
      if (!(await focus(page, 'titleMenu', item.id, menu.items.length))) continue
      await page.keyboard.press('Enter')
      let now = await moved(page, home)
      if (now !== home && SETTINGS(item)) sawSettings = true
      if (now !== home && now !== null && !going(now)) {
        for (const key of ['Backspace', 'Escape']) {
          await tap(page, key)
          const after = await moved(page, now, 500)
          if (after !== now) {
            now = after
            break
          }
        }
        if (now === home) continue
      }
      if (!(await again())) return
    }
    // The item that starts play is focused again, as on a title nobody has touched.
    if (stops.length && !(await focus(page, 'titleMenu', menu.focused, menu.items.length))) await again()
  }

  /** Hold A on the paired controller for a moment, as a thumb does. */
  const pressA = async (page) => {
    await page.evaluate(() => (window.__kitTv.a = true))
    await page.waitForTimeout(150)
    await page.evaluate(() => (window.__kitTv.a = false))
  }
  /** Where a game can be when the pass is done getting it going: playing, or the lobby of a game one copy can't play alone. */
  const going = (s) => s === 'playing' || ((manifest.online || manifest.party) && s === 'lobby')

  /**
   * 1 (the second half). From the title with the remote alone: OK (the app sends Enter) must start
   * play, or show the screen that asks for a controller or phones. From there a controller's A
   * must start play. Returns the screen the game ended on, or null when it doesn't say.
   */
  const start = async (page, report, tries = 3) => {
    let now = await screen(page)
    if (now === null) {
      if (report) reasons.push(`the check can't see which screen the game is on, so it can't tell that the remote starts it or that Back opens its menu. Say so: window.__game = { state }, with state.screen 'title', 'playing' or 'paused'`)
      // Still press OK, so what is measured is as near to play as the pass can get.
      await page.keyboard.press('Enter')
      await page.waitForTimeout(600)
      return null
    }
    // A game with no title is already where the remote would take it.
    if (going(now)) return now
    const first = now
    for (let i = 0; i < tries && now === first; i++) {
      await page.keyboard.press('Enter')
      now = await left(page, first)
    }
    if (now === first) {
      if (report) reasons.push(`the remote's OK did nothing on the first screen: state.screen is still "${first}". A TV's remote sends the arrow keys and Enter; Enter on the title's first item must start play, or show the screen that asks for a controller or phones${runtime.kit ? ' (createMenu from menu.js reads them)' : ''}`)
      return now
    }
    if (going(now) || !pad) return now
    // Not play yet: the screen that asks for a controller. Pair one and press A.
    const asked = now
    await page.evaluate(() => window.__kitTv.pair())
    await page.waitForTimeout(300)
    for (let i = 0; i < 3 && !going(now); i++) {
      await pressA(page)
      now = await left(page, now)
    }
    if (!going(now) && report) reasons.push(`after the remote's OK the game showed "${asked}", and A on a controller didn't start play from there: state.screen is "${now}", not "playing"`)
    return now
  }

  let frames = null
  /** The remote got nowhere on the first visit: the second doesn't wait for it again. */
  let stuck = false
  try {
    // --- First visit: the remote, the picture and Back.
    {
      const { context, page } = await open()
      try {
        // 3. No bars: a TV shows them as black borders round a picture that is already far away.
        const placement = await page.evaluate(() => {
          const canvases = [...document.querySelectorAll('canvas')].map((c) => ({ r: c.getBoundingClientRect(), bw: c.width, bh: c.height })).filter((c) => c.r.width > 0)
          if (!canvases.length) return null
          const c = canvases.sort((a, b) => b.r.width * b.r.height - a.r.width * a.r.height)[0]
          return { w: c.r.width, h: c.r.height, bw: c.bw, bh: c.bh }
        })
        if (placement && (placement.w < viewport.width - 4 || placement.h < viewport.height - 4)) {
          reasons.push(
            `on a TV's ${size} screen the game has bars: it draws ${Math.round(placement.w)}×${Math.round(placement.h)} of it. ${runtime.kit ? "fitCanvas(canvas, { w: 1280, h: 800, fill: true }) grows the space to the screen's shape; lay out from fit.w / fit.h and keep the game inside fit.minW × fit.minH" : "Let the game's view grow to the screen's shape instead of letterboxing (Godot: stretch aspect expand; Unity: a Canvas Scaler that matches height and a camera that widens)"}`
          )
        }
        // 4, for a game with no runtime files to read: it must not draw the TV's full 2× picture.
        if (!runtime.kit && placement && placement.bw * placement.bh >= viewport.width * deviceScaleFactor * viewport.height * deviceScaleFactor) {
          reasons.push(
            `it draws ${placement.bw}×${placement.bh} pixels on a TV, the screen's full ${deviceScaleFactor}× size, so it doesn't follow the device hint. A TV box has a phone's GPU: where window.${slug}.device.performance is 'low', draw one device pixel per CSS pixel (${size} here) and start on your lowest graphics setting`
          )
        }

        await tour(page)
        const first = await screen(page)
        const reached = await start(page, true)
        stuck = reached !== null && reached === first && !going(reached)
        // 2. Back. In play the game's pause menu must answer; a lobby has nothing to pause.
        if (reached === 'playing') {
          await page.waitForTimeout(400)
          await page.evaluate(() => window.__kitTv.back())
          const after = await left(page, 'playing')
          if (after !== 'paused') {
            reasons.push(
              `Back on the remote didn't open the game's menu: state.screen is "${after}", not "paused". On Back the app opens its own menu and tells the game it is paused (window.${slug}.onPause, and the ${slug}:pause event); ${runtime.kit ? 'open the pause menu in input.onPause(cb)' : 'open your pause menu when that happens'}`
            )
          } else if (!sawSettings) {
            // 3. A game whose Settings is only in its pause menu: its text is measured from there.
            const menu = await menuOf(page, 'pauseMenu')
            const item = menu?.items.find((it) => it.open && SETTINGS(it))
            if (item && (await focus(page, 'pauseMenu', item.id, menu.items.length))) {
              await page.keyboard.press('Enter')
              await moved(page, 'paused')
            }
          }
        } else if (manifest.party && partyBack === false) {
          reasons.push(`Back on the remote didn't open the game's menu during a party: with phones playing, the app's pause (the ${slug}:pause event) left state.screen as it was, not "paused". Open the pause menu in input.onPause(cb)`)
        }

        await collect(page)
        if (small.size) reasons.push(smallTextReason([...small.values()]))
      } finally {
        await context.close()
      }
    }

    // --- Second visit: 5, the frame rate. Loaded and started unslowed, then played with the CPU slowed.
    {
      const { context, page } = await open()
      try {
        await page.evaluate(() => (window.__kitTv.measure = false))
        const reached = await start(page, false, stuck ? 1 : 3)
        const on = reached ?? 'first'
        // Somebody playing, where a controller plays the game: a lobby waits for its phones.
        if (pad && (reached === 'playing' || reached === null)) {
          await page.evaluate(() => {
            if (!window.__kitTv.pad) window.__kitTv.pair()
            window.__kitTv.player = performance.now()
          })
        }
        // Asked before the CPU is slowed as well as after: a page too slow to answer afterwards is
        // exactly the 3D game this is for.
        const drawsWebgl = () => page.evaluate(() => window.__kitTv.webgl()).catch(() => false)
        let webgl = await drawsWebgl()
        const cdp = await context.newCDPSession(page)
        await cdp.send('Emulation.setCPUThrottlingRate', { rate: throttle })
        const settle = Math.min(TV_SETTLE_MS, playMs / 2)
        const from = (await page.evaluate(() => performance.now())) + settle
        await page.waitForTimeout(playMs)
        // A page too busy to answer has drawn nothing worth counting.
        const read = await Promise.race([page.evaluate(() => ({ stamps: window.__kitTv.stamps(), webgl: window.__kitTv.webgl() })).catch(() => null), new Promise((r) => setTimeout(() => r(null), 15_000))])
        webgl = webgl || Boolean(read?.webgl)
        await Promise.race([cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 }).catch(() => {}), new Promise((r) => setTimeout(r, 3000))])
        const to = from + playMs - settle
        const stats = frameStats(read?.stamps ?? [], from, to)
        // A game drawn with WebGL is measured and reported, never judged: see 5 at the top of this file.
        frames = { medianMs: stats.medianMs, p95Ms: stats.p95Ms, fps: stats.fps, seconds: stats.seconds, throttle, on, judged: !webgl }
        if (frames.judged && slowSession(stats)) {
          reasons.push(
            `it runs too slowly for a TV: with the CPU slowed ${throttle}×, as a stand-in for a TV box, it averaged ${Math.round(stats.fps)} drawn frames a second over ${Math.round(stats.seconds)} s${on === 'playing' ? ' of play' : ''}, and the app calls a game slow under ${TV_SLOW_FPS}. Do less where window.${slug}.device.performance is 'low'${runtime.kit ? " (settings.data.quality starts on 'low' there)" : ''}: fewer particles, shadows and full-screen effects, a smaller picture`
          )
        }
      } finally {
        await Promise.race([context.close(), new Promise((r) => setTimeout(r, 10_000))])
      }
    }
  } catch (err) {
    reasons.push(`the TV pass couldn't finish: ${String(err.message).split('\n')[0]}`)
  }
  return done(frames)
}
