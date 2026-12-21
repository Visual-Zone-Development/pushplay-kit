// @vitest-environment jsdom
// Unit tests for the runtime modules games copy (input, menu, save, settings), run in jsdom.
// The templates carry the product name as {{SLUG}}, so they're filled in into a temp folder first.
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { beforeEach, describe, expect, it } from 'vitest'
import { brand } from '../../config.mjs'

// Inside the package (dist/ is gitignored) so vitest can import the filled copies.
const dir = join(import.meta.dirname, '../../../dist/runtime-test')
mkdirSync(dir, { recursive: true })
for (const name of readdirSync(import.meta.dirname)) {
  if (name.endsWith('.js')) writeFileSync(join(dir, name), readFileSync(join(import.meta.dirname, name), 'utf8').replaceAll('{{SLUG}}', brand.slug))
}
const load = (name, variant = '') => import(/* @vite-ignore */ join(dir, name) + (variant ? `?${variant}` : ''))

const key = (type, code, extra = {}) => window.dispatchEvent(new KeyboardEvent(type, { code, bubbles: true, cancelable: true, ...extra }))
const press = (code) => key('keydown', code)
const release = (code) => key('keyup', code)

let pads = []
Object.defineProperty(navigator, 'getGamepads', { value: () => pads, configurable: true })
const pad = (buttons = {}, axes = [0, 0, 0, 0]) => ({
  id: 'test',
  index: 0,
  connected: true,
  mapping: 'standard',
  axes,
  buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: Boolean(buttons[i]), value: buttons[i] ? 1 : 0 }))
})

/** Stands in for the browser hiding or showing the page (jsdom's document.hidden is fixed). */
const setHidden = (hidden) => {
  Object.defineProperty(document, 'hidden', { value: hidden, configurable: true })
  Object.defineProperty(document, 'visibilityState', { value: hidden ? 'hidden' : 'visible', configurable: true })
}
setHidden(false)
/** The page is visible and focused again: ends any window pause a test left behind. */
const comeBack = () => {
  setHidden(false)
  document.dispatchEvent(new Event('visibilitychange'))
  window.dispatchEvent(new Event('focus'))
}
/** Long enough for any setTimeout(0) the runtime queued to have run. */
const settle = () => new Promise((r) => setTimeout(r, 30))
/** Records onPause and onResume, in the order they fire. */
const listen = (input) => {
  const events = []
  const offs = [input.onPause(() => events.push('pause')), input.onResume(() => events.push('resume'))]
  return { events, off: () => offs.forEach((off) => off()) }
}

describe('input', async () => {
  const { input } = await load('input.js')
  beforeEach(() => {
    pads = []
    for (const code of ['Space', 'Escape', 'Backspace', 'KeyW', 'ArrowUp', 'ArrowDown', 'KeyR', 'KeyP', 'Enter']) release(code)
    input.update(1 / 60)
    input.update(1 / 60)
    input.mode = 'keyboard'
  })

  it('starts in keyboard mode outside the launcher and switches to what the player uses', () => {
    expect(input.mode).toBe('keyboard')
    expect(input.gamingMode).toBe(false)
    pads = [pad({ 0: true })]
    input.update(1 / 60)
    expect(input.mode).toBe('gamepad')
    expect(input.pressed('a')).toBe(true)
    expect(input.label('a')).toBe('A')
    pads = []
    input.update(1 / 60)
    press('Space')
    input.update(1 / 60)
    expect(input.mode).toBe('keyboard')
    expect(input.label('a')).toBe('Space')
    expect(input.stickLabel()).toBe('WASD / Arrows')
  })

  it('keeps menu (Escape, P, Start) apart from b (Backspace, B button)', () => {
    press('Escape')
    input.update(1 / 60)
    expect(input.pressed('menu')).toBe(true)
    expect(input.pressed('b')).toBe(false)
    release('Escape')
    input.update(1 / 60)
    press('Backspace')
    input.update(1 / 60)
    expect(input.pressed('b')).toBe(true)
    expect(input.held('menu')).toBe(false)
    release('Backspace')
    input.update(1 / 60)
    pads = [pad({ 9: true })]
    input.update(1 / 60)
    expect(input.pressed('start')).toBe(true)
    expect(input.pressed('menu')).toBe(true)
    expect(input.label('menu')).toBe('START')
    pads = []
    input.update(1 / 60)
    input.requestMenu()
    input.update(1 / 60)
    expect(input.pressed('menu')).toBe(true)
    input.update(1 / 60)
    expect(input.held('menu')).toBe(false)
  })

  it('tracks physical keys, so releasing W while ArrowUp is held keeps moving', () => {
    press('KeyW')
    press('ArrowUp')
    input.update(1 / 60)
    expect(input.y).toBe(-1)
    release('KeyW')
    input.update(1 / 60)
    expect(input.y).toBe(-1)
    release('ArrowUp')
    input.update(1 / 60)
    expect(input.y).toBe(0)
  })

  it('ignores modifier combos and counts a tap shorter than a frame', () => {
    key('keydown', 'Space', { ctrlKey: true })
    input.update(1 / 60)
    expect(input.held('a')).toBe(false)
    key('keyup', 'Space')
    press('Space')
    release('Space')
    input.update(1 / 60)
    expect(input.pressed('a')).toBe(true)
    input.update(1 / 60)
    expect(input.released('a')).toBe(true)
  })

  it('extendKeys adds aliases', () => {
    input.extendKeys({ KeyR: 'y' })
    press('KeyR')
    input.update(1 / 60)
    expect(input.pressed('y')).toBe(true)
    release('KeyR')
  })

  it('navY steps once, then repeats after 380 ms every 110 ms', () => {
    press('ArrowDown')
    input.update(0.016)
    expect(input.navY).toBe(1)
    let steps = 0
    for (let i = 0; i < 20; i++) {
      input.update(0.016)
      steps += input.navY
    }
    expect(steps).toBe(0) // 0.32 s: no repeat yet
    input.update(0.1)
    expect(input.navY).toBe(1) // 0.42 s: first repeat
    input.update(0.05)
    expect(input.navY).toBe(0)
    input.update(0.07)
    expect(input.navY).toBe(1) // 110 ms later
    release('ArrowDown')
    input.update(0.016)
    expect(input.navY).toBe(0)
  })

  it('fires onPause when every controller disconnects, and exposes per-pad state', () => {
    let paused = 0
    const off = input.onPause(() => paused++)
    pads = [pad({ 1: true }, [0.9, 0, 0, 0])]
    input.update(1 / 60)
    expect(input.pads[0].connected).toBe(true)
    expect(input.pads[0].pressed('b')).toBe(true)
    expect(input.pads[0].x).toBeCloseTo(0.9)
    expect(input.pads[1].connected).toBe(false)
    pads = []
    input.update(1 / 60)
    expect(paused).toBe(1)
    input.update(1 / 60)
    expect(paused).toBe(1)
    off()
  })

  it('asks which button is A on a controller that could have it either way, and remembers the answer', () => {
    localStorage.clear()
    let paused = 0
    const off = input.onPause(() => paused++)
    // An 8BitDo in its Switch mode: a "Pro Controller" whatever letters are printed on it.
    const pro = (buttons) => ({ ...pad(buttons), id: 'Pro Controller' })
    const card = () => document.querySelector('[role="dialog"]')
    try {
      // Its first press brings the card up, reaches the game as nothing and pauses it.
      pads = [pro({ 9: true })]
      input.update(1 / 60)
      expect(input.asking).toBe(true)
      expect(card().textContent).toMatch(/Press A on your controller/)
      expect(input.held('start')).toBe(false)
      expect(paused).toBe(1)
      // Still held, a face button doesn't answer: the card waits for a fresh press.
      pads = [pro({ 9: true, 1: true })]
      input.update(1 / 60)
      expect(input.asking).toBe(true)
      pads = [pro({})]
      input.update(1 / 60)
      // Its A is the button it reports as 1 (Xbox letters, Nintendo order): from now on that is a.
      pads = [pro({ 1: true })]
      input.update(1 / 60)
      expect(input.asking).toBe(false)
      expect(card()).toBeNull()
      expect(input.held('a')).toBe(false) // the answer itself never reaches the game
      pads = [pro({})]
      input.update(1 / 60)
      pads = [pro({ 1: true, 2: true })]
      input.update(1 / 60)
      expect(input.pressed('a')).toBe(true)
      expect(input.held('y')).toBe(true)
      expect(input.pads[0].swapped).toBe(true)
      expect(JSON.parse(localStorage.getItem(`${brand.slug}-pads-v1`))).toEqual({ 'Pro Controller': 'swap' })
      // A controller whose name says where A is (an Xbox pad) is never asked.
      pads = [{ ...pad({ 0: true }), id: 'Xbox Wireless Controller' }]
      input.update(1 / 60)
      expect(input.asking).toBe(false)
      expect(input.held('a')).toBe(true)
    } finally {
      off()
      pads = []
      input.update(1 / 60)
    }
  })

  it('a Nintendo-lettered controller answers with the button it reports as 0, and a tap on the card skips it for now', () => {
    localStorage.clear()
    input.setFaceButtons('off')
    input.setFaceButtons('auto') // back to Auto forgets what this session was told
    const pro = (id, buttons) => ({ ...pad(buttons), id })
    try {
      pads = [pro('8BitDo SN30 Pro', { 3: true })]
      input.update(1 / 60)
      pads = [pro('8BitDo SN30 Pro', {})]
      input.update(1 / 60)
      pads = [pro('8BitDo SN30 Pro', { 0: true })]
      input.update(1 / 60)
      expect(input.asking).toBe(false)
      pads = [pro('8BitDo SN30 Pro', {})]
      input.update(1 / 60)
      pads = [pro('8BitDo SN30 Pro', { 0: true })]
      input.update(1 / 60)
      expect(input.pressed('a')).toBe(true)
      expect(input.pads[0].swapped).toBe(false)
      // Another one: the player taps the card instead (no A to press). It is read as it reports, unremembered.
      pads = [pro('Joy-Con (L/R)', { 5: true })]
      input.update(1 / 60)
      expect(input.asking).toBe(true)
      document.querySelector('[role="dialog"]').dispatchEvent(new Event('pointerdown'))
      expect(input.asking).toBe(false)
      pads = [pro('Joy-Con (L/R)', { 0: true })]
      input.update(1 / 60)
      expect(input.held('a')).toBe(true)
      expect(JSON.parse(localStorage.getItem(`${brand.slug}-pads-v1`))).toEqual({ '8BitDo SN30 Pro': 'keep' })
    } finally {
      pads = []
      input.update(1 / 60)
    }
  })

  it('setFaceButtons swaps A with B and X with Y on every controller, or on none, and never asks then', () => {
    localStorage.clear()
    try {
      input.setFaceButtons('on')
      expect(input.faceButtons).toBe('on')
      pads = [pad({ 0: true, 2: true })]
      input.update(1 / 60)
      expect(input.held('b')).toBe(true)
      expect(input.held('y')).toBe(true)
      expect(input.held('a')).toBe(false)
      // Start, the bumpers and the d-pad never move.
      pads = [pad({ 9: true, 4: true, 12: true })]
      input.update(1 / 60)
      expect(['start', 'lb', 'up'].every((b) => input.held(b))).toBe(true)
      input.setFaceButtons('off')
      pads = [{ ...pad({ 1: true }), id: 'Pro Controller' }]
      input.update(1 / 60)
      expect(input.asking).toBe(false)
      expect(input.held('b')).toBe(true)
      expect(() => input.setFaceButtons('sideways')).toThrow(/auto.*on.*off/)
    } finally {
      input.setFaceButtons('auto')
      pads = []
      input.update(1 / 60)
    }
  })

  it('inject adds an on-screen stick and buttons to the frame, with pressed and released', () => {
    let presses = 0
    const off = input.onAnyPress(() => presses++)
    press('KeyD')
    input.update(1 / 60)
    input.inject({ x: 0, y: 1, buttons: ['a'] })
    expect(input.x).toBeCloseTo(Math.SQRT1_2) // right from the key plus down from the stick, on the unit circle
    expect(input.y).toBeCloseTo(Math.SQRT1_2)
    expect(input.held('a')).toBe(true)
    expect(input.pressed('a')).toBe(true)
    release('KeyD')
    input.update(1 / 60)
    input.inject({ buttons: ['a'] })
    expect(input.pressed('a')).toBe(false)
    expect(input.held('a')).toBe(true)
    input.update(1 / 60)
    expect(input.released('a')).toBe(true)
    expect(input.x).toBe(0)
    expect(presses).toBeGreaterThanOrEqual(2) // the key and the injected button
    off()
  })

  it('pauses when the page is hidden or frozen (a phone locks its screen)', async () => {
    let paused = 0
    const off = input.onPause(() => paused++)
    window.dispatchEvent(new Event('pagehide'))
    document.dispatchEvent(new Event('freeze'))
    await new Promise((r) => setTimeout(r, 20))
    expect(paused).toBe(1) // both arrive together: one pause
    off()
    comeBack()
  })

  it('a blur and a quick focus give a pause, then a resume, and no pause after it', async () => {
    const { events, off } = listen(input)
    window.dispatchEvent(new Event('blur'))
    window.dispatchEvent(new Event('focus'))
    await settle()
    expect(events).toEqual(['pause', 'resume'])
    off()
  })

  it('hidden then visible again before any timer runs gives a pause, then a resume, and stays resumed', async () => {
    const { events, off } = listen(input)
    setHidden(true)
    document.dispatchEvent(new Event('visibilitychange'))
    setHidden(false)
    document.dispatchEvent(new Event('visibilitychange'))
    await settle()
    expect(events).toEqual(['pause', 'resume'])
    off()
  })

  it('a blur and a hidden page that arrive together pause once', async () => {
    const { events, off } = listen(input)
    window.dispatchEvent(new Event('blur'))
    setHidden(true)
    document.dispatchEvent(new Event('visibilitychange'))
    await settle()
    expect(events).toEqual(['pause'])
    off()
    comeBack()
  })

  it('a page restored from the back/forward cache resumes, and no pause fires after it', async () => {
    const { events, off } = listen(input)
    window.dispatchEvent(new Event('pagehide'))
    document.dispatchEvent(new Event('freeze'))
    window.dispatchEvent(Object.assign(new Event('pageshow'), { persisted: true }))
    await settle()
    expect(events).toEqual(['pause', 'resume'])
    // A page frozen and then resumed in place (Page Lifecycle) comes back the same way.
    document.dispatchEvent(new Event('freeze'))
    document.dispatchEvent(new Event('resume'))
    await settle()
    expect(events).toEqual(['pause', 'resume', 'pause', 'resume'])
    off()
  })

  it('maps pointer events through the canvas and switches to mouse or touch', () => {
    const canvas = document.createElement('canvas')
    canvas.getBoundingClientRect = () => ({ left: 100, top: 50, width: 640, height: 400 })
    document.body.appendChild(canvas)
    input.attach(canvas, 1280, 800)
    input.attach(canvas, 1280, 800) // idempotent
    const pointer = (type, extra) => window.dispatchEvent(Object.assign(new Event(type, { bubbles: true }), { pointerId: 1, isPrimary: true, button: 0, pointerType: 'mouse', clientX: 420, clientY: 250, ...extra }))
    pointer('pointermove', { movementX: 3 })
    expect(input.mode).toBe('mouse')
    expect(input.pointer.x).toBe(640)
    expect(input.pointer.y).toBe(400)
    pointer('pointerdown', { pointerType: 'touch', pointerId: 7 })
    pointer('pointerup', { pointerType: 'touch', pointerId: 7 })
    input.update(1 / 60)
    expect(input.mode).toBe('touch')
    expect(input.pointer.pressed).toBe(true)
    expect(input.pointer.released).toBe(true)
    expect(input.label('a')).toBe('Tap')
    expect(input.label('menu')).toBe('≡')
    expect(input.stickLabel()).toBe('Drag')
    pointer('pointerdown', { button: 2 })
    input.update(1 / 60)
    expect(input.pressed('b')).toBe(true)
    input.mode = 'keyboard'
  })
})

describe('input inside the launcher', () => {
  it('takes the launcher\'s input mode and pause events', async () => {
    let pauseCb
    globalThis[brand.slug] = { version: '1', gamingMode: true, inputMode: 'gamepad', onPause: (cb) => (pauseCb = cb), onResume: () => {} }
    const { input } = await load('input.js', 'launcher')
    expect(input.mode).toBe('gamepad')
    expect(input.gamingMode).toBe(true)
    let paused = 0
    input.onPause(() => paused++)
    pauseCb()
    expect(paused).toBe(1)
    expect(input.paused).toBe(true)
    await new Promise((r) => setTimeout(r, 60))
    window.dispatchEvent(new CustomEvent(`${brand.slug}:pause`))
    expect(paused).toBe(2)
    window.dispatchEvent(new CustomEvent(`${brand.slug}:resume`))
    expect(input.paused).toBe(false)
    delete globalThis[brand.slug]
  })

  it('a key, tap or controller press that reaches the game ends a launcher pause whose resume never came; a phone press does not', async () => {
    const { input } = await load('input.js', 'launcher')
    const { events, off } = listen(input)
    pads = [pad()]
    input.update(1 / 60)
    window.dispatchEvent(new CustomEvent(`${brand.slug}:pause`))
    expect(input.paused).toBe(true)
    // While its menu is open the launcher hides the controllers from the game: nothing reaches it.
    pads = []
    input.update(1 / 60)
    expect(input.paused).toBe(true)
    // A phone pad reaches the game past the menu, so its press says nothing about the menu.
    let phoneHeld = false
    const phone = input.addPad(() => ({ connected: true, held: phoneHeld ? ['a'] : [] }))
    phoneHeld = true
    input.update(1 / 60)
    expect(input.paused).toBe(true)
    input.removePad(phone)
    // The menu has closed and its resume was lost: the controller is back, and its press ends the pause.
    pads = [pad()]
    input.update(1 / 60)
    expect(input.paused).toBe(true)
    pads = [pad({ 0: true })]
    input.update(1 / 60)
    expect(input.paused).toBe(false)
    pads = [pad()]
    input.update(1 / 60)
    const resumes = () => events.filter((e) => e === 'resume').length
    expect(resumes()).toBe(1)
    // The menu swallows keys and taps too, so one that gets through ends a pause the same way.
    window.dispatchEvent(new CustomEvent(`${brand.slug}:pause`))
    press('KeyX')
    release('KeyX')
    expect(input.paused).toBe(false)
    window.dispatchEvent(new CustomEvent(`${brand.slug}:pause`))
    window.dispatchEvent(Object.assign(new Event('pointerdown', { bubbles: true }), { pointerId: 1, isPrimary: true, button: 0, pointerType: 'touch' }))
    expect(input.paused).toBe(false)
    expect(resumes()).toBe(3)
    // A key while nothing holds the game paused is just a key.
    press('KeyX')
    release('KeyX')
    expect(resumes()).toBe(3)
    off()
    pads = []
  })
})

/** Records what a gain is set to, at once or as a target. */
class FakeParam {
  constructor(value) {
    this.value = value
  }
  setTargetAtTime(value) {
    this.value = value
  }
}
/** An AudioContext that starts suspended, as a browser's does before a gesture. */
class FakeAudioContext extends EventTarget {
  constructor() {
    super()
    this.state = 'suspended'
    this.currentTime = 0
    this.destination = {}
    this.sampleRate = 48000
    /** Calls to resume(), and whether the browser lets one start the sound. */
    this.resumes = 0
    this.allowed = true
    FakeAudioContext.last = this
  }
  createGain() {
    return { gain: new FakeParam(1), connect: (node) => node }
  }
  resume() {
    this.resumes++
    if (this.allowed) this.setState('running')
    return Promise.resolve()
  }
  /** The browser changes the state (suspends it, or iOS interrupts it for a call). */
  setState(state) {
    if (state === this.state) return
    this.state = state
    this.dispatchEvent(new Event('statechange'))
  }
}

describe('audio', async () => {
  globalThis.AudioContext = FakeAudioContext
  const { input } = await load('input.js')
  const { createAudio } = await load('audio.js')
  const fresh = () => {
    const audio = createAudio()
    return { audio, ctx: FakeAudioContext.last, master: audio.buses.master.gain }
  }
  beforeEach(comeBack)

  it('unmutes after a blur and a quick focus, whatever order the timers run in', async () => {
    const { audio, master } = fresh()
    await audio.unlock()
    window.dispatchEvent(new Event('blur'))
    window.dispatchEvent(new Event('focus'))
    await settle()
    expect(master.value).toBe(audio.volume('master'))
    // A tab hidden and shown again before a throttled timer runs.
    setHidden(true)
    document.dispatchEvent(new Event('visibilitychange'))
    setHidden(false)
    document.dispatchEvent(new Event('visibilitychange'))
    await settle()
    expect(master.value).toBe(audio.volume('master'))
  })

  it('mutes while hidden and comes back when the page does', () => {
    const { audio, master } = fresh()
    setHidden(true)
    document.dispatchEvent(new Event('visibilitychange'))
    expect(master.value).toBe(0)
    comeBack()
    expect(master.value).toBe(audio.volume('master'))
  })

  it('brings back a context the browser suspended or interrupted after the first unlock, but not while hidden', () => {
    const { ctx } = fresh()
    press('Space')
    release('Space')
    expect(ctx.state).toBe('running')
    // iOS interrupts for a call; Chrome suspends when the output device changes.
    ctx.resumes = 0
    ctx.setState('interrupted')
    expect(ctx.resumes).toBe(1)
    expect(ctx.state).toBe('running')
    ctx.allowed = false
    ctx.setState('suspended')
    expect(ctx.resumes).toBe(2)
    expect(ctx.state).toBe('suspended')
    // No gesture needed: the page coming back tries again, which a controller player relies on.
    ctx.allowed = true
    window.dispatchEvent(new Event('focus'))
    expect(ctx.state).toBe('running')
    ctx.allowed = false
    ctx.setState('suspended')
    setHidden(true)
    const before = ctx.resumes
    document.dispatchEvent(new Event('visibilitychange'))
    window.dispatchEvent(new Event('pageshow'))
    expect(ctx.resumes).toBe(before)
    ctx.allowed = true
    setHidden(false)
    document.dispatchEvent(new Event('visibilitychange'))
    expect(ctx.state).toBe('running')
    ctx.allowed = false
    ctx.setState('suspended')
    ctx.allowed = true
    window.dispatchEvent(Object.assign(new Event('pageshow'), { persisted: true }))
    expect(ctx.state).toBe('running')
  })

  it('tries nothing before the first unlock but a gesture, so a browser that blocks autoplay logs nothing', () => {
    const { ctx } = fresh()
    window.dispatchEvent(new Event('focus'))
    document.dispatchEvent(new Event('visibilitychange'))
    window.dispatchEvent(new Event('pageshow'))
    expect(ctx.resumes).toBe(0)
    pads = [pad({ 0: true })]
    input.update(1 / 60)
    pads = []
    input.update(1 / 60)
    expect(ctx.resumes).toBe(1) // a controller press: tried, as before
  })

  it('unlocks on touchend and click, which iOS needs', () => {
    for (const type of ['touchend', 'click']) {
      const { ctx } = fresh()
      window.dispatchEvent(new Event(type, { bubbles: true }))
      expect(ctx.state).toBe('running')
    }
  })

  it('unmutes on a key once the launcher pause it never heard the end of is over', () => {
    const { audio, master } = fresh()
    window.dispatchEvent(new CustomEvent(`${brand.slug}:pause`))
    expect(master.value).toBe(0)
    window.dispatchEvent(new Event('focus'))
    expect(master.value).toBe(0) // the launcher's menu may still be open
    press('KeyX')
    release('KeyX')
    expect(master.value).toBe(audio.volume('master'))
  })
})

/** A stand-in for input.js: pressed buttons and nav steps for one frame. */
const fakeInput = (pressed = [], extra = {}) => ({
  navX: 0,
  navY: 0,
  mode: 'keyboard',
  pointer: { active: false },
  pressed: (b) => pressed.includes(b),
  held: () => false,
  ...extra
})

describe('menu', async () => {
  const { createMenu } = await load('menu.js')

  it('navigates, chooses and goes back on b or menu', () => {
    const menu = createMenu([
      { id: 'play', label: 'Play' },
      { id: 'settings', label: 'Settings' }
    ])
    expect(menu.update(fakeInput([], { navY: 1 }))).toBeNull()
    expect(menu.selected.id).toBe('settings')
    expect(menu.update(fakeInput(['a']))).toBe('settings')
    expect(menu.update(fakeInput([], { navY: 1 }))).toBeNull() // wraps
    expect(menu.selected.id).toBe('play')
    expect(menu.update(fakeInput(['b']))).toBe('back')
    expect(menu.update(fakeInput(['menu']))).toBe('back')
  })

  it('changes range, toggle and choice items with left/right and reports values', () => {
    const changes = []
    const menu = createMenu([
      { id: 'vol', label: 'Volume', type: 'range', value: 0.8, min: 0, max: 1, step: 0.1, format: (v) => `${Math.round(v * 100)}%`, onChange: (v) => changes.push(v) },
      { id: 'shake', label: 'Shake', type: 'toggle', value: false },
      { id: 'size', label: 'Size', type: 'choice', value: 1, options: [{ value: 1, label: 'Normal' }, { value: 1.5, label: 'Large' }] }
    ])
    expect(menu.update(fakeInput([], { navX: 1 }))).toBeNull()
    expect(menu.value('vol')).toBeCloseTo(0.9)
    menu.update(fakeInput([], { navX: 1 }))
    menu.update(fakeInput([], { navX: 1 }))
    expect(menu.value('vol')).toBe(1) // clamped
    expect(changes).toEqual([0.9, 1])
    expect(menu.display(menu.items[0])).toBe('100%')
    expect(menu.update(fakeInput(['a']))).toBeNull() // a does nothing on a range
    menu.select('shake')
    menu.update(fakeInput(['a']))
    expect(menu.value('shake')).toBe(true)
    menu.update(fakeInput(['lb']))
    expect(menu.value('shake')).toBe(false)
    menu.select('size')
    menu.update(fakeInput([], { navX: -1 }))
    expect(menu.value('size')).toBe(1.5)
    expect(menu.display(menu.items[2])).toBe('Large')
  })

  it('moves with place() so it stays centred on a screen that changes shape, Quit to library included', () => {
    globalThis[brand.slug] = { quit: () => {} }
    const menu = createMenu([{ id: 'play', label: 'Play' }, { id: 'settings', label: 'Settings' }], { x: 640, y: 420 })
    delete globalThis[brand.slug]
    const top = menu.rect(0)
    // A 1280×800 space grown to 1422×800 on a 16:9 TV: same rows, centred on the new middle.
    menu.place({ x: 711, y: 420 })
    expect(menu.rect(0)).toEqual({ ...top, x: top.x + 71 })
    menu.place({ y: 460 })
    expect(menu.rect(0).y).toBe(top.y + 40)
  })

  /** A side rail of five rows beside a page of four cards, two to a row: the rail reaches lower than the cards. */
  const railAndCards = (extra = {}) => {
    const items = [...['home', 'shop', 'team', 'news', 'quit'].map((id) => ({ id, label: id })), ...['c1', 'c2', 'c3', 'c4'].map((id) => ({ id, label: id }))]
    const menu = createMenu(items)
    const look = {
      nav: 'grid',
      rect: (i) => (i < 5 ? { x: 100, y: 100 + i * 80, w: 200, h: 60 } : { x: 400 + ((i - 5) % 2) * 300, y: 100 + Math.floor((i - 5) / 2) * 200, w: 260, h: 160 }),
      draw() {},
      ...extra
    }
    menu.place({ look })
    return menu
  }
  const lanes = { lane: (i) => (i < 5 ? 'rail' : 'cards') }

  it('a look with lanes keeps up and down in the lane, and lets left and right cross', () => {
    const menu = railAndCards(lanes)
    menu.select('c4')
    menu.update(fakeInput([], { navY: 1 }))
    expect(menu.selected.id).toBe('c2') // wraps to the top of its own column, not into the rail
    menu.update(fakeInput([], { navY: 1 }))
    expect(menu.selected.id).toBe('c4')
    menu.select('c3')
    menu.update(fakeInput([], { navX: -1 }))
    expect(menu.selected.id).toBe('news') // left crosses into the rail, to the nearest row
    menu.update(fakeInput([], { navY: 1 }))
    expect(menu.selected.id).toBe('quit')
    menu.update(fakeInput([], { navY: 1 }))
    expect(menu.selected.id).toBe('home') // and the rail wraps inside itself
    menu.update(fakeInput([], { navX: 1 }))
    expect(menu.selected.id).toBe('c1') // right crosses back to the cards
    menu.update(fakeInput([], { navX: 1 }))
    expect(menu.selected.id).toBe('c2') // and still moves along the cards
  })

  it('a look without lanes goes to the nearest item as before, the rail included', () => {
    const menu = railAndCards()
    menu.select('c4')
    menu.update(fakeInput([], { navY: 1 }))
    expect(menu.selected.id).toBe('quit')
  })

  /** A rail item that stays put beside six rows that scroll inside a 300-tall area under a header. */
  const scrolling = () => {
    const scrolls = []
    let scroll = 0
    const area = { x: 400, y: 100, w: 600, h: 300 }
    const menu = createMenu([{ id: 'rail', label: 'Rail' }, ...[0, 1, 2, 3, 4, 5].map((n) => ({ id: `row${n}`, label: `Row ${n}` }))])
    menu.place({
      look: {
        nav: 'grid',
        lane: (i) => (i ? 'rows' : 'rail'),
        rect: (i) => (i ? { x: 400, y: 100 + (i - 1) * 100 - scroll, w: 600, h: 100 } : { x: 100, y: 450, w: 200, h: 60 }),
        clip: (i) => (i ? area : null),
        scrollBy: (dx, dy, i) => {
          scrolls.push([dx, dy, menu.items[i].id])
          scroll += dy
        },
        draw() {}
      }
    })
    return { menu, scrolls }
  }
  const tapAt = (x, y, mode = 'touch') => fakeInput([], { mode, pointer: { active: true, x, y, pressed: false, released: true } })

  it('an item scrolled out of its area takes no click or tap, and focusing it scrolls it into view', () => {
    const { menu, scrolls } = scrolling()
    menu.select('row0')
    // Row 3 sits under the foot (y 400–500, the area ends at 400): a tap or a click there does nothing.
    expect(menu.update(tapAt(700, 450))).toBeNull()
    expect(menu.update(tapAt(700, 450, 'mouse'))).toBeNull()
    expect(menu.selected.id).toBe('row0')
    expect(menu.hovered).toBe(-1)
    // The arrows reach it: rows still in view scroll nothing, the first one out of view scrolls by a row.
    menu.update(fakeInput([], { navY: 1 }))
    menu.update(fakeInput([], { navY: 1 }))
    expect(scrolls).toEqual([])
    menu.update(fakeInput([], { navY: 1 }))
    expect(menu.selected.id).toBe('row3')
    expect(scrolls).toEqual([[0, 100, 'row3']])
    // Now it is in view, the same tap chooses it; row 0 has gone under the header and takes none.
    expect(menu.update(tapAt(700, 350))).toBe('row3')
    expect(menu.update(tapAt(700, 50))).toBeNull()
    expect(menu.selected.id).toBe('row3')
    // Wrapping from the last row to the first scrolls back to the top; menu.select scrolls too.
    menu.select('row5')
    menu.update(fakeInput([], { navY: 1 }))
    expect(menu.selected.id).toBe('row0')
    expect(scrolls).toEqual([[0, 100, 'row3'], [0, 200, 'row5'], [0, -300, 'row0']])
    // An item with no area of its own (the rail) is picked wherever it sits, and scrolls nothing.
    expect(menu.update(tapAt(200, 480))).toBe('rail')
    expect(scrolls).toHaveLength(3)
  })

  it('tapping the left or right half of a value row changes it; tapping an action chooses it', () => {
    const menu = createMenu([
      { id: 'vol', label: 'Volume', type: 'range', value: 0.5, min: 0, max: 1, step: 0.1 },
      { id: 'back', label: 'Back' }
    ])
    const tap = (x, y) => fakeInput([], { mode: 'touch', pointer: { active: true, x, y, pressed: false, released: true } })
    expect(menu.update(tap(500, 450))).toBeNull()
    expect(menu.value('vol')).toBeCloseTo(0.4)
    expect(menu.update(tap(800, 450))).toBeNull()
    expect(menu.value('vol')).toBeCloseTo(0.5)
    expect(menu.update(tap(640, 530))).toBe('back')
  })

  it('adds "Quit to library" to a pause menu only inside the launcher, and quits through it', async () => {
    const pause = () => [
      { id: 'resume', label: 'Resume' },
      { id: 'title', label: 'Quit to title' }
    ]
    expect(createMenu(pause()).items.map((i) => i.id)).toEqual(['resume', 'title'])

    let quits = 0
    globalThis[brand.slug] = { quit: () => quits++ }
    const inside = await load('menu.js', 'launcher')
    const menu = inside.createMenu(pause(), { y: 300 })
    expect(menu.items.map((i) => i.label)).toEqual(['Resume', 'Quit to title', 'Quit to library'])
    expect(menu.rect(0).y).toBe(261) // half a row up, still centred
    menu.select(inside.QUIT_TO_LIBRARY)
    expect(menu.update(fakeInput(['a']))).toBeNull() // the game never sees it
    expect(quits).toBe(1)
    // A title menu (it has 'play') gets it too, so a game's first screen has a way out.
    expect(inside.createMenu([{ id: 'play', label: 'Play' }]).items.map((i) => i.label)).toEqual(['Play', 'Quit to library'])
    // Not on other menus, unless asked; and a pause menu can opt out.
    expect(inside.createMenu([{ id: 'again', label: 'Again' }]).items).toHaveLength(1)
    expect(inside.createMenu([{ id: 'go', label: 'Go' }], { quitToLibrary: true }).items).toHaveLength(2)
    expect(inside.createMenu(pause(), { quitToLibrary: false }).items).toHaveLength(2)
    delete globalThis[brand.slug]
  })
})

describe('menu, the console look', async () => {
  const { createMenu } = await load('menu.js')
  const items = () => [
    { id: 'play', label: 'Play', description: 'Thirty seconds on the clock.', chips: ['60 SEC'] },
    { id: 'levels', label: 'Choose a level', description: 'Pick up where you left off.' },
    { id: 'settings', label: 'Settings', secondary: true },
    { id: 'credits', label: 'Credits', secondary: true }
  ]
  const rowsWhenFocusedOn = (menu, id) => {
    menu.select(id)
    return menu.items.map((_, i) => menu.rect(i))
  }

  it('keeps every row where it is when the focus moves', () => {
    const menu = createMenu(items(), { style: 'console', x: 96, y: 300 })
    const first = rowsWhenFocusedOn(menu, 'play')
    for (const id of ['levels', 'settings', 'credits']) expect(rowsWhenFocusedOn(menu, id)).toEqual(first)
  })

  it('is the same height whichever row is focused', () => {
    const menu = createMenu(items(), { style: 'console', x: 96, y: 300 })
    menu.select('play')
    const height = menu.height
    for (const id of ['levels', 'settings', 'credits']) {
      menu.select(id)
      expect(menu.height).toBe(height)
    }
  })

  it('keeps a place under the rows for the focused row to say more, and none when no row has more to say', () => {
    const menu = createMenu(items(), { style: 'console', x: 96, y: 300 })
    const last = menu.rect(menu.items.length - 1)
    expect(menu.detailRect().y).toBeGreaterThanOrEqual(last.y + last.h)
    expect(menu.detailRect().h).toBeGreaterThan(0)
    const plain = createMenu([{ id: 'resume', label: 'Resume' }, { id: 'title', label: 'Quit to title' }], { style: 'console', quitToLibrary: false })
    expect(plain.detailRect().h).toBe(0)
  })
})

describe('save', async () => {
  const { createSave, createSettings, SETTINGS_DEFAULTS } = await load('save.js')
  beforeEach(() => localStorage.clear())

  it('keys by id and version, survives bad data, and migrates older versions', () => {
    const s1 = createSave('demo', 1, { best: 0 })
    expect(s1.key).toBe('demo-save-v1')
    s1.data.best = 7
    expect(s1.save()).toBe(true)
    localStorage.setItem('demo-save-v2', '{not json')
    const broken = createSave('demo', 2, { best: 0, runs: 0 })
    expect(broken.data).toEqual({ best: 7, runs: 0 }) // falls back to v1 without a migrate hook
    localStorage.removeItem('demo-save-v2')
    const s2 = createSave('demo', 2, { best: 0, runs: 0 }, (old, v) => ({ best: old.best * 10, runs: v }))
    expect(s2.migrated).toBe(true)
    expect(s2.data).toEqual({ best: 70, runs: 1 })
    s2.reset()
    expect(s2.data).toEqual({ best: 0, runs: 0 })
  })

  it('settings share the save shape, with the standard defaults', () => {
    const settings = createSettings('demo', { hard: false })
    expect(settings.key).toBe('demo-settings-v1')
    expect(settings.data).toEqual({ ...SETTINGS_DEFAULTS, hard: false })
    expect(SETTINGS_DEFAULTS).toEqual({ master: 1, music: 0.8, sfx: 1, reducedShake: false, textScale: 1, quality: 'high' })
    expect(typeof settings.load).toBe('function')
    expect(typeof settings.save).toBe('function')
    expect(typeof settings.reset).toBe('function')
    settings.data.music = 0.3
    settings.save()
    expect(createSettings('demo').data.music).toBe(0.3)
  })

  /** Run with the launcher's or the app's device hint in place, as a game started there sees it. */
  const onDevice = (device, run) => {
    globalThis[brand.slug] = { device }
    try {
      return run()
    } finally {
      delete globalThis[brand.slug]
    }
  }
  const tv = { kind: 'tv', performance: 'low' }

  it('graphics quality defaults to low on a low-performance device and to high everywhere else', () => {
    expect(createSettings('demo').data.quality).toBe('high') // no launcher, no hint
    expect(onDevice(tv, () => createSettings('demo').data.quality)).toBe('low')
    expect(onDevice({ kind: 'handheld', performance: 'low' }, () => createSettings('demo').data.quality)).toBe('low') // measured slow
    expect(onDevice({ kind: 'desktop', performance: 'normal' }, () => createSettings('demo').data.quality)).toBe('high')
    expect(onDevice(undefined, () => createSettings('demo').data.quality)).toBe('high') // a launcher from before the hint
  })

  it('a graphics quality the player picked is saved and survives a change of device hint', () => {
    // Picked on a TV: it stays when the same device stops being called slow.
    onDevice(tv, () => {
      const settings = createSettings('demo')
      settings.data.quality = 'high'
      settings.save()
      expect(createSettings('demo').data.quality).toBe('high')
    })
    expect(createSettings('demo').data.quality).toBe('high')
    // Picked without a hint: it stays when the device is later called slow.
    const settings = createSettings('other')
    settings.data.quality = 'medium'
    settings.save()
    expect(onDevice(tv, () => createSettings('other').data.quality)).toBe('medium')
    // Picked away from the default and back again: still the player's choice.
    onDevice(tv, () => {
      const again = createSettings('other')
      again.data.quality = 'low'
      again.save()
    })
    expect(createSettings('other').data.quality).toBe('low')
  })

  it('a default nobody picked is never saved, so it follows the device hint when the hint changes', () => {
    const settings = createSettings('demo')
    settings.data.music = 0.3
    settings.save() // audio.js saves on every volume change; the game saves on pause
    expect(JSON.parse(localStorage.getItem('demo-settings-v1'))).not.toHaveProperty('quality')
    expect(onDevice(tv, () => createSettings('demo').data)).toMatchObject({ quality: 'low', music: 0.3 })
    onDevice(tv, () => createSettings('demo').save())
    expect(createSettings('demo').data.quality).toBe('high')
    // reset() forgets a choice too.
    settings.data.quality = 'medium'
    settings.save()
    settings.reset()
    settings.save()
    expect(onDevice(tv, () => createSettings('demo').data.quality)).toBe('low')
  })

  it("a game's own default quality holds on a normal device, and a low-performance device still starts on low", () => {
    expect(createSettings('demo', { quality: 'medium' }).data.quality).toBe('medium')
    expect(onDevice(tv, () => createSettings('demo', { quality: 'medium' }).data.quality)).toBe('low')
    // A game that already kept something else under the same name keeps it.
    expect(onDevice(tv, () => createSettings('demo', { quality: 2 }).data.quality)).toBe(2)
  })
})

describe('settings screen', async () => {
  const { createSettings } = await load('save.js')
  const { createSettingsScreen } = await load('settings.js')

  it('builds on menu v2, writes the settings and returns back', () => {
    localStorage.clear()
    const settings = createSettings('demo')
    const calls = []
    const audio = { setVolume: (bus, v) => calls.push([bus, v]), tone: () => {} }
    const screen = createSettingsScreen({ settings, audio, extra: [{ id: 'hard', label: 'Hard mode', type: 'toggle', value: false }] })
    expect(screen.menu.items.map((i) => i.id)).toEqual(['master', 'music', 'sfx', 'reducedShake', 'textScale', 'quality', 'hard', 'back'])
    expect(screen.update(fakeInput([], { navX: -1 }))).toBeNull()
    expect(settings.data.master).toBeCloseTo(0.9)
    expect(calls).toEqual([['master', 0.9]])
    screen.menu.select('hard')
    screen.update(fakeInput(['a']))
    expect(settings.data.hard).toBe(true)
    expect(screen.update(fakeInput(['b']))).toBe('back')
    expect(JSON.parse(localStorage.getItem('demo-settings-v1')).hard).toBe(true)
  })

  it('shows Graphics with Low, Medium and High, starting on what the device asks for, and saves what the player picks', () => {
    localStorage.clear()
    const open = () => {
      const settings = createSettings('demo')
      const screen = createSettingsScreen({ settings })
      return { settings, screen, row: screen.menu.items.find((i) => i.id === 'quality') }
    }
    const first = open()
    expect(first.row.label).toBe('Graphics')
    expect(first.row.options.map((o) => o.label)).toEqual(['Low', 'Medium', 'High'])
    expect(first.screen.menu.display(first.row)).toBe('High')

    globalThis[brand.slug] = { device: { kind: 'tv', performance: 'low' } }
    try {
      const tv = open()
      expect(tv.screen.menu.display(tv.row)).toBe('Low')
      tv.screen.menu.select('quality')
      tv.screen.update(fakeInput([], { navX: 1 }))
      expect(tv.settings.data.quality).toBe('medium')
      expect(tv.screen.update(fakeInput(['b']))).toBe('back')
      expect(JSON.parse(localStorage.getItem('demo-settings-v1')).quality).toBe('medium')
    } finally {
      delete globalThis[brand.slug]
    }
    const later = open()
    expect(later.screen.menu.display(later.row)).toBe('Medium')
  })

  it('with input, adds Swap A/B and X/Y (Auto, Off, On) to the controller rows, applies the saved choice and saves a new one', () => {
    localStorage.clear()
    const calls = []
    const fakeIn = { setFaceButtons: (v) => calls.push(v) }
    localStorage.setItem('demo-settings-v1', JSON.stringify({ faceButtons: 'on' }))
    const settings = createSettings('demo')
    const screen = createSettingsScreen({ settings, input: fakeIn })
    expect(calls).toEqual(['on'])
    const row = screen.menu.items.find((i) => i.id === 'faceButtons')
    expect(row.label).toBe('Swap A/B and X/Y')
    expect(row.options.map((o) => o.label)).toEqual(['Auto', 'Off', 'On'])
    screen.menu.select('faceButtons')
    screen.update(fakeInput([], { navX: -1 }))
    expect(settings.data.faceButtons).toBe('off')
    expect(calls).toEqual(['on', 'off'])
    expect(screen.update(fakeInput(['b']))).toBe('back')
    expect(JSON.parse(localStorage.getItem('demo-settings-v1')).faceButtons).toBe('off')
    // Without input, the screen has no such row (a game with no controller support).
    expect(createSettingsScreen({ settings }).menu.items.some((i) => i.id === 'faceButtons')).toBe(false)
  })

  it("a game's own item with the id quality takes the place of the Graphics row", () => {
    localStorage.clear()
    const settings = createSettings('demo')
    const own = { id: 'quality', label: 'Detail', type: 'choice', value: 'high', options: [{ value: 'low', label: 'Fast' }, { value: 'high', label: 'Pretty' }] }
    const screen = createSettingsScreen({ settings, extra: [own, { id: 'hard', label: 'Hard mode', type: 'toggle', value: false }] })
    expect(screen.menu.items.map((i) => i.id)).toEqual(['master', 'music', 'sfx', 'reducedShake', 'textScale', 'quality', 'hard', 'back'])
    const row = screen.menu.items.find((i) => i.id === 'quality')
    expect(row.label).toBe('Detail')
    expect(screen.menu.display(row)).toBe('Pretty')
    screen.menu.select('quality')
    screen.update(fakeInput(['a']))
    expect(settings.data.quality).toBe('low')
  })

  describe("a look of the game's own", () => {
    const EXTRA = () => [
      { id: 'hard', label: 'Hard mode', type: 'toggle', value: false },
      { id: 'credits', label: 'Credits', section: 'About' }
    ]
    /** A trivial look: two columns of tiles, drawn by the game. */
    const tiles = () => {
      const drawn = []
      return {
        drawn,
        look: {
          rect: (i, box) => ({ x: box.x + (i % 2) * 320, y: box.y + Math.floor(i / 2) * 90, w: 300, h: 80 }),
          draw: (ctx, d) => drawn.push(d)
        }
      }
    }
    /** Open Settings (built-in look, or the game's), counting what each change does. */
    const open = (look) => {
      localStorage.clear()
      const settings = createSettings('demo')
      const volumes = []
      let saves = 0
      const save = settings.save
      settings.save = () => {
        saves++
        return save.call(settings)
      }
      const audio = { setVolume: (bus, v) => volumes.push([bus, v]), tone: () => {} }
      const screen = createSettingsScreen({ settings, audio, extra: EXTRA(), look })
      return { settings, screen, volumes, saves: () => saves }
    }
    /** The same presses on every setting, picked by id, then the extra action and Back. */
    const playThrough = ({ screen }) => {
      const results = []
      for (const id of ['master', 'music', 'sfx', 'reducedShake', 'textScale', 'quality', 'hard']) {
        screen.menu.select(id)
        expect(screen.menu.selected.id).toBe(id)
        results.push(screen.update(fakeInput([], { navX: -1 })))
        results.push(screen.update(fakeInput([], { navX: -1 })))
        results.push(screen.update(fakeInput(['a'])))
      }
      screen.menu.select('credits')
      results.push(screen.update(fakeInput(['a'])))
      results.push(screen.update(fakeInput(['b'])))
      return results
    }

    it('saves and applies every setting exactly as the built-in look does', () => {
      const untouched = { ...open().settings.data, hard: false }
      const builtIn = open()
      const builtInResults = playThrough(builtIn)
      const stored = localStorage.getItem('demo-settings-v1')
      const own = open(tiles().look)
      const ownResults = playThrough(own)

      expect(ownResults).toEqual(builtInResults)
      expect(ownResults.slice(-2)).toEqual(['credits', 'back'])
      expect(own.settings.data).toEqual(builtIn.settings.data)
      expect(own.volumes).toEqual(builtIn.volumes)
      expect(own.volumes.length).toBeGreaterThan(0)
      expect(own.saves()).toBe(builtIn.saves())
      expect(own.saves()).toBe(1)
      expect(localStorage.getItem('demo-settings-v1')).toBe(stored)
      // Something did change on every row, so the comparison isn't of two untouched screens.
      for (const id of ['master', 'music', 'sfx', 'reducedShake', 'textScale', 'quality', 'hard']) expect(own.settings.data[id], id).not.toEqual(untouched[id])
      expect(own.volumes.map(([bus]) => bus)).toEqual(['master', 'master', 'music', 'music', 'sfx', 'sfx'])
    })

    it('puts every row where the look says, and takes clicks there', () => {
      const { look } = tiles()
      const { screen, settings } = open(look)
      const i = screen.menu.items.findIndex((it) => it.id === 'reducedShake')
      expect(screen.menu.rect(i)).toEqual(look.rect(i, { x: 640, y: 190 }))
      const r = screen.menu.rect(i)
      screen.update(fakeInput([], { mode: 'mouse', pointer: { active: true, x: r.x + r.w - 10, y: r.y + 10, pressed: true, released: true } }))
      expect(settings.data.reducedShake).toBe(true)
      screen.place({ x: 100, y: 50 })
      expect(screen.menu.rect(0)).toEqual({ x: 100, y: 50, w: 300, h: 80 })
    })

    it('hands the look the rows in sections, the game’s own first and Back last, and draws through it', () => {
      const { look, drawn } = tiles()
      const { screen } = open(look)
      expect(screen.sections.map((s) => [s.name, s.items.map((it) => it.id)])).toEqual([
        ['Game', ['hard']],
        ['About', ['credits']],
        ['Sound', ['master', 'music', 'sfx']],
        ['Display', ['textScale', 'quality']],
        ['Accessibility', ['reducedShake']]
      ])
      expect(screen.menu.items.map((it) => it.id)).toEqual(['hard', 'credits', 'master', 'music', 'sfx', 'textScale', 'quality', 'reducedShake', 'back'])
      expect(screen.menu.items.find((it) => it.id === 'music')).toMatchObject({ section: 'Sound', description: 'The music, under the sound effects.' })
      const ui = { scale: 1, minText: 0 }
      screen.draw({}, { ui })
      expect(drawn).toHaveLength(1)
      expect(drawn[0].menu).toBe(screen.menu)
      expect(drawn[0].ui).toBe(ui)
    })
  })
})

describe('touch controls', async () => {
  const { createTouchControls } = await load('touch.js')
  /** A stand-in input: pointers by id, plus what inject() received. */
  const fake = (mode = 'touch', space = { w: 720, h: 1280 }, safe = null) => {
    const injected = []
    return {
      mode,
      x: 0,
      y: 0,
      space,
      canvas: safe ? { __fit: { safe } } : null,
      pointers: new Map(),
      inject(v) {
        injected.push(v)
      },
      injected,
      finger(id, x, y, down = true) {
        if (down) this.pointers.set(id, { id, x, y, down: true, type: 'touch' })
        else this.pointers.delete(id)
      }
    }
  }

  it('turns a finger in the left zone into a stick and fingers on the buttons into held buttons, only in touch mode', () => {
    const input = fake()
    const touch = createTouchControls(input, { buttons: ['a', 'b'] }) // the space comes from input.attach
    const a = touch.buttonAt('a')
    const b = touch.buttonAt('b')
    expect(a.r).toBeGreaterThanOrEqual(32) // a 64 px target at least
    expect(b.x).toBeGreaterThan(a.x)
    expect(b.y).toBeLessThan(a.y)
    expect(a.x + a.r).toBeLessThanOrEqual(720)

    touch.update()
    expect(touch.active).toBe(false)
    expect(input.injected.at(-1)).toEqual({ x: 0, y: 0, buttons: [] })

    input.finger(1, 150, 1000) // down in the stick zone: the base lands under the finger
    input.finger(2, a.x + 10, a.y - 10) // on A
    touch.update()
    expect(touch.active).toBe(true)
    expect(touch.owns(1)).toBe(true)
    expect(touch.stick).toMatchObject({ active: true, ox: 150, oy: 1000, x: 0, y: 0 })
    expect(touch.held('a')).toBe(true)
    expect(input.injected.at(-1)).toEqual({ x: 0, y: 0, buttons: ['a'] })

    input.finger(1, 150 + 70, 1000) // full right
    input.finger(2, b.x, b.y) // the thumb slid onto B
    touch.update()
    expect(touch.stick.x).toBeCloseTo(1)
    expect(touch.stick.y).toBeCloseTo(0)
    expect(input.injected.at(-1).buttons).toEqual(['b'])

    input.finger(1, 150 + 140, 1000) // past the rim: the base follows
    touch.update()
    expect(touch.stick.ox).toBeCloseTo(150 + 70)
    expect(touch.stick.x).toBeCloseTo(1)

    input.finger(1, 0, 0, false)
    input.finger(2, 0, 0, false)
    touch.update()
    expect(touch.active).toBe(false)
    expect(input.injected.at(-1)).toEqual({ x: 0, y: 0, buttons: [] })

    // A mouse user clicking in the stick zone is not steering, and a disabled control ignores everything.
    input.mode = 'mouse'
    input.finger(3, 150, 1000)
    touch.update()
    expect(touch.active).toBe(false)
    input.mode = 'touch'
    touch.enabled = false
    touch.update()
    expect(touch.active).toBe(false)
    expect(touch.visible).toBe(false)
  })

  it('lays out up to four buttons as a pad, clear of fit.safe, and can leave the stick out', () => {
    const insets = { top: 0, right: 0, bottom: 100, left: 0 }
    const input = fake('touch', { w: 1280, h: 720 }, insets) // fit.safe reaches it through the canvas
    const touch = createTouchControls(input, { buttons: ['a', 'b', 'x', 'y', 'lb'], stick: false })
    const ids = ['a', 'b', 'x', 'y'].map((id) => touch.buttonAt(id))
    expect(touch.buttonAt('lb')).toBeNull() // four at most
    const [a, b, x, y] = ids
    expect(y.y).toBeLessThan(a.y)
    expect(x.x).toBeLessThan(b.x)
    expect(Math.max(...ids.map((p) => p.y + p.r))).toBeLessThanOrEqual(720 - 100)
    insets.bottom = 0
    expect(touch.buttonAt('a').y).toBeGreaterThan(a.y) // insets are read live
    input.finger(1, 200, 600) // no stick: a finger in the left zone does nothing
    touch.update()
    expect(touch.active).toBe(false)
    input.finger(1, 0, 0, false)
    // Drawing only happens in touch mode, and never throws on a plain 2D context stand-in.
    const calls = []
    const ctx = new Proxy({}, { get: (_t, k) => (k === 'canvas' ? null : (...args) => calls.push(k)) , set: () => true })
    touch.draw(ctx)
    expect(calls.filter((k) => k === 'arc').length).toBe(4) // four buttons, no stick
    input.mode = 'keyboard'
    calls.length = 0
    touch.draw(ctx)
    expect(calls).toEqual([])
  })

  it('follows a space that grows with the screen (fit fill), unless the game fixed its size', () => {
    const input = fake('touch', { w: 720, h: 1280 })
    const touch = createTouchControls(input, { buttons: ['a'], stick: false })
    const before = touch.buttonAt('a').y
    input.space = { w: 720, h: 1600 } // a taller phone
    touch.update()
    expect(touch.buttonAt('a').y).toBeCloseTo(before + 320)
    const pinned = createTouchControls(fake('touch', { w: 720, h: 1280 }), { buttons: ['a'], stick: false, h: 1280 })
    const y = pinned.buttonAt('a').y
    pinned.update()
    expect(pinned.buttonAt('a').y).toBe(y)
  })
})

describe('device gate', async () => {
  const { gateFor, probeDevice, createDeviceGate } = await load('device-gate.js')
  const CONTROLLER_GAME = ['gamepad', 'keyboard', 'mouse']
  const phone = { inputs: CONTROLLER_GAME, touchOnly: true, phone: true }

  it('never stands on a PC, a Deck or a TV', () => {
    expect(gateFor({ inputs: CONTROLLER_GAME })).toBe(null)
    expect(gateFor({ inputs: CONTROLLER_GAME, portrait: true })).toBe(null)
  })

  it('asks a phone held upright to turn first, then for a controller, and lifts once one is connected', () => {
    expect(gateFor({ ...phone, portrait: true })).toBe('turn')
    expect(gateFor({ ...phone, portrait: true, pad: true })).toBe('turn')
    expect(gateFor(phone)).toBe('controller')
    expect(gateFor({ ...phone, pad: true })).toBe(null)
  })

  it('lets a keyboard or mouse lift it only for a game that lists them', () => {
    expect(gateFor({ ...phone, keys: true })).toBe(null)
    expect(gateFor({ ...phone, inputs: ['gamepad'], keys: true })).toBe('controller')
  })

  it('never asks a tablet to turn, and never asks a touch game for a controller', () => {
    expect(gateFor({ inputs: CONTROLLER_GAME, touchOnly: true, portrait: true })).toBe('controller')
    expect(gateFor({ ...phone, inputs: [...CONTROLLER_GAME, 'touch'] })).toBe(null)
    expect(gateFor({ ...phone, inputs: ['touch'], portrait: true })).toBe('turn')
    expect(gateFor({ ...phone, inputs: ['touch'], orientation: 'portrait', portrait: true })).toBe(null)
    expect(gateFor({ ...phone, orientation: 'any', portrait: true })).toBe('controller')
  })

  const browser = ({ touch = 5, fine = false, hover = false, width = 390, height = 844, pushplay } = {}) => ({
    navigator: { maxTouchPoints: touch },
    matchMedia: (q) => ({ matches: q.includes('pointer: fine') ? fine : q.includes('hover') ? hover : false }),
    screen: { width, height },
    pushplay
  })

  it("tells a phone, a tablet and a computer apart, and takes the launcher's word for the device", () => {
    expect(probeDevice(browser())).toEqual({ touchOnly: true, phone: true })
    expect(probeDevice(browser({ width: 820, height: 1180 }))).toEqual({ touchOnly: true, phone: false })
    expect(probeDevice(browser({ fine: true, hover: true, width: 1920, height: 1080 }))).toEqual({ touchOnly: false, phone: false })
    expect(probeDevice(browser({ fine: true, pushplay: { device: { kind: 'phone' } } }))).toEqual({ touchOnly: true, phone: true })
    expect(probeDevice(browser({ pushplay: { device: { kind: 'tv', performance: 'low' } } }))).toEqual({ touchOnly: false, phone: false })
  })

  it('follows the controller and the way the phone is held, and holds back the frame that lifts it', () => {
    const pads = [{ connected: false }]
    const fit = { orientation: 'portrait' }
    const fakeInput = { pads, pointer: { pressed: false }, space: { w: 1280, h: 800 } }
    const gate = createDeviceGate(fakeInput, fit, { inputs: CONTROLLER_GAME, env: browser() })
    expect(gate.update()).toBe(true)
    expect(gate.need).toBe('turn')
    fit.orientation = 'landscape'
    gate.update()
    expect(gate.need).toBe('controller')
    pads[0].connected = true
    expect(gate.update()).toBe(true) // the press that connected it doesn't reach the menu
    expect(gate.need).toBe(null)
    expect(gate.update()).toBe(false)
    pads[0].connected = false
    gate.update()
    expect(gate.need).toBe('controller')
  })

  it('needs the game\'s inputs', () => {
    expect(() => createDeviceGate({ pads: [] }, {}, {})).toThrow(/inputs/)
  })
})

describe('fit', async () => {
  const { fitCanvas } = await load('fit.js')

  it('sizes a 2D canvas to the window, keeps 1280×800 coordinates and centres it', () => {
    const canvas = document.createElement('canvas')
    const transforms = []
    canvas.getContext = () => ({ setTransform: (...args) => transforms.push(args), imageSmoothingEnabled: true })
    window.innerWidth = 1920
    window.innerHeight = 1080
    const fit = fitCanvas(canvas, { letterbox: '#123' })
    expect(fit.scale).toBe(1.35)
    expect(canvas.width).toBe(1728)
    expect(canvas.style.left).toBe('96px')
    expect(canvas.style.top).toBe('0px')
    expect(transforms.at(-1)).toEqual([1.35, 0, 0, 1.35, 0, 0])
    expect(fit.toGame(96 + 135, 540)).toEqual({ x: 100, y: 400 })
    expect(document.body.style.background).toBe('rgb(17, 34, 51)')
    // Pinned, so a canvas wider than a phone (before it is fitted) can't widen the page and zoom it out.
    expect(document.body.style.position).toBe('fixed')
    expect(document.body.style.inset).toMatch(/^0(px)?$/)
  })

  it('fits the phone spaces, reports safe-area insets in game units and asks for an orientation without throwing', () => {
    const canvas = document.createElement('canvas')
    canvas.getContext = () => ({ setTransform: () => {}, imageSmoothingEnabled: true })
    // A 390×844 phone at 3×: the 720×1280 portrait space scales by 0.5417 and fills the width.
    window.innerWidth = 390
    window.innerHeight = 844
    window.devicePixelRatio = 3
    // jsdom has no env(): stand in for the browser's safe-area insets (47 px notch, 34 px home bar).
    const realGCS = window.getComputedStyle
    window.getComputedStyle = (el) => (el.getAttribute?.('aria-hidden') === 'true' ? { getPropertyValue: (p) => ({ 'padding-top': '47px', 'padding-bottom': '34px' })[p] ?? '0px' } : realGCS(el))
    const locks = []
    Object.defineProperty(window.screen, 'orientation', { value: { lock: (o) => (locks.push(o), Promise.reject(new Error('not fullscreen'))), addEventListener: () => {} }, configurable: true })
    try {
      const fit = fitCanvas(canvas, { w: 720, h: 1280, orientation: 'portrait' })
      expect(fit.scale).toBeCloseTo(390 / 720)
      expect(fit.dpr).toBe(2) // capped by maxDpr
      expect(fit.orientation).toBe('portrait')
      expect(fit.top).toBe(Math.round((844 - 1280 * (390 / 720)) / 2))
      // The letterbox bars (about 75 px top and bottom) absorb the notch and the home bar.
      expect(fit.safe).toEqual({ top: 0, right: 0, bottom: 0, left: 0 })
      expect(fit.insets).toBe(fit.safe)
      expect(canvas.__fit).toBe(fit)
      expect(locks).toEqual(['portrait'])

      // A taller phone with no bars: the insets reach the canvas, in game units.
      window.innerHeight = 1280 * (390 / 720)
      fit.resize()
      expect(fit.safe.top).toBeCloseTo(47 / fit.scale)
      expect(fit.safe.bottom).toBeCloseTo(34 / fit.scale)
      expect(fit.safe.left).toBe(0)
    } finally {
      window.getComputedStyle = realGCS
      window.innerWidth = 1920
      window.innerHeight = 1080
      window.devicePixelRatio = 1
    }
  })

  it('fills any screen with fill: the asked-for space is the least, never stretched', async () => {
    const canvas = document.createElement('canvas')
    const transforms = []
    canvas.getContext = () => ({ setTransform: (...args) => transforms.push(args), imageSmoothingEnabled: true })
    const sizes = []
    try {
      // A tall phone (Pixel 9 Pro XL, 412×918): the width sets the scale, the height grows.
      window.innerWidth = 412
      window.innerHeight = 918
      const fit = fitCanvas(canvas, { w: 720, h: 1280, fill: true })
      fit.onResize((f) => sizes.push([f.w, f.h]))
      expect(fit.fill).toBe(true)
      expect([fit.minW, fit.minH]).toEqual([720, 1280])
      expect(fit.w).toBe(720)
      expect(fit.h).toBe(Math.floor(918 / (412 / 720)))
      expect(canvas.style.top).toBe('0px')
      expect(canvas.style.left).toBe('0px')
      // One unit is the same size both ways: never stretched.
      const [sx, , , sy] = transforms.at(-1)
      expect(sx).toBeCloseTo(sy)
      expect(fit.toGame(206, 0)).toEqual({ x: 360, y: 0 })

      // A small phone (360×780) and a tablet (768×1024): never smaller than 720×1280.
      window.innerWidth = 360
      window.innerHeight = 780
      fit.resize()
      expect(fit.w).toBe(720)
      expect(fit.h).toBe(Math.floor(780 / (360 / 720)))
      window.innerWidth = 768
      window.innerHeight = 1024
      fit.resize()
      expect(fit.h).toBe(1280)
      expect(fit.w).toBe(Math.floor(768 / (1024 / 1280)))
      expect(fit.w).toBeGreaterThan(720)
      expect(sizes.at(-1)).toEqual([fit.w, fit.h])

      // Touch maps into the live space.
      const { input } = await load('input.js', 'fill')
      canvas.getBoundingClientRect = () => ({ left: 0, top: 0, width: 768, height: 1024 })
      input.attach(canvas, 720, 1280)
      expect(input.space).toEqual({ w: fit.w, h: fit.h })
      window.innerWidth = 412
      window.innerHeight = 918
      fit.resize()
      expect(input.space).toEqual({ w: 720, h: fit.h })
    } finally {
      window.innerWidth = 1920
      window.innerHeight = 1080
    }
  })

  /** A 1080p TV as the Android app shows it: a 960×540 window at 2 device pixels per CSS pixel. */
  const onTvScreen = (run) => {
    window.innerWidth = 960
    window.innerHeight = 540
    window.devicePixelRatio = 2
    try {
      return run()
    } finally {
      window.innerWidth = 1920
      window.innerHeight = 1080
      window.devicePixelRatio = 1
      delete globalThis[brand.slug]
    }
  }
  const canvas2d = () => {
    const canvas = document.createElement('canvas')
    canvas.getContext = () => ({ setTransform: () => {}, imageSmoothingEnabled: true })
    return canvas
  }

  it('renders one device pixel per CSS pixel on a low-performance device: a 1080p TV gets a 960×540 canvas', () => {
    onTvScreen(() => {
      globalThis[brand.slug] = { device: { kind: 'tv', performance: 'low' } }
      const canvas = canvas2d()
      const fit = fitCanvas(canvas, { fill: true })
      expect(fit.dpr).toBe(1)
      expect([canvas.width, canvas.height]).toEqual([960, 540])
      expect(parseFloat(canvas.style.width)).toBeCloseTo(960, 0) // still covers the screen
      expect(canvas.style.height).toBe('540px')
      // Whatever the game asked for, and for a letterboxed game too.
      expect(fitCanvas(canvas2d(), { maxDpr: 3 }).dpr).toBe(1)
      expect(fitCanvas(canvas2d(), { maxDpr: 0.5 }).dpr).toBe(0.5)
      // A WebGL canvas keeps its own buffer; fit.dpr tells the game what to render at.
      const webgl = document.createElement('canvas')
      webgl.getContext = () => null
      expect(fitCanvas(webgl, { maxDpr: 2 }).dpr).toBe(1)
    })
  })

  it('without the device hint, or with normal performance, a dense screen still renders at up to 2×', () => {
    onTvScreen(() => {
      const canvas = canvas2d()
      const fit = fitCanvas(canvas, { fill: true }) // outside the launcher: no object at all
      expect(fit.dpr).toBe(2)
      expect([canvas.width, canvas.height]).toEqual([1920, 1080])
      globalThis[brand.slug] = { version: '1' } // a launcher from before the hint
      expect(fitCanvas(canvas2d(), { fill: true }).dpr).toBe(2)
      globalThis[brand.slug] = { device: { kind: 'tablet', performance: 'normal' } }
      expect(fitCanvas(canvas2d(), { fill: true }).dpr).toBe(2)
      expect(fitCanvas(canvas2d(), { maxDpr: 1 }).dpr).toBe(1)
    })
  })

  it('leaves the drawing buffer of a WebGL canvas alone', () => {
    const canvas = document.createElement('canvas')
    canvas.width = 1280
    canvas.height = 800
    canvas.getContext = () => null // already has a WebGL context
    const fit = fitCanvas(canvas, { maxDpr: 1 })
    expect(fit.ctx).toBeNull()
    expect(canvas.width).toBe(1280)
    expect(canvas.style.width).toBe('1728px')
  })
})

describe('ui.js: the standard screens', () => {
  it('tells the launcher, once, that the game draws its own pause button', async () => {
    const calls = []
    globalThis[brand.slug] = { ownPauseButton: () => calls.push('own') }
    const { createUI } = await load('ui.js', 'own-pause')
    const ctx = new Proxy({}, { get: (t, k) => (k in t ? t[k] : () => {}), set: (t, k, v) => ((t[k] = v), true) })
    const ui = createUI({ fit: { w: 1280, h: 800, safe: { top: 0, right: 0, bottom: 0, left: 0 } }, input: { mode: 'mouse', label: (b) => b } })
    ui.pauseButton(ctx, { x: 1192, y: 32, w: 56, h: 56 })
    ui.pauseButton(ctx, { x: 1192, y: 32, w: 56, h: 56 })
    expect(calls).toEqual(['own'])
    delete globalThis[brand.slug]
  })

  it('lifts a tall title menu clear of the status line, and leaves a short one where it was', async () => {
    const { createUI } = await load('ui.js', 'title-fit')
    const { createMenu } = await load('menu.js')
    // A canvas that draws nothing: every call answers, and text measures 10 px a letter.
    const stub = new Proxy(function () {}, { get: (t, k) => (k === 'width' ? 100 : stub), apply: () => stub })
    const ctx = new Proxy({ measureText: (s) => ({ width: String(s).length * 10 }) }, { get: (t, k) => (k in t ? t[k] : stub), set: (t, k, v) => ((t[k] = v), true) })
    const getContext = HTMLCanvasElement.prototype.getContext
    HTMLCanvasElement.prototype.getContext = () => ({ createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }), putImageData() {} })
    const ui = createUI({ fit: { w: 1280, h: 800, safe: { top: 0, right: 0, bottom: 0, left: 0 } }, input: { mode: 'mouse', label: (b) => b }, name: 'Game', tagline: 'A tagline.' })
    const status = { text: 'Camera off' }
    const statusY = 800 - 48
    const row = (id) => ({ id, label: id, description: 'Two lines of what this does, long enough to wrap.', chips: ['60 SEC'] })
    const tall = createMenu([row('a'), row('b'), row('c'), { id: 'd', label: 'd', secondary: true }, { id: 'e', label: 'e', secondary: true }], { style: 'console' })
    ui.title(ctx, { menu: tall, status })
    expect(tall.detailRect().y + tall.detailRect().h).toBeLessThan(statusY - 17)
    const short = createMenu([{ id: 'play', label: 'Play' }, { id: 'settings', label: 'Settings', secondary: true }], { style: 'console' })
    ui.title(ctx, { menu: short, status })
    expect(short.rect(0).y).toBe(800 * 0.46)
    HTMLCanvasElement.prototype.getContext = getContext
  })
})

describe('ui.js: menu templates', async () => {
  const { createUI, createTheme } = await load('ui.js', 'templates')
  const { createMenu, QUIT_TO_LIBRARY } = await load('menu.js', 'templates')
  const TEMPLATES = ['console', 'marquee', 'storybook', 'party', 'cinematic', 'zen']
  const SHAPES = {
    wide: { w: 1280, h: 800, safe: { top: 0, right: 0, bottom: 0, left: 0 } },
    'wide, notched': { w: 1422, h: 800, safe: { top: 24, right: 60, bottom: 20, left: 60 } },
    'wide, large text': { w: 1280, h: 800, safe: { top: 0, right: 0, bottom: 0, left: 0 }, textScale: 1.3 },
    tall: { w: 800, h: 1600, safe: { top: 48, right: 0, bottom: 34, left: 0 } },
    'tall phone': { w: 800, h: 1733, safe: { top: 60, right: 0, bottom: 40, left: 0 }, minText: 32 }
  }

  /** A canvas that draws nothing and remembers the calls it was asked for (text measures 10px a letter at 20px). */
  const recorder = () => {
    const calls = []
    const stub = new Proxy(function () {}, { get: (t, k) => (k === 'width' ? 100 : stub), apply: () => stub })
    const state = {
      measureText(s) {
        const size = Number(/(\d+)px/.exec(state.font ?? '')?.[1] ?? 20)
        return { width: String(s).length * size * 0.5 }
      }
    }
    const ctx = new Proxy(state, {
      get: (t, k) => {
        if (k in t) return t[k]
        if (['fillRect', 'drawImage', 'fillText', 'roundRect'].includes(k)) return (...args) => calls.push({ op: k, args, fillStyle: t.fillStyle })
        return stub
      },
      set: (t, k, v) => ((t[k] = v), true)
    })
    return { ctx, calls }
  }

  const withCanvas = (fn) => {
    const getContext = HTMLCanvasElement.prototype.getContext
    HTMLCanvasElement.prototype.getContext = () => ({ createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }), putImageData() {} })
    try {
      return fn()
    } finally {
      HTMLCanvasElement.prototype.getContext = getContext
    }
  }

  const makeUI = (template, shape, extra = {}) =>
    createUI({
      fit: { w: shape.w, h: shape.h, safe: shape.safe },
      input: { mode: 'gamepad', label: (b) => b.toUpperCase() },
      settings: { data: { textScale: shape.textScale ?? 1 } },
      minText: shape.minText ?? 0,
      template,
      name: 'Lantern Keeper',
      tagline: 'Keep the light alive through the long night.',
      ...extra
    })

  /** The menus a game puts on each screen, inside the launcher (so Quit to library is there too). */
  const menus = () => {
    globalThis[brand.slug] = { quit: () => {} }
    const made = {
      title: createMenu(
        [
          { id: 'play', label: 'Play', description: 'Thirty seconds on the clock.' },
          { id: 'levels', label: 'Choose a level' },
          { id: 'daily', label: 'Daily puzzle' },
          { id: 'settings', label: 'Settings', secondary: true }
        ],
        { style: 'console' }
      ),
      pause: createMenu(
        [
          { id: 'resume', label: 'Resume' },
          { id: 'restart', label: 'Restart' },
          { id: 'settings', label: 'Settings' },
          { id: 'title', label: 'Quit to title' }
        ],
        { style: 'console' }
      ),
      results: createMenu(
        [
          { id: 'again', label: 'Play again' },
          { id: 'levels', label: 'Choose a level', button: 'b' }
        ],
        { style: 'console', direction: 'row' }
      )
    }
    delete globalThis[brand.slug]
    return made
  }

  const draw = (ui, ctx, screen, menu) => {
    if (screen === 'title') ui.title(ctx, { menu, status: { text: 'Ready', detail: 'Best 340' } })
    if (screen === 'pause') ui.pause(ctx, { menu, title: 'Level 3', stats: [{ label: 'Score', value: 340 }, { label: 'Time', value: '1:02' }] })
    if (screen === 'results')
      ui.results(ctx, { menu, score: 412, badge: 'New best', line: '72 more than your best run.', stats: [{ label: 'Orbs', value: 41 }, { label: 'Streak', value: 9, accent: true }] })
  }
  const rects = (menu) => menu.items.map((_, i) => menu.rect(i))

  for (const template of TEMPLATES) {
    describe(template, () => {
      for (const [shapeName, shape] of Object.entries(SHAPES)) {
        for (const screen of ['title', 'pause', 'results']) {
          it(`keeps the ${screen} menu inside the safe area, ${shapeName}, and never moves an item when the focus does`, () =>
            withCanvas(() => {
              const ui = makeUI(template, shape)
              const { ctx } = recorder()
              const menu = menus()[screen]
              draw(ui, ctx, screen, menu) // the first frame measures the buttons
              draw(ui, ctx, screen, menu)
              const first = rects(menu)
              const { top, right, bottom } = shape.safe
              // The console's pause panel stands against the screen's edge, its rows with it; their words start well inside.
              const left = template === 'console' && screen === 'pause' ? 0 : shape.safe.left
              first.forEach((r, i) => {
                const where = `${menu.items[i].label} at ${JSON.stringify(r)}`
                expect(r.x, where).toBeGreaterThanOrEqual(left)
                expect(r.y, where).toBeGreaterThanOrEqual(top)
                expect(r.x + r.w, where).toBeLessThanOrEqual(shape.w - right)
                expect(r.y + r.h, where).toBeLessThanOrEqual(shape.h - bottom)
              })
              // No two items overlap.
              first.forEach((a, i) =>
                first.slice(i + 1).forEach((b) => expect(a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y, `${JSON.stringify(a)} ${JSON.stringify(b)}`).toBe(true))
              )
              for (const it of menu.items) {
                menu.select(it.id)
                draw(ui, ctx, screen, menu)
                expect(rects(menu)).toEqual(first)
              }
            }))
        }
      }

      it('picks an item when it is tapped or clicked', () =>
        withCanvas(() => {
          const ui = makeUI(template, SHAPES.wide)
          const { ctx } = recorder()
          for (const screen of ['title', 'pause', 'results']) {
            const menu = menus()[screen]
            draw(ui, ctx, screen, menu)
            draw(ui, ctx, screen, menu)
            menu.items.forEach((item, i) => {
              if (item.id === QUIT_TO_LIBRARY) return
              const r = menu.rect(i)
              const tap = fakeInput([], { mode: 'touch', pointer: { active: true, x: r.x + r.w / 2, y: r.y + r.h / 2, pressed: false, released: true } })
              expect(menu.update(tap), `${screen}: ${item.label}`).toBe(item.id)
            })
          }
        }))

      it('keeps Resume, Restart, Settings, Quit to title and Quit to library on the pause screen, in that order', () =>
        withCanvas(() => {
          const ui = makeUI(template, SHAPES.wide)
          const menu = menus().pause
          draw(ui, recorder().ctx, 'pause', menu)
          expect(menu.items.map((i) => i.label)).toEqual(['Resume', 'Restart', 'Settings', 'Quit to title', 'Quit to library'])
        }))
    })
  }

  it('moves between party tiles in all four directions, and down to the smaller items under them', () =>
    withCanvas(() => {
      const ui = makeUI('party', SHAPES.wide)
      const menu = menus().title
      draw(ui, recorder().ctx, 'title', menu)
      const go = (navX, navY) => {
        menu.update(fakeInput([], { navX, navY }))
        return menu.selected.id
      }
      // play        levels
      // daily
      // [settings]  [quit to library]
      expect(menu.selected.id).toBe('play')
      expect(go(1, 0)).toBe('levels')
      expect(go(-1, 0)).toBe('play')
      expect(go(0, 1)).toBe('daily')
      expect(go(0, 1)).toBe('settings')
      expect(go(0, -1)).toBe('daily')
      expect(go(0, -1)).toBe('play')
      // Past an edge it wraps round in the same line.
      expect(go(-1, 0)).toBe('levels')
      expect(go(0, -1)).toBe(QUIT_TO_LIBRARY)
      const r = (id) => menu.rect(menu.items.findIndex((i) => i.id === id))
      expect(r('levels').y).toBe(r('play').y)
      expect(r('daily').x).toBe(r('play').x)
      expect(r('settings').y).toBeGreaterThan(r('daily').y + r('daily').h)
    }))

  it('moves along a row of buttons with left and right, and stays put on up and down', () =>
    withCanvas(() => {
      for (const template of ['marquee', 'storybook', 'party', 'cinematic', 'zen']) {
        const ui = makeUI(template, SHAPES.wide)
        const menu = menus().results
        draw(ui, recorder().ctx, 'results', menu)
        draw(ui, recorder().ctx, 'results', menu)
        menu.update(fakeInput([], { navY: 1 }))
        expect(menu.selected.id, template).toBe('again')
        menu.update(fakeInput([], { navX: 1 }))
        expect(menu.selected.id, template).toBe('levels')
        menu.update(fakeInput([], { navX: 1 }))
        expect(menu.selected.id, template).toBe('again') // wraps
      }
    }))

  it('draws exactly the same with a template ejected into the game as with the kit’s own', async () => {
    const { ejectedMenus } = await import('../../eject.mjs')
    for (const template of TEMPLATES) {
      writeFileSync(join(dir, `menus-${template}.js`), ejectedMenus(template))
      const { menus: own } = await load(`menus-${template}.js`)
      for (const shape of [SHAPES.wide, SHAPES.tall]) {
        for (const screen of ['title', 'pause', 'results']) {
          const calls = (t) =>
            withCanvas(() => {
              const { ctx, calls } = recorder()
              const ui = makeUI(t, shape)
              const menu = menus()[screen]
              draw(ui, ctx, screen, menu)
              draw(ui, ctx, screen, menu)
              return { calls: JSON.stringify(calls), rects: rects(menu) }
            })
          const kit = calls(template)
          expect(kit.calls.length, `${template} ${screen}`).toBeGreaterThan(100)
          expect(calls(own), `${template} ${screen}`).toEqual(kit)
        }
      }
    }
  })

  it('takes a template of the game’s own, and uses the console for any screen it leaves out', () =>
    withCanvas(() => {
      const seen = []
      const own = { name: 'tidy', title: (ctx, opts, ui) => seen.push(['title', opts.title, opts.subtitle, ui.template]) }
      const ui = makeUI(own, SHAPES.wide)
      const { ctx } = recorder()
      ui.title(ctx, {})
      expect(seen).toEqual([['title', 'Lantern Keeper', 'Keep the light alive through the long night.', 'tidy']])
      const menu = menus().pause
      ui.pause(ctx, { menu })
      expect(menu.rect(0).x).toBe(0) // the console's side panel
    }))

  it('says which templates there are when asked for one that isn’t', () => {
    expect(() => makeUI('baroque', SHAPES.wide)).toThrow(/console, marquee, storybook, party, cinematic, zen/)
  })

  it('takes radius, panel, texture and focus mark from the theme, and the template’s own when the theme leaves them out', () => {
    expect(makeUI('storybook', SHAPES.wide).look).toEqual({ radius: 18, panel: 'paper', texture: 'paper', focus: 'soft' })
    expect(makeUI('marquee', SHAPES.wide).look).toEqual({ radius: 0, panel: 'flat', texture: 'scanline', focus: 'bar' })
    expect(makeUI('party', SHAPES.wide).look.focus).toBe('ring')
    expect(makeUI('zen', SHAPES.wide).look.focus).toBe('line')
    const theme = createTheme({ radius: 8, panel: 'glass', texture: 'none', focus: 'ring' })
    for (const template of TEMPLATES) expect(makeUI(template, SHAPES.wide, { theme }).look).toEqual({ radius: 8, panel: 'glass', texture: 'none', focus: 'ring' })
  })

  it('draws a bar focus as a soft fill once the theme rounds the corners (an accent bar never bends round one)', () => {
    expect(makeUI('console', SHAPES.wide, { theme: createTheme({ radius: 12 }) }).look.focus).toBe('soft')
    expect(makeUI('cinematic', SHAPES.wide, { theme: createTheme({ radius: 6 }) }).look.focus).toBe('soft')
    expect(makeUI('console', SHAPES.wide).look.focus).toBe('bar')
  })

  it('draws the theme’s logo in place of the game’s name on the title, and words for any other title', () =>
    withCanvas(() => {
      const logo = { width: 400, height: 120 }
      for (const template of TEMPLATES) {
        const ui = makeUI(template, SHAPES.wide, { theme: createTheme({ logo }) })
        const title = recorder()
        ui.title(title.ctx, { menu: menus().title })
        const drawn = title.calls.filter((c) => c.op === 'drawImage' && c.args[0] === logo)
        expect(drawn.length, template).toBe(1)
        const [, x, , w, h] = drawn[0].args
        expect(w / h).toBeCloseTo(400 / 120)
        expect(x).toBeGreaterThanOrEqual(0)
        expect(x + w).toBeLessThanOrEqual(1280)
        expect(title.calls.some((c) => c.op === 'fillText' && c.args[0] === 'Lantern Keeper'), template).toBe(false)
        const pause = recorder()
        ui.pause(pause.ctx, { menu: menus().pause, title: 'Level 3' })
        expect(pause.calls.some((c) => c.op === 'drawImage'), template).toBe(false)
      }
    }))

  describe('the settings screen', async () => {
    const { createSettings } = await load('save.js', 'templates')
    const { createSettingsScreen } = await load('settings.js', 'templates')
    /** Draw the settings in `template`: once with the sections focused, once inside a section. */
    const drawSettings = (template, shape, extra = {}) => {
      const ui = makeUI(template, shape, extra)
      const screen = createSettingsScreen({ settings: createSettings('demo'), style: 'console', name: 'Lantern Keeper' })
      const sections = recorder()
      screen.draw(sections.ctx, { ui })
      screen.update(fakeInput(['a']))
      const rows = recorder()
      screen.draw(rows.ctx, { ui })
      return { ui, sections: sections.calls, rows: rows.calls }
    }
    const accentBars = (ui, calls) => calls.filter((c) => c.op === 'fillRect' && c.fillStyle === ui.theme.accent && c.args[2] <= 8 && c.args[3] > 8)

    it('marks the focused section and row with the console’s straight accent bar', () =>
      withCanvas(() => {
        const { ui, sections, rows } = drawSettings('console', SHAPES.wide)
        expect(accentBars(ui, sections)).toHaveLength(1)
        expect(accentBars(ui, rows)).toHaveLength(1)
      }))

    for (const template of ['storybook', 'party'])
      it(`draws ${template}’s rounded panel and rounded focus, with no accent bar anywhere`, () =>
        withCanvas(() => {
          for (const shape of [SHAPES.wide, SHAPES.tall]) {
            const { ui, sections, rows } = drawSettings(template, shape)
            expect(accentBars(ui, [...sections, ...rows])).toEqual([])
            expect(rows.some((c) => c.op === 'roundRect' && c.args[4] === ui.look.radius && c.args[2] > 400)).toBe(true) // the panel
            // The focused row: a rounded mark inside it, in from its edges.
            expect(rows.some((c) => c.op === 'roundRect' && c.args[4] > 0 && c.args[2] > 300 && c.args[3] >= 60)).toBe(true)
          }
        }))

    it('marks zen’s focus with a straight line under the entry', () =>
      withCanvas(() => {
        const { ui, rows } = drawSettings('zen', SHAPES.wide)
        expect(accentBars(ui, rows)).toEqual([])
        expect(rows.some((c) => c.op === 'fillRect' && c.fillStyle === ui.theme.accent && c.args[3] === 3 && c.args[2] > 200)).toBe(true)
      }))

    it('wears the theme’s colours and the template’s fonts', () =>
      withCanvas(() => {
        const theme = createTheme({ accent: '#7ad3ff', ground: '#10161c' })
        const { ui, rows } = drawSettings('storybook', SHAPES.wide, { theme })
        expect(rows.some((c) => c.op === 'fillRect' && c.fillStyle === '#10161c')).toBe(true)
        expect(ui.font('display', 700, 56)).toMatch(/Georgia/)
      }))
  })

  it('never marks focus with a bar on a rounded item', () =>
    withCanvas(() => {
      for (const template of ['storybook', 'party']) {
        const ui = makeUI(template, SHAPES.wide)
        for (const screen of ['title', 'pause', 'results']) {
          const { ctx, calls } = recorder()
          const menu = menus()[screen]
          draw(ui, ctx, screen, menu)
          const bars = calls.filter((c) => c.op === 'fillRect' && c.fillStyle === ui.theme.accent && Math.min(c.args[2], c.args[3]) <= 8)
          expect(bars, `${template} ${screen}`).toEqual([])
        }
      }
    }))
})
