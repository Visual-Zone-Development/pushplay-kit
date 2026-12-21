// The fonts a game's art may use: the bundled ones (ART_FONTS), a font file the game brings
// itself, and the check's error for a font that is neither.
import { execFileSync, spawnSync } from 'node:child_process'
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { ART_READY, FONTSOURCE } from './art/fonts.mjs'
import { ART_FONTS, INDEX_ASSET, MANIFEST_FILE } from './config.mjs'
import { launchBrowser, renderArt } from './pipeline.mjs'
import { serve } from './server.mjs'

const SRC = import.meta.dirname
const REPO = join(SRC, '../..')
const families = Object.keys(ART_FONTS)

const write = (file, contents) => {
  mkdirSync(dirname(file), { recursive: true })
  writeFileSync(file, typeof contents === 'string' ? contents : JSON.stringify(contents, null, 2))
}
const svg = (inner) => `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="1800" viewBox="0 0 1200 1800"><rect width="1200" height="1800" fill="#123"/>${inner}</svg>`
const text = (family, y = 300) => `<text x="60" y="${y}" font-size="60" fill="#fff" font-family="${family}">Title</text>`

describe('the bundled art fonts', () => {
  it('cover at least 15 families, each with its font files installed', () => {
    expect(families.length).toBeGreaterThanOrEqual(15)
    for (const [family, [pkg, weights]] of Object.entries(ART_FONTS)) {
      for (const weight of weights) expect(existsSync(join(FONTSOURCE, pkg, 'files', `${pkg}-latin-${weight}-normal.woff2`)), `${family} ${weight}`).toBe(true)
    }
  })

  it('are all under the SIL Open Font License, and each is listed in the kit with its copyright', () => {
    const licences = readFileSync(join(SRC, 'art/FONT-LICENSES.md'), 'utf8')
    expect(licences).toMatch(/SIL OPEN FONT LICENSE Version 1\.1/)
    for (const [family, [pkg]] of Object.entries(ART_FONTS)) {
      expect(readFileSync(join(FONTSOURCE, pkg, 'LICENSE'), 'utf8'), `${family} must be under the OFL`).toMatch(/SIL OPEN FONT LICENSE Version 1\.1/i)
      expect(licences, `art/FONT-LICENSES.md has no line for ${family}`).toContain(`| ${family} | \`@fontsource/${pkg}\` | Copyright`)
    }
  })

  it('are each named where people and agents are told what they may use', () => {
    for (const file of ['docs/pushplay-build.md', 'plugins/pushplay/skills/cover-art/SKILL.md', 'plugins/pushplay/skills/pushplay-runtime/references/craft/art-direction.md']) {
      const page = readFileSync(join(REPO, file), 'utf8')
      for (const family of families) expect(page, `${file} doesn't name ${family}`).toContain(`\`${family}\``)
    }
  })
})

describe('fonts when art is rendered', () => {
  let dir, server, browser
  const manifestFor = (cover) => ({ id: 'fonts', name: 'Fonts', art: { cover } })
  const render = (cover) => renderArt(browser, server, manifestFor(cover), 'cover', join(dir, 'out.png'))

  beforeAll(async () => {
    dir = mkdtempSync(join(tmpdir(), 'kit-art-fonts-'))
    server = await serve({ '/__src/': dir, '/__fonts/': FONTSOURCE })
    browser = await launchBrowser()
  })
  afterAll(async () => {
    await browser?.close()
    await server?.close()
  })

  it('draws every bundled font, in SVG and in HTML art', async () => {
    write(join(dir, 'art/all.svg'), svg(families.map((family, i) => text(`'${family}', sans-serif`, 70 + i * 70)).join('')))
    expect(await render('art/all.svg')).toEqual([])
    write(join(dir, 'art/all.html'), `<body style="margin:0;background:#123;color:#fff">${families.map((family) => `<p style="font:40px '${family}'">Title</p>`).join('')}</body>`)
    expect(await render('art/all.html')).toEqual([])
  }, 60_000)

  it('leaves alone text that names no font, or only a generic one', async () => {
    write(join(dir, 'art/plain.svg'), svg(`<text x="60" y="200" font-size="60" fill="#fff">Title</text>${text('sans-serif', 400)}`))
    expect(await render('art/plain.svg')).toEqual([])
  }, 60_000)

  it('reports a font that is not bundled, with the fonts that are and where to read more', async () => {
    write(join(dir, 'art/impact.svg'), svg(text(`'Impact', 'Bungee', sans-serif`)))
    const problems = await render('art/impact.svg')
    expect(problems).toHaveLength(1)
    expect(problems[0]).toMatch(/^art\/impact\.svg uses the font "Impact", which isn't available when the art is rendered/)
    for (const family of families) expect(problems[0]).toContain(`\`${family}\``)
    expect(problems[0]).toMatch(/@font-face.*docs\/pushplay-build\.md/)
    // A fallback that isn't there is fine: only the font the text asks for first is the one it is drawn in.
    write(join(dir, 'art/fallback.svg'), svg(text(`'Bungee', 'Impact', sans-serif`)))
    expect(await render('art/fallback.svg')).toEqual([])
  }, 60_000)

  it("draws a font file from the game's own repo, and reports one whose file isn't there", async () => {
    // Any font file will do as "the game's own": a weight of a bundled family that the kit doesn't load.
    mkdirSync(join(dir, 'fonts'), { recursive: true })
    copyFileSync(join(FONTSOURCE, 'chakra-petch/files/chakra-petch-latin-300-normal.woff2'), join(dir, 'fonts/house.woff2'))
    const own = (url) => svg(`<style>@font-face{font-family:'House Title';src:url(${url}) format('woff2')}</style>${text(`'House Title', sans-serif`)}`)
    write(join(dir, 'art/own.svg'), own('../fonts/house.woff2'))
    expect(await render('art/own.svg')).toEqual([])
    write(join(dir, 'art/lost.svg'), own('../fonts/nowhere.woff2'))
    const problems = await render('art/lost.svg')
    expect(problems).toHaveLength(1)
    expect(problems[0]).toMatch(/^art\/lost\.svg uses the font "House Title", but the file its @font-face names didn't load/)
  }, 60_000)
})

describe('canvas text in HTML art', () => {
  let dir, server, browser
  const render = async (file) => {
    const target = join(dir, file.replace(/\W/g, '-') + '.png')
    expect(await renderArt(browser, server, { id: 'canvas', name: 'Canvas', art: { cover: file } }, 'cover', target)).toEqual([])
    return readFileSync(target)
  }
  // A page that draws its title on a canvas in `font`. `script` says when: as it loads, unless told otherwise.
  const canvasPage = (font, script = 'draw()') =>
    `<body style="margin:0"><canvas id="c" width="720" height="500"></canvas><script>
      function draw() { const x = c.getContext('2d'); x.fillStyle = '#123'; x.fillRect(0, 0, 720, 500); x.fillStyle = '#fff'; x.font = "90px ${font}"; x.fillText('Title', 60, 280) }
      ${script}
    </script></body>`
  const BUNGEE = `'Bungee', sans-serif`

  beforeAll(async () => {
    dir = mkdtempSync(join(tmpdir(), 'kit-art-canvas-'))
    server = await serve({ '/__src/': dir, '/__fonts/': FONTSOURCE })
    browser = await launchBrowser()
    // What to compare with: the title drawn only after the page loaded the font file itself, and the title in the fallback font.
    write(join(dir, 'art/loaded.html'), canvasPage(BUNGEE, `new FontFace('Bungee', 'url(/__fonts/bungee/files/bungee-latin-400-normal.woff2)').load().then((f) => (document.fonts.add(f), draw()))`))
    write(join(dir, 'art/fallback.html'), canvasPage('sans-serif'))
    write(join(dir, 'art/ready.html'), canvasPage(BUNGEE, `draw(); addEventListener('${ART_READY}', draw)`))
    write(join(dir, 'art/resize.html'), canvasPage(BUNGEE, `draw(); addEventListener('resize', draw)`))
    write(join(dir, 'art/once.html'), canvasPage(BUNGEE))
  })
  afterAll(async () => {
    await browser?.close()
    await server?.close()
  })

  it('is drawn in a bundled font by a page that draws at load and again on art:ready', async () => {
    const [loaded, fallback, ready] = [await render('art/loaded.html'), await render('art/fallback.html'), await render('art/ready.html')]
    expect(loaded.equals(fallback), 'the bundled font and the fallback should not look alike').toBe(false)
    expect(ready.equals(loaded)).toBe(true)
  }, 60_000)

  it('is drawn in a bundled font by a page that already redraws on resize', async () => {
    expect((await render('art/resize.html')).equals(await render('art/loaded.html'))).toBe(true)
  }, 60_000)

  it('stays in the fallback font on a page that draws once and never again', async () => {
    expect((await render('art/once.html')).equals(await render('art/fallback.html'))).toBe(true)
  }, 60_000)
})

describe('the check', () => {
  it('fails a game whose cover names a font that is not available, once for each file', () => {
    const root = mkdtempSync(join(tmpdir(), 'kit-repo-'))
    write(join(root, 'index.html'), `<canvas id=c width=320 height=200></canvas><script>const x=c.getContext('2d');x.fillStyle='#f80';x.fillRect(20,20,120,80)</script>`)
    write(join(root, 'art/cover.svg'), svg(text(`'Bungee'`)))
    write(join(root, 'art/hero.svg'), svg(text(`'Comic Sans MS'`)))
    write(join(root, MANIFEST_FILE), {
      id: 'wrong-font',
      name: 'Wrong Font',
      description: 'A fixture game whose hero names a font that is not there.',
      entry: { web: 'index.html' },
      tags: ['test'],
      inputs: ['gamepad', 'keyboard', 'mouse', 'touch'],
      art: { cover: 'art/cover.svg', hero: 'art/hero.svg' }
    })
    execFileSync('git', ['init', '-q', '-b', 'main'], { cwd: root })
    execFileSync('git', ['-c', 'user.email=t@t', '-c', 'user.name=t', 'commit', '-q', '--allow-empty', '-m', 'init'], { cwd: root })
    const work = join(root, '.kit-test/.work')
    const result = spawnSync('node', [join(SRC, 'ci.mjs')], { cwd: root, encoding: 'utf8', env: { ...process.env, KIT_REPO_ROOT: root, KIT_WORK_DIR: work, KIT_SKIP_TV: '1', DRY_RUN: '1', BUILD_ALL: 'true' } })
    expect(result.status, result.stdout + result.stderr).toBe(1)
    const message = JSON.parse(readFileSync(join(work, 'release', INDEX_ASSET), 'utf8')).games['wrong-font'].error.message
    expect(message).toMatch(/art\/hero\.svg uses the font "Comic Sans MS", which isn't available/)
    // The hero's file also draws the banner and the landscape: it is still said once.
    expect(message.match(/Comic Sans MS/g)).toHaveLength(1)
    expect(message).not.toMatch(/art\/cover\.svg/)
  }, 120_000)
})
