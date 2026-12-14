// The fonts a game's art may name: the bundled ones (ART_FONTS, served from the kit's own
// packages) and any the art brings itself with an @font-face that points at a file in the game's
// repo. Used by the build's art renderer (pipeline.mjs) and by art-shots, so both draw alike.
import { createRequire } from 'node:module'
import { dirname } from 'node:path'
import { ART_FONTS } from '../config.mjs'

/** The folder the bundled fonts' packages are in; the local server mounts it at /__fonts/. */
export const FONTSOURCE = dirname(dirname(createRequire(import.meta.url).resolve('@fontsource/rubik/package.json')))

/** @font-face rules for ART_FONTS, served by the local server at `base`. */
export function fontFaces(base) {
  return Object.entries(ART_FONTS)
    .flatMap(([family, [pkg, weights]]) =>
      weights.map(
        (w) => `@font-face{font-family:'${family}';font-weight:${w};src:url(${base}/__fonts/${pkg}/files/${pkg}-latin-${w}-normal.woff2) format('woff2')}`
      )
    )
    .join('\n')
}

/** The event an art page is sent once its fonts have loaded: draw canvas text again when it arrives. */
export const ART_READY = 'art:ready'

/**
 * Tell an art page its fonts are in, then give it two frames to draw. A page that drew its canvas
 * once at load drew the text in a fallback font: the bundled fonts' @font-face rules are only
 * added after load. It is sent `art:ready`, and a `resize` for pages that already redraw on that.
 * Call it after the fonts have loaded and before the screenshot.
 */
export function redrawAfterFonts(page) {
  return page.evaluate(async (ready) => {
    window.dispatchEvent(new Event(ready))
    window.dispatchEvent(new Event('resize'))
    const frame = () => new Promise((done) => requestAnimationFrame(done))
    // A page that isn't being painted gets no frames: don't wait for ever.
    await Promise.race([frame().then(frame), new Promise((done) => setTimeout(done, 500))])
  }, ART_READY)
}

/** The bundled families as a sentence fragment, for messages: `Anton`, `Bangers`, … */
export const bundledFontList = () => Object.keys(ART_FONTS).sort((a, b) => a.localeCompare(b)).map((f) => `\`${f}\``).join(', ')

/**
 * The fonts an art page asks for that it can't have, as [{ family, declared }]. Call it once the
 * page's fonts have loaded. A piece of text is judged by the first family it names: that is the
 * one it means to be drawn in, and it must be a font that loaded from a file (a bundled one, or
 * the art's own @font-face). `declared` says the art has an @font-face for it whose file didn't
 * load. Text that names no font, or a generic one (`sans-serif`), is left alone, as is text drawn
 * on a canvas, which can't be seen from here.
 */
export function missingFonts(page) {
  return page.evaluate(() => {
    const GENERIC = new Set(['serif', 'sans-serif', 'monospace', 'cursive', 'fantasy', 'system-ui', 'ui-serif', 'ui-sans-serif', 'ui-monospace', 'ui-rounded', 'math', 'emoji', 'fangsong'])
    const SKIP = new Set(['style', 'script', 'title', 'desc', 'metadata', 'head', 'noscript', 'template'])
    const first = (list) => (list ?? '').split(',')[0].trim().replace(/^['"]|['"]$/g, '')
    const faces = [...document.fonts]
    const loaded = new Set(faces.filter((f) => f.status === 'loaded').map((f) => first(f.family).toLowerCase()))
    const declared = new Set(faces.map((f) => first(f.family).toLowerCase()))

    // What text with no font-family of its own computes to: the browser's default, which nobody asked for.
    const root = document.body ?? document.documentElement
    const probe = document.createElementNS(root.namespaceURI, root.namespaceURI === 'http://www.w3.org/2000/svg' ? 'text' : 'span')
    probe.style.fontFamily = 'initial'
    root.appendChild(probe)
    const fallback = first(getComputedStyle(probe).fontFamily).toLowerCase()
    probe.remove()

    const missing = new Map()
    const walker = document.createTreeWalker(document.documentElement, NodeFilter.SHOW_TEXT)
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const el = node.parentElement
      if (!el || !node.nodeValue.trim() || el.closest([...SKIP].join(','))) continue
      const family = first(getComputedStyle(el).fontFamily)
      const key = family.toLowerCase()
      if (!key || GENERIC.has(key) || key === fallback || loaded.has(key)) continue
      missing.set(key, { family, declared: declared.has(key) })
    }
    return [...missing.values()]
  })
}

/** One line per missing font, for the check: what is wrong with `source` and the two ways to fix it. */
export function fontProblems(source, missing, docsUrl) {
  return missing.map(({ family, declared }) =>
    declared
      ? `${source} uses the font "${family}", but the file its @font-face names didn't load: point \`src: url(...)\` at a font file in the game's repo, relative to ${source}`
      : `${source} uses the font "${family}", which isn't available when the art is rendered, so the text would be drawn in another font. Use a bundled font (${bundledFontList()}), or add the font's file to the game's repo with an @font-face for it in ${source}: ${docsUrl}`
  )
}
