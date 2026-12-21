// Fixture games for the TV pass tests: one small page whose behaviour each test picks.
import { brand } from './config.mjs'

/**
 * JavaScript for a page: `work(ms)` does work worth `ms` milliseconds of the machine it runs on.
 * How much work a millisecond is, is measured as the page loads, before the pass slows the CPU,
 * so a CPU slowed 4× takes 4 × ms. It is the best of many short measurements: if other tests are
 * using the machine, a measurement that was interrupted counts too little work and is dropped, so
 * a busy machine can only make the work take longer than `ms`, never shorter.
 */
export const WORK = `let perMs = 0
  {
    let s = 0
    for (let k = 0; k < 30; k++) {
      const t0 = performance.now()
      let n = 0
      while (performance.now() - t0 < 4) { for (let i = 0; i < 1000; i++) s += Math.sqrt(i); n++ }
      perMs = Math.max(perMs, n / (performance.now() - t0))
    }
    window.__sink = s
  }
  const work = (ms) => { let s = 0; const n = perMs * ms; for (let k = 0; k < n; k++) { for (let i = 0; i < 1000; i++) s += Math.sqrt(i) } window.__sink = s }`

/**
 * A game that isn't on the runtime files, following the window.__game convention.
 *   enter    what the remote's OK (Enter) does on the title: 'playing', 'lobby', 'controller' (a
 *            screen that asks for a controller, which A then leaves), 'dead-end' (a screen
 *            nothing leaves) or 'nothing'
 *   first    the screen it opens on ('title'; 'playing' for a game with no title)
 *   silent   it doesn't say which screen it is on (no window.__game)
 *   pauses   whether the app's pause opens the pause menu
 *   canvas   'fill' covers the window, 'boxed' is a fixed 4:3 picture in the middle
 *   hint     whether it draws one device pixel per CSS pixel where the device hint says low
 *   text     the smallest text it draws, in game units of an 800-tall space
 *   work     per frame of play, work worth this many ms of this machine's unslowed CPU
 *            (measured when the page loads, so a slowed CPU takes that many times longer)
 *   webgl    it draws with WebGL, as a three.js or Babylon.js game does (and draws no text)
 *   probe    it asks for a WebGL context on a canvas it never shows, as a 2D game does when it
 *            only looks at what the browser supports
 *   drawEvery  it asks for every animation frame but draws on one in this many, as a game capped
 *            at 30 does with 2 (Infinity: it asks for frames and never draws)
 *   menu     it shows the check its menus (window.__game.titleMenu and pauseMenu, with the items
 *            and the focused one, as createMenu has them) and the arrows move their focus. The
 *            title is Play, then what `menu` lists of 'settings', 'credits' (both screens that B
 *            leaves), 'versus' (a second way into play) and 'sound' (a toggle, which opens
 *            nothing), then Quit to library, which crashes the game if it is ever chosen. The
 *            pause menu is Resume and Settings. [] for a title of Play and Quit to library alone
 *   settingsText, creditsText  the smallest text on those two screens (`text` when not given)
 * Esc and Start always pause it, so it also gets through the check's required passes.
 */
export function fixtureGame({ enter = 'playing', first = 'title', silent = false, pauses = true, canvas = 'fill', hint = true, text = 24, work = 0, webgl = false, probe = false, drawEvery = 1, menu = null, settingsText = text, creditsText = text } = {}) {
  return `<!doctype html><html><head><style>html,body{margin:0;height:100%;background:#101420;overflow:hidden}canvas{display:block;${canvas === 'fill' ? 'width:100vw;height:100vh' : 'width:600px;height:450px;margin:45px auto'}}</style></head><body><canvas id="c"></canvas><script>
  const c = document.getElementById('c')
  const api = window[${JSON.stringify(brand.slug)}]
  const low = ${hint} && api?.device?.performance === 'low'
  const size = () => {
    const r = c.getBoundingClientRect()
    const dpr = low ? 1 : devicePixelRatio
    c.width = Math.round(r.width * dpr)
    c.height = Math.round(r.height * dpr)
  }
  size()
  addEventListener('resize', size)
  const gl = ${webgl} ? c.getContext('webgl') : null
  if (${webgl} && !gl) throw new Error('this fixture needs WebGL')
  const x = gl ? null : c.getContext('2d')
  if (${probe}) window.__probe = Boolean(document.createElement('canvas').getContext('webgl'))
  const state = { screen: ${JSON.stringify(first)} }
  if (!${silent}) window.__game = { state }
  const ENTER = ${JSON.stringify(enter)}
  const MENU = ${JSON.stringify(menu)}
  const menuOf = (items) => {
    let at = 0
    return { items, get selected() { return items[at] }, move(by) { at = (at + by + items.length) % items.length }, first() { at = 0 } }
  }
  const ITEMS = { settings: { id: 'settings', label: 'Settings' }, credits: { id: 'credits', label: 'Credits' }, versus: { id: 'versus', label: 'Versus' }, sound: { id: 'sound', label: 'Sound', type: 'toggle', value: true } }
  const titleMenu = menuOf([{ id: 'play', label: 'Play' }, ...(MENU ?? []).map((id) => ITEMS[id]), { id: 'quit-to-library', label: 'Quit to library' }])
  const pauseMenu = menuOf([{ id: 'resume', label: 'Resume' }, ITEMS.settings])
  if (MENU && !${silent}) Object.assign(window.__game, { titleMenu, pauseMenu, chosen: [] })
  const play = () => { if (ENTER !== 'nothing') state.screen = ENTER }
  const open = (to) => { state.from = state.screen; state.screen = to }
  addEventListener('keydown', (e) => {
    if (e.repeat) return
    // Esc and Start pause, as the check's required passes ask of any game that says which screen it is on.
    if (e.code === 'Escape' && state.screen === 'playing') { pauseMenu.first(); state.screen = 'paused'; return }
    if (MENU) {
      const shown = state.screen === 'title' ? titleMenu : state.screen === 'paused' ? pauseMenu : null
      if (shown && e.code === 'ArrowDown') shown.move(1)
      if (shown && e.code === 'ArrowUp') shown.move(-1)
      // B (Backspace) and the menu button (Escape) leave a screen the title or the pause menu opened.
      if ((e.code === 'Backspace' || e.code === 'Escape') && (state.screen === 'settings' || state.screen === 'credits')) state.screen = state.from
      if (e.code !== 'Enter' || !shown) return
      const id = shown.selected.id
      window.__game.chosen.push(id)
      if (id === 'quit-to-library') throw new Error('Quit to library was chosen')
      if (id === 'play' || id === 'versus') play()
      if (id === 'resume') state.screen = 'playing'
      if (id === 'settings' || id === 'credits') open(id)
      return
    }
    if (e.code !== 'Enter' || state.screen !== 'title') return
    play()
  })
  if (${pauses}) api?.onPause?.(() => { if (state.screen === 'playing') { pauseMenu.first(); state.screen = 'paused' } })
  ${WORK}
  let was = false
  let count = 0
  const frame = () => {
    const pad = navigator.getGamepads?.()[0]
    const a = Boolean(pad?.buttons[0]?.pressed)
    if (a && !was && (state.screen === 'title' || state.screen === 'controller')) state.screen = 'playing'
    was = a
    if (pad?.buttons[9]?.pressed && state.screen === 'playing') state.screen = 'paused'
    if (state.screen === 'playing' && ${work} > 0) work(${work})
    // Asked for every frame, drawn on one in drawEvery: the game runs every frame, draws on some.
    if (count++ % ${drawEvery === Infinity ? 'Infinity' : Number(drawEvery)} !== 0) return requestAnimationFrame(frame)
    if (gl) {
      gl.viewport(0, 0, c.width, c.height)
      gl.clearColor(0.1, 0.14, 0.23 + 0.2 * Math.abs(Math.sin(performance.now() / 700)), 1)
      gl.clear(gl.COLOR_BUFFER_BIT)
      return requestAnimationFrame(frame)
    }
    const k = c.height / 800
    x.setTransform(k, 0, 0, k, 0, 0)
    x.fillStyle = '#18233a'
    x.fillRect(0, 0, c.width / k, 800)
    x.fillStyle = '#ffb547'
    x.fillRect(80 + (performance.now() / 10) % 400, 300, 120, 120)
    x.fillStyle = '#eef0f5'
    x.font = '600 48px sans-serif'
    x.fillText(state.screen, 80, 120)
    x.font = '500 ' + (state.screen === 'settings' ? ${settingsText} : state.screen === 'credits' ? ${creditsText} : ${text}) + 'px sans-serif'
    x.fillText('small print', 80, 200)
    requestAnimationFrame(frame)
  }
  requestAnimationFrame(frame)
</script></body></html>`
}
