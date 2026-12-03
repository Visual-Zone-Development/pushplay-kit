// The shared camera layout (controller-layouts.js) in a real browser, at the sizes a phone's join
// page gives it: beside the camera preview on a phone held sideways, under it upright, and the
// whole screen with the preview hidden. Every control stays on screen, and while the join page
// shows the preview the layout doesn't repeat it (no dashed frame, no second Switch camera).
// KIT_BROWSER names a Chromium to use instead of Playwright's own.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { chromium } from 'playwright'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

const kit = (f) => readFileSync(join(import.meta.dirname, f), 'utf8').replaceAll('{{SLUG}}', 'game')
const FRAME = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"></head>
<body><script>${kit('controller.js')}</script><script>${kit('controller-layouts.js')}</script></body></html>`

const CONTROLS = { layout: 'camera', game: 'Pose Party', need: ['head', 'shoulders', 'elbows', 'hands'], prompt: 'Stand your phone up facing you, two big steps away, then step into its picture.', btn: 'Start Slash' }
const ALL_IN = { head: true, shoulders: true, elbows: true, hands: true, hips: true, knees: true, feet: true }
const NO_HANDS = { ...ALL_IN, elbows: false, hands: false }
const WIDE = "'DejaVu Sans', Verdana, sans-serif"

let browser

beforeAll(async () => {
  browser = await chromium.launch({ executablePath: process.env.KIT_BROWSER || undefined })
}, 30_000)

afterAll(async () => {
  await browser?.close()
})

/**
 * The layout in a w×h frame (the room the join page leaves it), told by the "join page" that the
 * camera is on and sees `parts`. `previewShown: false` taps Hide preview first. Returns what's on
 * screen: the controls' boxes, whether the frame shows, and which buttons there are.
 */
async function layout(width, height, { parts = ALL_IN, previewShown = true, font = '' } = {}) {
  const page = await browser.newPage({ viewport: { width, height }, hasTouch: true })
  // The join page around the phone screen: it tells the screen who this is and how the camera is.
  await page.setContent(`<body style="margin:0"><iframe style="position:fixed;inset:0;width:100%;height:100%;border:0"></iframe></body>`)
  await page.evaluate((html) => {
    const f = document.querySelector('iframe')
    return new Promise((done) => {
      f.onload = done
      f.srcdoc = html
    })
  }, FRAME)
  await page.evaluate(
    ([controls, parts]) => {
      const post = (d) => document.querySelector('iframe').contentWindow.postMessage(d, '*')
      post({ type: 'me', me: { id: 'a', name: 'Ana', color: '#ff7ab6', room: 'ABCD' } })
      post({ type: 'msg', d: { k: 'P', s: { controls } } })
      post({ type: 'camera', state: 'on', seen: true, rate: 30, box: [0.3, 0.2, 0.7, 0.95], parts, facing: 'user' })
    },
    [CONTROLS, parts]
  )
  const screen = page.frames()[1]
  await screen.waitForSelector('.pp-cam')
  if (font) await screen.addStyleTag({ content: `#pp { font-family: ${font} !important; }` })
  await screen.waitForFunction(() => window.controller.camera.state === 'on')
  if (!previewShown) await screen.getByRole('button', { name: 'Hide preview' }).click()
  const seen = await screen.evaluate(() => {
    const visible = (e) => e && e.getClientRects().length > 0 && getComputedStyle(e).display !== 'none'
    const boxes = [...document.querySelectorAll('#pp button, .pp-card, .pp-say, .pp-parts, .pp-frame')]
      .filter(visible)
      .map((e) => {
        const r = e.getBoundingClientRect()
        return { what: e.textContent.trim().slice(0, 24) || e.className, left: r.left, top: r.top, right: r.right, bottom: r.bottom }
      })
    return {
      size: [innerWidth, innerHeight],
      bottom: Math.max(...boxes.map((b) => b.bottom)),
      boxes,
      frame: visible(document.querySelector('.pp-frame')),
      buttons: [...document.querySelectorAll('#pp button')].filter(visible).map((b) => b.textContent.trim())
    }
  })
  await page.close()
  return seen
}

/** The boxes that reach past a w×h screen. */
const offScreen = (boxes, w, h) => boxes.filter((b) => b.left < -0.5 || b.top < -0.5 || b.right > w + 0.5 || b.bottom > h + 0.5).map((b) => b.what)

describe('the phone camera layout', () => {
  // Phone screens beside the preview (sideways), under it (upright), and with the preview hidden.
  const SIZES = [
    ['beside the preview on a phone held sideways', 373, 353],
    ['beside the preview on a small phone held sideways', 260, 338],
    ['under the preview on a phone held upright', 390, 490],
    ['with the preview hidden on a phone held sideways', 844, 353]
  ]
  for (const [where, w, h] of SIZES) {
    it(`fits ${where}, when the camera sees everything it needs and when it doesn't`, async () => {
      const previewShown = !where.includes('hidden')
      // The phone's own font, and a wide one (Linux's usual), which wraps the words onto more lines.
      for (const [parts, font] of [[ALL_IN, ''], [NO_HANDS, ''], [ALL_IN, WIDE], [NO_HANDS, WIDE]]) {
        const { size, boxes, buttons } = await layout(w, h, { parts, previewShown, font })
        expect(size).toEqual([w, h])
        expect(buttons).toContain('Start Slash')
        expect(offScreen(boxes, w, h), `${font || 'own font'}, ${parts.hands ? 'all in' : 'no hands'}`).toEqual([])
      }
    }, 30_000)
  }

  it('leaves the picture to the preview while it shows: no dashed frame, one Switch camera (on the preview)', async () => {
    const shown = await layout(373, 353)
    expect(shown.frame).toBe(false)
    expect(shown.buttons).not.toContain('Switch camera')
    expect(shown.buttons).toContain('Hide preview')
    const hidden = await layout(844, 353, { previewShown: false })
    expect(hidden.frame).toBe(true)
    expect(hidden.buttons).toEqual(expect.arrayContaining(['Switch camera', 'Show preview']))
  }, 30_000)
})
