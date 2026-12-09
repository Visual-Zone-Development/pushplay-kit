// @vitest-environment jsdom
// The party lobby with a fake party, a fake input and a canvas context that draws nothing: what a
// host on a touch screen (a tablet with no controller) can do from it.
// The templates carry the product name as {{SLUG}}, so they're filled in into a temp folder first.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import { brand } from '../../config.mjs'

// Inside the package (dist/ is gitignored) so vitest can import the filled copies.
const dir = join(import.meta.dirname, '../../../dist/party-lobby-test')
mkdirSync(dir, { recursive: true })
const fill = (text) => text.replaceAll('{{SLUG}}', brand.slug).replaceAll('{{BRAND}}', brand.name)
for (const [group, name] of [['party', 'party-lobby.js'], ['party', 'qr.js'], ['shared', 'prompts.js'], ['shared', 'input.js'], ['shared', 'ui.js'], ['shared', 'ui-templates.js'], ['shared', 'fonts.js']]) {
  writeFileSync(join(dir, name), fill(readFileSync(join(import.meta.dirname, '..', group, name), 'utf8')))
}
const { createPartyLobby, drawJoinBadge } = await import(/* @vite-ignore */ join(dir, 'party-lobby.js'))
const { createTheme, createUI } = await import(/* @vite-ignore */ join(dir, 'ui.js'))

/** A canvas context that accepts every call and measures text at 12 px a character. */
function stubContext() {
  const ctx = {
    measureText: (text) => ({ width: String(text).length * 12 }),
    createRadialGradient: () => ({ addColorStop() {} }),
    createLinearGradient: () => ({ addColorStop() {} })
  }
  return new Proxy(ctx, { get: (target, key) => (key in target ? target[key] : () => {}) })
}

function fakeParty({ players = [] } = {}) {
  return {
    status: 'open',
    error: '',
    code: 'ABCD',
    joinUrl: 'https://play.example/j/ABCD',
    minPlayers: 1,
    maxPlayers: 8,
    localPlayers: true,
    locked: false,
    players,
    public: {},
    open: vi.fn(),
    close: vi.fn(),
    kick: vi.fn(),
    addLocal: vi.fn(),
    on() {},
    player(id) {
      return this.players.find((p) => p.id === id) ?? null
    }
  }
}

/** A host on a touch screen: no controllers, no keys, one finger. */
function fakeInput() {
  return {
    mode: 'touch',
    pads: [],
    pointer: { x: 0, y: 0, down: false, pressed: false, released: false, active: false, type: 'touch' },
    pressed: () => false,
    held: () => false,
    label: (b) => b
  }
}

/** A quick tap at the middle of a rect: down and up between two frames. */
function tap(input, r) {
  Object.assign(input.pointer, { x: r.x + r.w / 2, y: r.y + r.h / 2, active: true, pressed: true, released: true, down: false })
}
const phone = { id: 'p1', name: 'Ada', color: '#ffb547', kind: 'phone', connected: true }

function setup(party) {
  const input = fakeInput()
  const lobby = createPartyLobby(party, input, { title: 'Test Party' })
  const ctx = stubContext()
  lobby.open()
  lobby.draw(ctx, 1280, 800)
  return { input, lobby, ctx }
}

describe('party-lobby.js', () => {
  it('starts the party when the host taps Start with a player in', () => {
    const party = fakeParty({ players: [phone] })
    const { input, lobby } = setup(party)
    const { start } = lobby.buttons
    expect(start.disabled).toBe(false)
    expect(start.h).toBeGreaterThanOrEqual(56)
    tap(input, start)
    expect(lobby.update()).toBe('start')
    expect(party.close).not.toHaveBeenCalled()
  })

  it('ignores a Start tap with nobody in', () => {
    const party = fakeParty()
    const { input, lobby, ctx } = setup(party)
    const { start } = lobby.buttons
    expect(start.disabled).toBe(true)
    tap(input, start)
    expect(lobby.update()).toBe(null)
    // Still in the lobby, and still a dimmed Start on the next frame.
    input.pointer.pressed = input.pointer.released = false
    lobby.draw(ctx, 1280, 800)
    expect(lobby.update()).toBe(null)
    expect(lobby.buttons.start.disabled).toBe(true)
  })

  it('leaves the lobby when Back is tapped', () => {
    const party = fakeParty()
    const { input, lobby } = setup(party)
    const { back } = lobby.buttons
    expect(back.h).toBeGreaterThanOrEqual(56)
    tap(input, back)
    expect(lobby.update()).toBe('back')
    expect(party.close).toHaveBeenCalledOnce()
  })

  it('offers Back while the party opens, and Try again after an error', () => {
    const party = fakeParty()
    party.code = null
    party.status = 'connecting'
    const { input, lobby, ctx } = setup(party)
    expect(Object.keys(lobby.buttons)).toEqual(['back'])
    party.status = 'error'
    party.error = "Can't reach the game server."
    lobby.draw(ctx, 1280, 800)
    tap(input, lobby.buttons.retry)
    expect(lobby.update()).toBe(null)
    expect(party.open).toHaveBeenCalledTimes(2)
    tap(input, lobby.buttons.back)
    expect(lobby.update()).toBe('back')
  })

  it('draws prompts, not buttons, for a controller or keyboard, and a tap elsewhere does nothing', () => {
    const party = fakeParty({ players: [phone] })
    const input = fakeInput()
    input.mode = 'gamepad'
    const lobby = createPartyLobby(party, input, { title: 'Test Party' })
    lobby.draw(stubContext(), 1280, 800)
    expect(lobby.buttons).toEqual({})
    input.mode = 'touch'
    tap(input, { x: 600, y: 300, w: 0, h: 0 })
    expect(lobby.update()).toBe(null)
  })
})

describe('party-lobby.js: the game’s look', () => {
  /** A context that draws nothing and remembers each word it wrote, in what font and colour, and each fill. */
  function recorder() {
    const words = []
    const fills = []
    const state = {
      measureText: (text) => ({ width: String(text).length * 12 }),
      createRadialGradient: () => ({ addColorStop() {} }),
      createLinearGradient: () => ({ addColorStop() {} }),
      fillText: (text) => words.push({ text, font: state.font, color: state.fillStyle }),
      fillRect: () => fills.push(state.fillStyle),
      fill: () => fills.push(state.fillStyle)
    }
    const ctx = new Proxy(state, { get: (t, k) => (k in t ? t[k] : () => {}), set: (t, k, v) => ((t[k] = v), true) })
    return { ctx, words, fills, word: (text) => words.find((w) => w.text === text) }
  }
  // A cozy theme made for light cards: dark text, on a dark ground.
  const cozy = createTheme({ ground: '#1d1a2a', surface: '#f3e8d2', text: '#2b2233', muted: '#6d6270', accent: '#c0532b', onAccent: '#fff6ea' })
  const uiFor = (template, theme) => createUI({ fit: { w: 1280, h: 800 }, input: fakeInput(), settings: { data: {} }, template, theme, name: 'Test Party' })
  const drawLobby = (options) => {
    const lobby = createPartyLobby(fakeParty({ players: [phone] }), fakeInput(), { title: 'Test Party', ...options })
    const out = recorder()
    lobby.open()
    lobby.draw(out.ctx, 1280, 800)
    return out
  }

  it('wears the ui’s theme and template: its colours, its fonts, and words that read on its ground', () => {
    const ui = uiFor('storybook', cozy)
    const { word, fills } = drawLobby({ ui })
    expect(word('Test Party').font).toMatch(/Georgia/) // storybook's serif title
    expect(word('Test Party').color).toBe(ui.readable(cozy.text, cozy.ground))
    expect(word('Test Party').color).not.toBe(cozy.text) // dark text would vanish on the dark ground
    expect(word('Start').font).toMatch(/IBM Plex Sans/)
    expect(word('Start').color).toBe(cozy.onAccent)
    expect(fills).toContain(cozy.ground)
    expect(fills).toContain(cozy.accent)
    // The cards: not the theme's light paper, which the words (light, for the dark ground) wouldn't show on.
    expect(fills).not.toContain(cozy.surface)
    expect(fills.some((f) => /^rgba\(246,241,231,0\.05\)$/.test(f))).toBe(true)
    const party = drawLobby({ ui: uiFor('party', createTheme({ surface: '#271a58', accent: '#ffcc33' })) })
    expect(party.fills).toContain('#271a58') // a theme whose words read on its cards keeps them
  })

  it('takes a theme on its own, without a ui', () => {
    const { word, fills } = drawLobby({ theme: createTheme({ accent: '#33cc99', display: 'Baloo 2' }) })
    expect(word('Test Party').font).toMatch(/"Baloo 2"/)
    expect(fills).toContain('#33cc99')
  })

  it('still takes its old options, over anything the theme says', () => {
    const { word, fills } = drawLobby({ ui: uiFor('storybook', cozy), accent: '#00ff00', ink: '#ffffff', font: 'Comic Sans MS' })
    expect(word('Test Party').font).toMatch(/Comic Sans MS/)
    expect(word('Test Party').color).toBe('#ffffff')
    expect(fills).toContain('#00ff00')
    expect(fills).not.toContain(cozy.accent)
  })

  it('looks as it always did with no ui, theme or options', () => {
    const { word, fills } = drawLobby({})
    expect(word('Test Party').font).toBe('800 56px system-ui, sans-serif')
    expect(word('Test Party').color).toBe('#eef0f5')
    expect(fills).toContain('#0d0f14')
    expect(fills).toContain('#ffb547')
  })

  it('draws the join badge in the same look', () => {
    const party = fakeParty({ players: [phone] })
    const ui = uiFor('party', createTheme({ accent: '#ff3fa4' }))
    const out = recorder()
    drawJoinBadge(out.ctx, party, 32, 700, { ui })
    expect(out.word('A')?.color).toBe('#ff3fa4') // the code, a letter at a time
    expect(out.word('Join with code').font).toMatch(/IBM Plex Sans/)
    expect(out.fills[0]).toMatch(/^rgba\(13,15,20,0\.78\)$/) // the kit's ground, see-through
  })
})
