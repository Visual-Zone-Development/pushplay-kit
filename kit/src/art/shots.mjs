// <kit> art-shots [game-id]   (the id only in a repo with several games in games/)
// Renders a game's art to PNG so you (or the agent) can look at it: every shape the build makes
// (cover, hero, banner, landscape) from the file it is drawn from, exactly as the build draws it,
// plus a thumbnail of the cover at library-tile size, and every other .html and .svg page in the
// game's art/ folder (a gallery, say) at its own size. Needs no API key. Output: the kit's scratch
// folder (printed), outside the repo.
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import { artSource, launchBrowser, renderArt } from '../pipeline.mjs'
import { serve } from '../server.mjs'
import { ART, ART_FONTS, ART_SHAPES, CMD } from '../config.mjs'
import { findGame, layout, listGames, outDir } from '../repo.mjs'

// A one-game repo needs no id: the game is the repo.
const id = process.argv[2] ?? (layout() === 'single' ? listGames()[0]?.id : undefined)
const game = id && findGame(id)
if (!game) {
  console.error(id ? `No game "${id}" here.` : `Usage: ${CMD} art-shots <game-id>   (repos with several games)`)
  process.exit(1)
}
const artDir = join(game.dir, 'art')
const manifest = JSON.parse(readFileSync(game.manifestPath, 'utf8'))
// The files the shapes are drawn from (the game page's art.screenshots and art.clip are not shapes).
const inUse = new Set(ART_SHAPES.map((shape) => artSource(manifest, shape)).filter((p) => typeof p === 'string').map((p) => p.replace(/^art\//, '')))
// Other pages: any .html or .svg in art/ that no shape uses and isn't named after a shape (an old cover.svg next to cover.html).
const shapeName = new RegExp(`^(${ART_SHAPES.join('|')})\\.`, 'i')
const pages = existsSync(artDir) ? readdirSync(artDir).filter((f) => /\.(html|svg)$/i.test(f) && !inUse.has(f) && !shapeName.test(f)) : []
const out = join(outDir(id), '__shots')
mkdirSync(out, { recursive: true })

const kitRequire = createRequire(import.meta.url)
const fontsource = dirname(dirname(kitRequire.resolve('@fontsource/rubik/package.json')))
const server = await serve({ '/__src/': game.dir, '/__fonts/': fontsource })
const fontCss = Object.entries(ART_FONTS)
  .flatMap(([family, [pkg, weights]]) => weights.map((w) => `@font-face{font-family:'${family}';font-weight:${w};src:url(${server.url}/__fonts/${pkg}/files/${pkg}-latin-${w}-normal.woff2) format('woff2')}`))
  .join('\n')

const browser = await launchBrowser()
const written = []
try {
  for (const shape of ART_SHAPES) {
    const source = artSource(manifest, shape)
    const { width, height } = ART[shape]
    if (!source) {
      console.log(`  ${shape} (${width}×${height}): no art for it, so the build makes it from the game's screenshot`)
      continue
    }
    const target = join(out, `${shape}.png`)
    const errors = []
    await renderArt(browser, server, manifest, shape, target, { errors })
    written.push(target)
    console.log(`  ${shape} (${width}×${height}): from ${source}${manifest.art?.[shape] ? '' : ' (the hero)'}`)
    for (const e of errors) console.warn(`  ! ${source} as the ${shape}: ${e}`)
    if (shape === 'cover') {
      // The library shows covers at about 216×150: judge it at that size too.
      const small = await browser.newPage({ viewport: { width: 216, height: 150 } })
      await small.setContent(`<style>html,body{margin:0}</style><img src="data:image/png;base64,${readFileSync(target).toString('base64')}" style="width:216px;height:150px;display:block">`)
      await small.locator('img').evaluate((img) => img.decode())
      const thumb = join(out, 'cover-thumb.png')
      await small.screenshot({ path: thumb })
      await small.close()
      written.push(thumb)
    }
  }

  for (const file of pages) {
    const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 })
    const errors = []
    page.on('pageerror', (e) => errors.push(e.message))
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
    await page.goto(`${server.url}/__src/art/${encodeURI(file)}`, { waitUntil: 'load' })
    await page.evaluate(async (css) => {
      const doc = document.documentElement
      const svg = doc.namespaceURI === 'http://www.w3.org/2000/svg'
      const style = svg ? document.createElementNS('http://www.w3.org/2000/svg', 'style') : document.createElement('style')
      style.textContent = css
      ;(document.head ?? doc).appendChild(style)
      await Promise.all([...document.fonts].map((f) => f.load().catch(() => {})))
      await document.fonts.ready
    }, fontCss)
    // These pages may be bigger than the default viewport: grow to fit.
    const box = await page.evaluate(() => ({ width: document.documentElement.scrollWidth, height: document.documentElement.scrollHeight }))
    await page.setViewportSize(box)
    await page.waitForTimeout(150)
    const target = join(out, file.replace(/\.\w+$/, '.png'))
    writeFileSync(target, await page.screenshot({ type: 'png' }))
    written.push(target)
    for (const e of errors) console.warn(`  ! ${file}: ${e}`)
    await page.close()
  }
} finally {
  await browser.close()
  await server.close()
}
console.log(`Rendered ${written.length} image(s). Open them and look:`)
for (const f of written) console.log(`  ${f}`)
