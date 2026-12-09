// @vitest-environment jsdom
// The online lobby's look: with the game's ui (or a theme) it wears the game's colours and fonts,
// and the options it always took still win. A canvas context that draws nothing records the words.
// The templates carry the product name as {{SLUG}}, so they're filled in into a temp folder first.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { brand } from '../../config.mjs'

// Inside the package (dist/ is gitignored) so vitest can import the filled copies.
const dir = join(import.meta.dirname, '../../../dist/lobby-test')
mkdirSync(dir, { recursive: true })
const fill = (text) => text.replaceAll('{{SLUG}}', brand.slug).replaceAll('{{BRAND}}', brand.name)
for (const [group, name] of [['online', 'lobby.js'], ['shared', 'ui.js'], ['shared', 'ui-templates.js'], ['shared', 'fonts.js']]) {
  writeFileSync(join(dir, name), fill(readFileSync(join(import.meta.dirname, '..', group, name), 'utf8')))
}
const { createLobby } = await import(/* @vite-ignore */ join(dir, 'lobby.js'))
const { createTheme, createUI } = await import(/* @vite-ignore */ join(dir, 'ui.js'))

const net = { status: 'idle', room: null, rooms: [], players: [], error: '', minPlayers: 2, maxPlayers: 2 }
const input = { mode: 'gamepad', navY: 0, pressed: () => false, held: () => false, label: (b) => b }

/** Draw the lobby's first screen and return the words it wrote (font and colour) and its fills. */
function drawLobby(options) {
  const words = []
  const fills = []
  const state = {
    measureText: (text) => ({ width: String(text).length * 12 }),
    fillText: (text) => words.push({ text, font: state.font, color: state.fillStyle }),
    fillRect: () => fills.push(state.fillStyle)
  }
  const ctx = new Proxy(state, { get: (t, k) => (k in t ? t[k] : () => {}), set: (t, k, v) => ((t[k] = v), true) })
  const lobby = createLobby(net, input, { title: 'Tank Duel', ...options })
  lobby.open()
  lobby.draw(ctx, 1280, 800)
  return { fills, word: (text) => words.find((w) => w.text.includes(text)) }
}

// A theme made for light panels: dark text, on a dark ground.
const cozy = createTheme({ ground: '#1d1a2a', text: '#2b2233', muted: '#6d6270', accent: '#c0532b' })
const uiFor = (template, theme) => createUI({ fit: { w: 1280, h: 800 }, input, settings: { data: {} }, template, theme, name: 'Tank Duel' })

describe('lobby.js: the game’s look', () => {
  it('wears the ui’s theme and template: its colours, its fonts, and words that read on its ground', () => {
    const ui = uiFor('storybook', cozy)
    const { word, fills } = drawLobby({ ui })
    expect(word('Tank Duel').font).toMatch(/Georgia/) // storybook's serif title
    expect(word('Tank Duel').color).toBe(ui.readable(cozy.text, cozy.ground))
    expect(word('Tank Duel').color).not.toBe(cozy.text)
    expect(word('Quick match').color).toBe(cozy.accent) // the chosen entry
    expect(word('Host a game').font).toMatch(/IBM Plex Sans/)
    expect(fills[0]).toBe(ui.alpha(cozy.ground, 0.85))
  })

  it('takes a theme on its own, without a ui', () => {
    const { word, fills } = drawLobby({ theme: createTheme({ accent: '#33cc99', ground: '#10161c', display: 'Baloo 2' }) })
    expect(word('Tank Duel').font).toMatch(/"Baloo 2"/)
    expect(word('Quick match').color).toBe('#33cc99')
    expect(fills[0]).toBe('#10161cd9')
  })

  it('still takes its old options, over anything the theme says', () => {
    const { word, fills } = drawLobby({ ui: uiFor('zen', cozy), accent: '#00ff00', ink: '#ffffff', panel: '#000000', font: 'Comic Sans MS' })
    expect(word('Tank Duel').font).toMatch(/Comic Sans MS/)
    expect(word('Tank Duel').color).toBe('#ffffff')
    expect(word('Quick match').color).toBe('#00ff00')
    expect(fills[0]).toBe('#000000')
  })

  it('looks as it always did with no ui, theme or options', () => {
    const { word, fills } = drawLobby({})
    expect(word('Tank Duel').font).toBe('800 48px system-ui, sans-serif')
    expect(word('Tank Duel').color).toBe('#eef0f5')
    expect(word('Quick match').color).toBe('#ffb547')
    expect(fills[0]).toBe('rgba(13,15,20,0.85)')
  })
})
