// drawPrompts (templates/shared/prompts.js): the chips' colours on a dark screen and on a light one.
import { describe, expect, it, vi } from 'vitest'
import { drawPrompts } from './templates/shared/prompts.js'

// input.js is a template (it has the game's name still to fill in), and every call here passes its own input.
vi.mock('./templates/shared/input.js', () => ({ input: null }))

/** A canvas context that records the colour of everything filled, stroked or written. */
function fakeContext() {
  const drawn = { fills: [], strokes: [], text: [] }
  const ctx = {
    drawn,
    fillStyle: '',
    strokeStyle: '',
    save() {},
    restore() {},
    beginPath() {},
    arc() {},
    roundRect() {},
    measureText: (text) => ({ width: String(text).length * 10 }),
    fill: () => drawn.fills.push(ctx.fillStyle),
    fillRect: () => drawn.fills.push(ctx.fillStyle),
    stroke: () => drawn.strokes.push(ctx.strokeStyle),
    fillText: (text) => drawn.text.push([text, ctx.fillStyle])
  }
  return ctx
}

const labels = { a: 'A', menu: 'Menu' }
const inputIn = (mode) => ({ mode, label: (button) => labels[button] })
const PAIRS = [['a', 'Jump'], ['menu', 'Pause']]
const MODES = ['gamepad', 'touch', 'keyboard']

function draw(mode, options) {
  const ctx = fakeContext()
  drawPrompts(ctx, inputIn(mode), PAIRS, options)
  return ctx.drawn
}

const channel = (v) => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)
const luminance = ([r, g, b]) => 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b)
const hex = (colour) => [1, 3, 5].map((i) => parseInt(colour.slice(i, i + 2), 16))
/** A colour as it lands on the ground: '#rrggbb' as it is, 'rgba(…)' mixed with the ground by its alpha. */
function over(colour, ground) {
  if (colour.startsWith('#')) return hex(colour)
  const [r, g, b, a] = colour.match(/[\d.]+/g).map(Number)
  return hex(ground).map((under, i) => [r, g, b][i] * a + under * (1 - a))
}
function contrast(colour, ground) {
  const [hi, lo] = [luminance(over(colour, ground)), luminance(hex(ground))].sort((x, y) => y - x)
  return (hi + 0.05) / (lo + 0.05)
}

describe('drawPrompts', () => {
  it('keeps its white chips and light words when no ground is given', () => {
    expect(draw('gamepad')).toEqual({
      fills: ['#3fbf5f', 'rgba(255,255,255,0.18)'],
      strokes: ['rgba(255,255,255,0.55)', 'rgba(255,255,255,0.55)'],
      text: [['A', '#10140f'], ['Jump', '#eef0f5'], ['Menu', '#eef0f5'], ['Pause', '#eef0f5']]
    })
    expect(draw('touch')).toEqual({
      fills: ['rgba(255,255,255,0.14)', 'rgba(255,255,255,0.14)'],
      strokes: ['rgba(255,255,255,0.45)', 'rgba(255,255,255,0.45)'],
      text: [['A', '#eef0f5'], ['Jump', '#eef0f5'], ['Menu', '#eef0f5'], ['Pause', '#eef0f5']]
    })
    expect(draw('keyboard')).toEqual({
      fills: ['rgba(255,255,255,0.12)', 'rgba(255,255,255,0.25)', 'rgba(255,255,255,0.12)', 'rgba(255,255,255,0.25)'],
      strokes: ['rgba(255,255,255,0.5)', 'rgba(255,255,255,0.5)'],
      text: [['A', '#eef0f5'], ['Jump', '#eef0f5'], ['Menu', '#eef0f5'], ['Pause', '#eef0f5']]
    })
  })

  it('draws the same on a dark ground as with none', () => {
    for (const mode of MODES) expect(draw(mode, { ground: '#0d0f14' })).toEqual(draw(mode))
    for (const mode of MODES) expect(draw(mode, { ground: 'not a colour' })).toEqual(draw(mode))
  })

  it('outlines its chips and writes its words at 3:1 or more against a light ground', () => {
    for (const ground of ['#ffffff', '#f6f1e7', '#e9dfc8', '#c9d6e8', '#b8c4b0']) {
      for (const mode of MODES) {
        const { strokes, text } = draw(mode, { ground })
        expect(strokes.length).toBeGreaterThan(0)
        for (const edge of strokes) expect(contrast(edge, ground), `${mode} chip edge on ${ground}`).toBeGreaterThanOrEqual(3)
        // The letters on a coloured A/B/X/Y circle sit on the circle, not the ground.
        const onGround = text.filter(([, colour]) => colour !== '#10140f' || mode !== 'gamepad')
        for (const [word, colour] of onGround) expect(contrast(colour, ground), `"${word}" in ${mode} on ${ground}`).toBeGreaterThanOrEqual(3)
      }
    }
  })

  it("keeps the game's own colour for the words on a light ground", () => {
    const { text } = draw('keyboard', { ground: '#ffffff', color: '#223344' })
    expect(text.map(([, colour]) => colour)).toEqual(['#223344', '#223344', '#223344', '#223344'])
  })
})
