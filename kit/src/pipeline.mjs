import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { chmodSync, closeSync, copyFileSync, cpSync, existsSync, mkdirSync, openSync, readdirSync, readFileSync, readSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { basename, join, relative } from 'node:path'
import { chromium } from 'playwright'
import { ART, ART_FROM_HERO, ART_SHAPES, ART_WARN_BYTES, brand, CHECK_RUN_MS, CMD, CHECK_FIRST_PICTURE_MS, DOCS_URL, MANIFEST_FILE, NET_MEET_MS, NET_PLAY_MS, NET_START_MS, NET_STATE_MS, NET_ANSWER_MS, NET_WARN_BYTES_PER_SEC, ONLINE_RUNTIME_FILES, PARTY_RUNTIME_FILES, PHONE_MIN_TEXT_PX, phonePolicy, RUNTIME_FILES, RUNTIME_HEADER_RE, SHOT, VIEWPORT, VIEWPORT_DENSE, VIEWPORT_PHONE } from './config.mjs'
import { fontFaces, fontProblems, FONTSOURCE, missingFonts, redrawAfterFonts } from './art/fonts.mjs'
import { startLocalRelay } from './local-relay.mjs'
import { buildZipName, isBuildZipOf } from './old-builds.mjs'
import { PLATFORMS, releaseFolder } from './release-files.mjs'
import { buildMode, display, distDir, GameError, ignored, ignorePatterns, inside, npmSpawn, outDir, quote, readManifest, ROOT, usesMotion, usesPhonePads, validateManifest, WORK_DIR } from './repo.mjs'
import { serve } from './server.mjs'
import { tvCheck, tvSkipped } from './tv-pass.mjs'

/** Generated art lives here inside each build, away from the game's own asset folders. */
export const ART_DIR = '__art'
/** Never shipped: tooling, dependencies, VCS, and the kit itself (dot-folders are skipped too). */
const SKIP = new Set(['node_modules', 'dist', 'package.json', 'package-lock.json', 'README.md', 'LICENSE', MANIFEST_FILE])

/**
 * Headless Chromium. Where Playwright's browser download is blocked (some sandboxes), point
 * KIT_BROWSER at an installed Chrome or Chromium and the check uses that instead.
 */
export function launchBrowser() {
  // SwiftShader gives headless Chromium software WebGL, so three.js/WebGL games can be checked in CI.
  return chromium.launch({
    executablePath: process.env.KIT_BROWSER || undefined,
    args: [
      '--autoplay-policy=no-user-gesture-required',
      '--use-angle=swiftshader',
      '--enable-unsafe-swiftshader',
      // 2D canvas on the CPU: through the software GPU, glow and blend effects take seconds a
      // frame on a CI runner. WebGL still uses SwiftShader.
      '--disable-accelerated-2d-canvas',
      // The online check runs two copies at once; neither may be throttled as a background window.
      '--disable-background-timer-throttling',
      '--disable-renderer-backgrounding',
      '--disable-backgrounding-occluded-windows'
    ]
  })
}

/**
 * Build one game end to end: validate → build → headless play check → art → package.
 * Throws GameError listing every problem if the game isn't shippable.
 * `beforePack(out, manifest)` runs on the finished build just before it's zipped; it may return warnings.
 *
 * The result also says what the launcher's labels are worked out from: `tv` (the TV pass, which is
 * earned and never fails the build: tv-pass.mjs), `phonePads` (the game takes phones through
 * phone-pads.js, and its check passed) and `motion` (it has the kit's motion.js).
 */
export async function buildGame(game, browser, { pack = true, beforePack } = {}) {
  const { id } = game
  const manifest = readManifest(game)
  const { errors, warnings, share } = validateManifest(game, manifest)
  if (errors.length) throw new GameError(id, errors.join('\n'))

  const out = outDir(id)
  rmSync(out, { recursive: true, force: true })
  mkdirSync(out, { recursive: true })

  // 1. Build. A game on the kit's runtime files gets the kit's conventions checked; any other
  // game (its own engine, an engine's export) only what the launcher needs of it.
  const kit = usesKitRuntime(game)
  const mode = buildMode(game, manifest)
  const { webEntry, natives } = buildFiles(game, manifest, out)
  if (mode === 'release' && !webEntry && !Object.keys(natives).length) {
    warnings.push(`the game's files come from the repo's normal releases, so they aren't checked here: only ${display(game.manifestPath)} and the art are. The launcher plays the newest release as it is`)
    return { id, manifest, out, files: {}, warnings, share, platforms: [], fromRelease: true, tv: tvSkipped('its files come from the repo\'s normal releases'), phonePads: false, motion: false }
  }
  const prebuilt = mode === 'outputs' || mode === 'release'
  const source = sourceChecks(game, manifest, { kit, scan: !prebuilt })
  warnings.push(...source.warnings)
  if (source.errors.length) throw new GameError(id, source.errors.join('\n'))
  const platforms = [...(webEntry ? ['web'] : []), ...Object.keys(natives)]
  /** The manifest each build ships with: no build settings, its own entry, the rendered art. */
  const { $schema: _schema, build: _build, release: _release, ...rest } = manifest
  const shippedFor = (entry, art) => ({ ...rest, entry, ...(art ? { art } : {}) })
  /** The game page's media, as the manifest names it (validateManifest checked every file). */
  const shots = manifest.art?.screenshots ?? []
  const clip = manifest.art?.clip ?? null

  // 2. Play it headlessly (online games against a local relay, then two copies together), 3. render art
  mkdirSync(join(out, ART_DIR), { recursive: true })
  if (!browser) {
    // No headless browser here (its download was blocked): the static checks above still ran.
    warnings.push('no headless browser, so the play passes (controller, keyboard, mouse, touch, phone), the art and the screenshot were skipped. Run `' + CMD + ' setup` (or set KIT_BROWSER to a Chrome/Chromium executable) to run them; GitHub Actions runs them on push')
    return { id, manifest: shippedFor(webEntry ? { web: webEntry } : Object.fromEntries(Object.entries(natives).map(([p, n]) => [p, n.entry]))), out, files: {}, warnings, share, platforms, skipped: true, tv: tvSkipped('no headless browser'), phonePads: false, motion: false }
  }
  // Give the starter the same game identity in checks and in the packaged build.
  if (webEntry) writeFileSync(join(out, MANIFEST_FILE), JSON.stringify(shippedFor({ web: webEntry })))
  const net = webEntry && manifest.online ? netLibrary(game.dir) : null
  if (net) warnings.push(...net.warnings)
  const phonePads = Boolean(webEntry && !manifest.party && usesPhonePads(game.dir))
  const motion = Boolean(webEntry && usesMotion(game.dir))
  let tv = tvSkipped('only web builds are played')
  const relay = webEntry && (net || manifest.party || phonePads) ? await startLocalRelay() : null
  // The game's pages carry the phone app's policy as report-only: what phones would block is a ⚠.
  const policy = phonePolicy(relay ? [relay.url, relay.url.replace(/^ws/, 'http')] : [])
  const server = await serve({ '/': out, '/__src/': game.dir, '/__fonts/': FONTSOURCE }, relay ? { '/__net.json': JSON.stringify({ url: relay.url }) } : {}, { isolated: manifest.web?.isolated, policy })
  try {
    if (webEntry) {
      const play = await playCheck(browser, server, out, webEntry, manifest, { kit, hints: kit || !prebuilt })
      let partyBack = null
      if (manifest.party && !play.errors.length) {
        const phones = await partyCheck(browser, server, webEntry, relay, manifest)
        play.errors.push(...phones.errors)
        play.warnings.push(...phones.warnings)
        partyBack = phones.back ?? null
      }
      if (phonePads && !play.errors.length) {
        const phones = await phonePadCheck(browser, server, webEntry, relay)
        play.errors.push(...phones.errors)
        play.warnings.push(...phones.warnings)
      }
      if (net && !play.errors.length) {
        const together = await netCheck(browser, server, webEntry, relay)
        play.errors.push(...together.errors)
        play.warnings.push(...together.warnings)
      }
      warnings.push(...play.warnings)
      if (play.errors.length) throw new GameError(id, play.errors.join('\n'))
      // The game is shippable. Last, the one pass that is earned: whatever it finds, the build goes on.
      // KIT_SKIP_TV leaves it out (the kit's own tests, or a quick local check): skipped never earns the label.
      tv = process.env.KIT_SKIP_TV ? tvSkipped('KIT_SKIP_TV is set') : await tvCheck(browser, { url: `${server.url}/${webEntry}`, manifest, dir: game.dir, phonePads, partyBack })
    }
    const artProblems = []
    for (const kind of ART_SHAPES) artProblems.push(...(await renderArt(browser, server, manifest, kind, join(out, ART_DIR, `${kind}.png`))))
    // The hero's file also draws the banner and the landscape: say each thing once.
    if (artProblems.length) throw new GameError(id, [...new Set(artProblems)].join('\n'))
    // The game page's screenshots, each fitted to SHOT as a JPEG, and its clip as it is (validateManifest checked its size).
    for (const [i, rel] of shots.entries()) {
      const size = await renderShot(browser, server, rel, join(out, ART_DIR, `shot-${i + 1}.jpg`))
      warnings.push(...shotWarnings(rel, size))
    }
    if (clip) copyFileSync(inside(game.dir, clip), join(out, ART_DIR, 'clip.webm'))
  } finally {
    await server.close()
    await relay?.close()
  }
  warnings.push(...artSizeWarnings(out))
  if (Object.keys(natives).length) warnings.push(`${Object.keys(natives).join(', ')} not played: only web builds are play-tested`)
  // The launcher serves pre-compressed files as what they hold; the phone app's game view can't.
  if (webEntry && hasPrecompressed(out)) warnings.push(`this web build has pre-compressed files (.br or .gz). They play in the launcher but not in the phone app: export without compression (Unity: Compression Format "Disabled", or turn on Decompression Fallback) if the game should play on phones`)

  // 4. The manifest the launcher sees: built entry and generated art. The game's own screenshots
  // when it has some, else the one the controller pass took (a launcher before v43 reads that one).
  const shotFiles = shots.map((_, i) => `${ART_DIR}/shot-${i + 1}.jpg`)
  const art = {
    ...Object.fromEntries(ART_SHAPES.map((kind) => [kind, `${ART_DIR}/${kind}.png`])),
    ...(shotFiles.length ? { screenshots: shotFiles } : webEntry ? { screenshots: [`${ART_DIR}/screenshot.png`] } : {}),
    ...(clip ? { clip: `${ART_DIR}/clip.webm` } : {})
  }
  const shipped = shippedFor(webEntry ? { web: webEntry } : Object.fromEntries(Object.entries(natives).map(([p, n]) => [p, n.entry])), art)
  if (webEntry) {
    writeFileSync(join(out, MANIFEST_FILE), JSON.stringify(shipped, null, 2) + '\n')
    if (beforePack) warnings.push(...((await beforePack(out, shipped, game)) ?? []))
  }

  return { id, manifest: shipped, out, platforms, files: pack ? packageGame(id, out, { web: Boolean(webEntry), natives, shippedFor, art, shots: shots.length, clip: Boolean(clip) }) : {}, warnings, share, tv, phonePads, motion }
}

/**
 * Step 1 of a build: make the game's files and put the web build in `out`. Returns the web
 * build's entry (null without one) and each native platform's folder and entry. A game that plays
 * from its releases with no release files here returns neither. Throws GameError for a build
 * that didn't make what the manifest says.
 */
export function buildFiles(game, manifest, out) {
  const { id } = game
  const mode = buildMode(game, manifest)
  const command = manifest.build?.command
  let webEntry = null
  let webDir = null
  const natives = {}
  if (mode === 'release') {
    // The files are the zips on the repo's normal releases. The shared build fetches them when a
    // release is published; anywhere else there is nothing to play, only the manifest and art to check.
    const problems = []
    for (const platform of PLATFORMS) {
      const dir = releaseFolder(WORK_DIR, id, platform)
      if (!dir) continue
      const entry = manifest.entry?.[platform] ?? findEntry(platform, dir)
      if (!entry) {
        problems.push(`the ${platform} zip from the release has no single obvious ${platform === 'web' ? 'index.html' : 'program'} in it: say which file starts the game with "entry": { "${platform}": "<file>" }`)
        continue
      }
      const file = inside(dir, entry)
      if (!file || !existsSync(file)) problems.push(`entry.${platform} "${entry}" isn't in the ${platform} zip from the release`)
      else if (platform === 'web') [webDir, webEntry] = [dir, entry]
      else if (notAProgram(platform, file)) problems.push(`entry.${platform} "${entry}" ${notAProgram(platform, file)}`)
      else natives[platform] = { dir, entry }
    }
    if (problems.length) throw new GameError(id, problems.join('\n'))
    if (!webEntry && !Object.keys(natives).length) return { webEntry, natives }
    if (!webEntry && !(manifest.art?.cover && manifest.art?.hero)) {
      throw new GameError(id, `to publish a ${brand.name} build of a game with no web build, add art.cover and art.hero (there is no screenshot to make them from)`)
    }
    if (webDir) cpSync(webDir, out, { recursive: true })
  } else if (mode === 'outputs') {
    if (command) runCommand(game, command)
    const problems = []
    for (const [platform, rel] of Object.entries(manifest.build.outputs)) {
      const dir = inside(game.dir, rel)
      const entry = manifest.entry[platform]
      if (!dir || !existsSync(dir) || !statSync(dir).isDirectory()) {
        problems.push(`build.outputs.${platform}: the folder "${rel}" doesn't exist${command ? ` after \`${command}\`` : '. Commit it, make it with "build": { "command": "…" }, or upload it from your own workflow before this one runs'}`)
        continue
      }
      const file = inside(dir, entry)
      if (!file || !existsSync(file)) {
        problems.push(`entry.${platform} "${entry}" isn't in ${rel}`)
        continue
      }
      if (platform === 'web') continue
      const wrong = notAProgram(platform, file)
      if (wrong) problems.push(`entry.${platform} "${entry}" ${wrong}`)
      else natives[platform] = { dir, entry }
    }
    if (problems.length) throw new GameError(id, problems.join('\n'))
    if (manifest.build.outputs.web) {
      cpSync(inside(game.dir, manifest.build.outputs.web), out, { recursive: true })
      webEntry = manifest.entry.web
    }
  } else if (mode === 'npm') {
    runBuild(game, command)
    const built = join(game.dir, manifest.build?.output ?? 'dist')
    if (!existsSync(join(built, 'index.html'))) throw new GameError(id, `the build didn't produce ${display(built)}/index.html`)
    cpSync(built, out, { recursive: true })
    webEntry = 'index.html'
  } else {
    if (command) runCommand(game, command)
    webEntry = manifest.entry.web
    if (!existsSync(join(game.dir, webEntry))) throw new GameError(id, `entry.web "${webEntry}" doesn't exist${command ? ` after \`${command}\`` : ''}`)
    // The game page's screenshots and clip reach the build as __art/shot-N.jpg and __art/clip.webm,
    // not twice; the shot list they were taken from is never shipped.
    const media = [...(manifest.art?.screenshots ?? []), ...(manifest.art?.clip ? [manifest.art.clip] : []), 'art/shots.json']
    const skip = new Set(media.map((rel) => inside(game.dir, rel)).filter(Boolean).map((file) => relative(game.dir, file).replaceAll('\\', '/')))
    copyGameFiles(game.dir, out, ignorePatterns(game), '', skip)
  }
  return { webEntry, natives }
}

/**
 * Copy a game without a build step. Hand-rolled because in a single-game repo the output folder
 * sits inside the game folder (under the hidden kit dir), which cpSync refuses even with a filter.
 */
function copyGameFiles(from, to, patterns = [], rel = '', skip = new Set()) {
  mkdirSync(to, { recursive: true })
  for (const entry of readdirSync(from, { withFileTypes: true })) {
    if (entry.name.startsWith('.') || SKIP.has(entry.name)) continue
    const path = rel ? `${rel}/${entry.name}` : entry.name
    if (ignored(path, patterns, entry.isDirectory()) || skip.has(path)) continue
    const src = join(from, entry.name)
    if (entry.isDirectory()) copyGameFiles(src, join(to, entry.name), patterns, path, skip)
    else if (entry.isFile()) copyFileSync(src, join(to, entry.name))
  }
}

/**
 * Runs in the page (addInitScript): records every fillText drawn smaller than `min` game units of a
 * 720-wide (short side) space in window.__kitSmallText, for the phone passes.
 */
function smallTextProbe(min) {
  // Every fillText, with its size in game units of a 720-wide (short side) space: font px ×
  // the context's scale → canvas px, then relative to the canvas' short side.
  const small = (window.__kitSmallText = new Map())
  const proto = CanvasRenderingContext2D.prototype
  const original = proto.fillText
  proto.fillText = function (text, ...rest) {
    try {
      const px = parseFloat(String(this.font).match(/(\d+(?:\.\d+)?)px/)?.[1] ?? '0')
      const m = this.getTransform()
      const scale = Math.hypot(m.a, m.b) || 1
      const short = Math.min(this.canvas.width, this.canvas.height) || 1
      const game = (px * scale * 720) / short
      const s = String(text).trim()
      if (px > 0 && s && game < min) {
        const key = this.font
        const seen = small.get(key)
        if (!seen) small.set(key, { font: this.font, game, samples: [s.slice(0, 40)] })
        else if (seen.samples.length < 3 && !seen.samples.includes(s.slice(0, 40))) seen.samples.push(s.slice(0, 40))
      }
    } catch {
      /* measuring only */
    }
    return original.call(this, text, ...rest)
  }
}

/** The phone passes' line about text drawn too small (smallTextProbe), or '' when there is none. */
async function smallText(page) {
  const small = await page.evaluate(() => [...window.__kitSmallText.values()]).catch(() => [])
  if (!small.length) return ''
  const list = small
    .slice(0, 5)
    .map((t) => `${Math.round(t.game)}px (font "${t.font}", e.g. ${t.samples.map((x) => `"${x}"`).join(', ')})`)
    .join('; ')
  return `on a phone, text is drawn too small to read: ${list}${small.length > 5 ? ` and ${small.length - 5} more` : ''}. Phone games keep every fillText at ${PHONE_MIN_TEXT_PX}px or more, measured in game units of a 720-wide space (settings.data.textScale applies on top). Prompts: drawPrompts(…, { size: 44 }); menus: menu.draw(ctx, '600 40px system-ui')`
}

/**
 * A phone game played with a controller paired to the phone: "phone" in the manifest, "gamepad" and
 * no "touch" in "inputs". The phone pass then plays it with a controller (device-gate.js asks for one).
 */
export function phoneByController(manifest) {
  const inputs = manifest?.inputs
  return Boolean(manifest?.phone) && Array.isArray(inputs) && inputs.includes('gamepad') && !inputs.includes('touch')
}

/** True when the game is built on the kit's runtime modules (it has one, with the runtime header). */
export function usesKitRuntime(game) {
  for (const dir of [game.dir, join(game.dir, 'src')]) {
    for (const name of RUNTIME_FILES) {
      const file = join(dir, name)
      if (existsSync(file) && RUNTIME_HEADER_RE.test(readFileSync(file, 'utf8').slice(0, 200))) return true
    }
  }
  return false
}

/** Whether a built web game holds files compressed ahead of time (game.wasm.br, data.unityweb.gz …). */
function hasPrecompressed(dir, depth = 0) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      if (depth < 4 && !entry.name.startsWith('__') && hasPrecompressed(join(dir, entry.name), depth + 1)) return true
    } else if (/\.[a-z0-9]+\.(br|gz)$/i.test(entry.name)) return true
  }
  return false
}

/** The file that starts a build nobody named an entry for: index.html, or the only program at the top of the folder. */
function findEntry(platform, dir) {
  if (platform === 'web') return existsSync(join(dir, 'index.html')) ? 'index.html' : null
  const programs = readdirSync(dir, { withFileTypes: true })
    .filter((f) => f.isFile() && !/\.(dll|so|dylib|pck|txt|md|json|dat|bin)$/i.test(f.name) && !/\.so\.\d/.test(f.name))
    .filter((f) => !notAProgram(platform, join(dir, f.name)))
    .map((f) => f.name)
  return programs.length === 1 ? programs[0] : null
}

/**
 * Why a native entry can't be the thing the launcher starts, or null when it can: the launcher
 * runs the file itself, so it has to be a program for that system (or a script with a #! line).
 */
function notAProgram(platform, file) {
  if (statSync(file).isDirectory()) return 'is a folder; point it at the program inside'
  const head = Buffer.alloc(4)
  const fd = openSync(file, 'r')
  readSync(fd, head, 0, 4, 0)
  closeSync(fd)
  const hex = head.toString('hex')
  if (platform.startsWith('windows')) return hex.startsWith('4d5a') ? null : "isn't a Windows program (.exe)"
  if (platform.startsWith('linux')) return hex === '7f454c46' || hex.startsWith('2321') ? null : "isn't a Linux program (an ELF binary, an AppImage or a script starting with #!)"
  // Mach-O (64-bit, either byte order) or a universal binary.
  return ['cffaedfe', 'feedfacf', 'cafebabe', 'bebafeca'].includes(hex) || hex.startsWith('2321') ? null : "isn't a Mac program (the file inside Game.app/Contents/MacOS/)"
}

/** Source files of a game (its own code, not the runtime modules, dependencies or build output). */
function sourceFiles(dir, out = [], rel = '') {
  if (!existsSync(dir)) return out
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.name.startsWith('.') || ['node_modules', 'dist', 'build', 'out', 'vendor', 'lib', 'libs'].includes(entry.name)) continue
    const path = rel ? `${rel}/${entry.name}` : entry.name
    const full = join(dir, entry.name)
    if (entry.isDirectory()) sourceFiles(full, out, path)
    else if (/\.(m?js|ts|html)$/.test(entry.name)) {
      const text = readFileSync(full, 'utf8')
      if ((RUNTIME_FILES.includes(entry.name) || PARTY_RUNTIME_FILES.includes(entry.name) || ONLINE_RUNTIME_FILES.includes(entry.name)) && RUNTIME_HEADER_RE.test(text)) continue
      out.push({ path, text })
    }
  }
  return out
}

/**
 * Static checks on the game's own code: the conventions that make a game playable on every
 * device (menu.js for menus, input.attach for mouse/touch, no F10, saves keyed by the game id).
 */
function sourceChecks(game, manifest, { kit = true, scan = true } = {}) {
  const errors = []
  const warnings = []
  // Folders an engine exported aren't the game's source: nothing in them is read.
  if (!scan) return { errors, warnings }
  const files = sourceFiles(game.dir)
  const code = files.filter((f) => !f.path.endsWith('.html'))
  const all = files.map((f) => f.text).join('\n')
  const usesInput = /from\s+['"][^'"]*\/input\.js['"]/.test(all)
  if (!/from\s+['"][^'"]*\/menu\.js['"]/.test(all) && !/createMenu\(/.test(all)) {
    warnings.push('nothing imports menu.js: every menu (title, pause, settings, game over) must work with each input the game lists, which createMenu does for you (it takes a controller, a keyboard, a mouse and touch)')
  }
  if (usesInput && !/input\.attach\(/.test(all)) warnings.push('input.js is imported but input.attach(canvas) is never called, so mouse and touch never reach the game')
  if (!/window\.__game\s*=/.test(all)) {
    warnings.push("set window.__game = { state, TUNING } with state.screen ('title' | 'playing' | 'paused' | 'settings' | 'gameover'), so the check can verify pausing and the debug overlay can read it")
  }
  for (const file of code) {
    // A game on the kit's runtime has `menu` for this. Any other game is only told: the binding may
    // be for its own release, and inside the launcher the key never reaches it.
    if (/['"`]F10['"`]/.test(file.text)) {
      if (kit) errors.push(`${file.path} binds F10, which the launcher uses to open its own menu. Pause on input.pressed('menu') instead`)
      else warnings.push(`${file.path} binds F10, which the launcher keeps for its own menu, so it won't reach the game there`)
    }
    for (const m of file.text.matchAll(/localStorage\.(?:setItem|getItem|removeItem)\(\s*['"`]([^'"`$]+)['"`]/g)) {
      if (!m[1].startsWith(game.id)) warnings.push(`${file.path} uses the localStorage key "${m[1]}", which other games on the same device can clash with: use createSave('${game.id}', 1, { ... }) from save.js (keys become ${game.id}-save-v1)`)
    }
    for (const m of file.text.matchAll(/create(?:Save|Settings)\(\s*['"`]([^'"`$]+)['"`]/g)) {
      if (m[1] !== game.id) warnings.push(`${file.path} calls createSave/createSettings with "${m[1]}"; use the game id "${game.id}" so saves don't clash`)
    }
    if (/new\s+(?:window\.)?(?:webkit)?AudioContext\b/.test(file.text) && !/\.resume\(/.test(all)) {
      warnings.push(`${file.path} creates an AudioContext but nothing calls resume(): outside the launcher, browsers keep audio silent until the first key, tap or click. createAudio() from audio.js handles it`)
    }
  }
  // A game played with phones picks its own inputs (a motion game may list none): no nudge for it.
  if (manifest.inputs && !manifest.inputs.includes('gamepad') && !manifest.inputs.includes('phones') && !manifest.party && !usesPhonePads(game.dir)) {
    warnings.push('"inputs" leaves out "gamepad": add a controller if the game can be played with one (most players on a TV or a handheld have one)')
  }
  if (manifest.phone && phoneByController(manifest)) {
    if (!/from\s+['"][^'"]*\/device-gate\.js['"]/.test(all)) warnings.push('a phone game played with a controller ("phone" without "touch" in "inputs") should stand createDeviceGate from device-gate.js in front of its screens: on a phone with no controller it asks the player to pair one (and to turn the phone sideways) instead of showing menus that touch can\'t play')
  } else if (manifest.phone) {
    if (!/from\s+['"][^'"]*\/touch\.js['"]/.test(all)) warnings.push('a phone game is played with thumbs: import createTouchControls from touch.js (a floating stick and buttons that feed input.x/y and input.held) unless the game is tap-only by design')
    if (!/\.safe\b/.test(all)) warnings.push('nothing reads fit.safe: on a phone the notch and the home bar cover part of the canvas. Keep the HUD and buttons inside fit.safe ({ top, right, bottom, left } in game units)')
  }
  return { errors: [...new Set(errors)], warnings: [...new Set(warnings)] }
}

/**
 * Run the game's npm "build" script. Games inside a workspace-enabled repo build
 * through the workspace; anything else installs its own dependencies first if needed.
 */
function runBuild(game, command) {
  const run = (args, cwd) => spawnSync('npm', quote(args), { ...npmSpawn, cwd, encoding: 'utf8', env: buildEnv() })
  let result
  const rootPkg = existsSync(join(ROOT, 'package.json')) ? JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')) : null
  if (game.rel && rootPkg?.workspaces && !command) {
    result = run(['run', 'build', '--workspace', game.rel], ROOT)
  } else {
    if (!existsSync(join(game.dir, 'node_modules'))) {
      const install = existsSync(join(game.dir, 'package-lock.json')) ? ['ci', '--no-audit', '--no-fund'] : ['install', '--no-audit', '--no-fund']
      const installed = run(install, game.dir)
      if (installed.status !== 0) throw new GameError(game.id, `npm ${install[0]} failed:\n${tail(installed)}`)
    }
    if (command) return runCommand(game, command)
    result = run(['run', 'build'], game.dir)
  }
  if (result.status !== 0) throw new GameError(game.id, `npm run build failed in ${display(game.dir)}:\n${tail(result)}`)
}

/** What a build can read to know it is building for the launcher and not for its own release. */
const buildEnv = () => ({ ...process.env, CI: 'true', [`${brand.slug.toUpperCase()}_BUILD`]: '1' })

/** Run the manifest's build command in the game's folder. */
function runCommand(game, command) {
  const result = spawnSync(command, { shell: true, cwd: game.dir, encoding: 'utf8', env: buildEnv(), maxBuffer: 64 * 1024 * 1024 })
  if (result.status !== 0) throw new GameError(game.id, `the build command \`${command}\` failed in ${display(game.dir) || '.'}:\n${tail(result)}`)
}

const tail = (result) => `${result.stdout}\n${result.stderr}`.trim().split('\n').slice(-25).join('\n')

/**
 * What the phone app's policy (phonePolicy, sent report-only) would block, from a
 * securitypolicyviolation event ({ directive, blocked }), as the game's ⚠. The same words for
 * every report of one kind, so each is said once.
 */
export function phoneBlocks({ directive = '', blocked = '' }) {
  const [what, fix] =
    directive.startsWith('script-src') && blocked === 'eval'
      ? ['eval() and new Function()', 'build without them (most bundlers and engine exports have a setting)']
      : directive.startsWith('script-src') && blocked === 'inline'
        ? ['inline scripts (a <script> with code in it, or an onclick-style attribute)', 'move the code into a .js file the page loads']
        : directive === 'frame-src' || directive === 'child-src'
          ? ['iframes', 'draw the content in the game instead']
          : directive === 'connect-src'
            ? ['connections to other addresses', `load only the game's own files (an online or party game may also reach ${brand.name}'s relay)`]
            : [`${blocked || 'what this page loads'} (${directive || 'its content policy'})`, "load only the game's own files"]
  return `on phones the ${brand.name} app blocks ${what}, so the game won't work there: ${fix}. It still plays in the launcher`
}

/**
 * What every page the kit plays a game in starts with. The game is judged as it runs inside the
 * launcher, so the launcher's object is there: code a game keeps for its own release behind
 * `if (!window.<slug>)` (analytics, a dialog) is off. And a frame clock (window.__kitFrames,
 * __kitFirstFrame, __kitLastFrame), so input is timed from the game's first frame rather than
 * from page load: on a slow CI runner the software renderer's first frame can take a second.
 */
export async function asInLauncher(context) {
  await context.addInitScript((slug) => {
    window[slug] ??= { version: 'check', gamingMode: false, quit() {}, restart() {}, onPause() {}, onResume() {} }
  }, brand.slug)
  await context.addInitScript(() => {
    window.__kitFrames = 0
    window.__kitFirstFrame = null
    const raf = window.requestAnimationFrame.bind(window)
    window.requestAnimationFrame = (cb) =>
      raf((ts) => {
        window.__kitFrames++
        window.__kitLastFrame = performance.now()
        if (window.__kitFirstFrame === null) window.__kitFirstFrame = performance.now()
        cb(ts)
      })
  })
}

/**
 * Load the game like the launcher would and watch for crashes, missing files and internet use,
 * then make sure it can be played and paused with a controller, a keyboard and touch, and that
 * it fits a denser screen. Games exposing window.__game.state.screen get the strict version.
 */
/** `kit`: the game is on the kit's runtime files. `hints`: its source is JavaScript the kit's advice applies to (not an engine's export). */
async function playCheck(browser, server, out, entry, manifest, { kit = true, hints = true } = {}) {
  // (phone games also write __art/screenshot-phone-<orientation>.png, see the phone pass)
  const errors = []
  const warnings = []
  // A game is held to the inputs it lists: one it leaves out is a warning at most. A game picks the
  // inputs that suit it (a motion game may list none). A manifest without "inputs" is an old
  // controller-and-keyboard game, which never promised the mouse.
  const promised = (input) => (Array.isArray(manifest.inputs) ? manifest.inputs.includes(input) : input !== 'mouse')
  const reportFor = (input) => (text) => (promised(input) ? errors : warnings).push(text)
  const url = `${server.url}/${entry}`
  const offline = async (context) => {
    // The game's pages carry the phone app's policy as report-only (serve's `policy`): each
    // violation the browser reports becomes one ⚠, and the game runs on as it does in the launcher.
    await context.exposeBinding('__kitPolicyReport', (_source, report) => {
      const text = phoneBlocks(report)
      if (!warnings.includes(text)) warnings.push(text)
    })
    await context.addInitScript(() => {
      document.addEventListener(
        'securitypolicyviolation',
        (e) => {
          if (e.disposition === 'report') void window.__kitPolicyReport?.({ directive: e.effectiveDirective, blocked: e.blockedURI })
        },
        true
      )
    })
    await asInLauncher(context)
    await context.route('**/*', (route) => {
      const target = route.request().url()
      if (target.startsWith(server.url) || target.startsWith('data:') || target.startsWith('blob:') || manifest.online || manifest.party) return route.continue()
      errors.push(`the game loads ${target} from the internet. Games must work offline: bundle it into the game folder (or set "online": true for multiplayer games)`)
      return route.abort()
    })
    await context.routeWebSocket(() => true, (ws) => {
      const target = ws.url()
      if (manifest.online || manifest.party || target.startsWith(server.url.replace('http', 'ws'))) return ws.connectToServer()
      errors.push(`the game opens a WebSocket to ${target}. Games must work offline (or set "online": true for multiplayer games)`)
      ws.close()
    })
  }
  const watch = (page) => {
    page.on('pageerror', (err) => errors.push(`the game crashed: ${err.message}`))
    page.on('console', (msg) => {
      // The browser also logs each report-only violation; the policy's own ⚠ (above) says it.
      if (msg.type() === 'error' && !/Content Security Policy/.test(msg.text())) warnings.push(`console error: ${msg.text().slice(0, 200)}`)
    })
    page.on('dialog', (dialog) => {
      errors.push(`the game opened a ${dialog.type()}() dialog, which blocks controller input; draw UI in the game instead`)
      void dialog.dismiss()
    })
  }
  const open = async (page, label) => {
    await page.goto(url, { waitUntil: 'load', timeout: 20_000 }).catch((err) => errors.push(`the game didn't load${label}: ${err.message}`))
  }
  const screen = (page) => page.evaluate(() => (window.__game?.state?.screen === undefined ? null : String(window.__game.state.screen)))
  /** The game has drawn a couple of frames and had a moment to settle on its title. */
  const drawn = async (page) => {
    await page.waitForFunction(() => window.__kitFrames >= 2, null, { timeout: 10_000 }).catch(() => {})
    await page.waitForTimeout(600)
  }
  /**
   * Give the game time to act on an input: until state.screen is `want` (when given), or the game
   * has drawn `frames` more frames, with a floor of `floor` ms and a cap of `timeout` ms. A fixed
   * wait isn't enough: a three.js game on a CI runner's software renderer can take over a second
   * per frame, so the input hasn't been processed when the state is read.
   */
  const acted = async (page, want = null, { frames = 3, floor = 400, timeout = 4000 } = {}) => {
    const started = Date.now()
    const target = (await page.evaluate(() => window.__kitFrames ?? 0).catch(() => 0)) + frames
    await page
      .waitForFunction(
        ([t, w]) => (w !== null && window.__game?.state?.screen === w) || (window.__kitFrames ?? 0) >= t,
        [target, want],
        { timeout }
      )
      .catch(() => {})
    await page.waitForTimeout(Math.max(0, floor - (Date.now() - started)))
  }
  /**
   * A screenshot needs the page to produce a frame. When it can't in time, say what the frame
   * clock saw instead of failing every later step with a bare timeout.
   */
  const capture = async (page, label, timeout = 15_000) => {
    try {
      return await page.screenshot({ type: 'png', timeout })
    } catch (err) {
      const clock = await Promise.race([
        page.evaluate(() => ({ frames: window.__kitFrames, sinceLast: Math.round(performance.now() - (window.__kitLastFrame ?? 0)) })).catch(() => null),
        new Promise((r) => setTimeout(() => r(null), 3000))
      ])
      const seen = clock ? `${clock.frames} frame(s) were drawn, the last one ${clock.sinceLast} ms before the capture gave up` : 'the page did not answer either'
      errors.push(
        `the screen couldn't be captured${label} within ${timeout / 1000} s (${seen}). The game must keep producing frames: check for work that takes seconds per frame on a slow machine (large blurs, thousands of draw calls) or a loop that never yields. ${String(err.message).split('\n')[0]}`
      )
      return null
    }
  }
  /**
   * A busy loop in the game would make every later step time out with no clue, so before the
   * first screenshot: if the page can't answer a trivial call in 5 s, pause its JavaScript with
   * the debugger and report where it is.
   */
  const responsive = async (page, label) => {
    const answered = await Promise.race([page.evaluate(() => true).catch(() => false), new Promise((r) => setTimeout(() => r(null), 5000))])
    if (answered !== null) return true
    let where = 'unknown (the debugger could not pause it)'
    try {
      const cdp = await page.context().newCDPSession(page)
      await cdp.send('Debugger.enable')
      const paused = new Promise((resolve) => cdp.once('Debugger.paused', resolve))
      await cdp.send('Debugger.pause')
      const event = await Promise.race([paused, new Promise((r) => setTimeout(() => r(null), 3000))])
      if (event) {
        where = event.callFrames
          .slice(0, 6)
          .map((f) => `${f.functionName || '(anonymous)'} at ${f.url.replace(server.url, '')}:${f.location.lineNumber + 1}`)
          .join(' ← ')
        await cdp.send('Debugger.resume').catch(() => {})
      }
      await cdp.detach().catch(() => {})
    } catch {
      /* diagnostics only */
    }
    errors.push(
      `the game's main thread is stuck${label}: it stopped answering for 5 s. Its JavaScript was paused at: ${where}. Look for a loop that never ends (a fixed-step accumulator with an unclamped dt, a while loop waiting on time) or work that takes seconds per frame`
    )
    return false
  }

  /**
   * The game's logical space: fitCanvas's live size when the game uses it (a fill game's space
   * follows the window), else from the canvas' shape: 1280×800 (the default), or a phone space
   * (720×1280 portrait, 1280×720 landscape). Pointer spots in game units are mapped through it.
   */
  const space = (page) =>
    page.evaluate(() => {
      const fit = document.querySelector('canvas')?.__fit
      if (fit && fit.w > 0 && fit.h > 0) return { w: fit.w, h: fit.h }
      const r = document.querySelector('canvas')?.getBoundingClientRect()
      if (!r?.width || !r?.height) return { w: 1280, h: 800 }
      const ratio = r.width / r.height
      const spaces = [
        { w: 1280, h: 800 },
        { w: 720, h: 1280 },
        { w: 1280, h: 720 }
      ]
      return spaces.sort((a, b) => Math.abs(a.w / a.h - ratio) - Math.abs(b.w / b.h - ratio))[0]
    })
  /** Where the title menu's first item is (window.__game.titleMenu, a createMenu), else where the default menu puts it; in CSS pixels. */
  const titleSpot = async (page) => {
    const sp = await space(page)
    const first = await page.evaluate(
      ([w, h]) => {
        const menu = window.__game?.titleMenu
        const r = typeof menu?.rect === 'function' ? menu.rect(0) : { x: w / 2 - 210, y: h / 2 + 20, w: 420, h: 64 }
        return { x: r.x + r.w / 2, y: r.y + r.h / 2 }
      },
      [sp.w, sp.h]
    )
    return pageSpot(page, first.x, first.y, sp)
  }
  /**
   * Where the on-screen pause button is: window.__game.pauseButton (a { x, y, w, h }) when the game
   * exposes it, else the spots kit games have put it (top-right, top-centre, top-left); in CSS pixels.
   */
  const pauseSpots = async (page) => {
    const sp = await space(page)
    const spots = await page.evaluate(([w]) => {
      const b = window.__game?.pauseButton
      if (b && typeof b.x === 'number') return [{ x: b.x + (b.w ?? 56) / 2, y: b.y + (b.h ?? 56) / 2 }]
      return [
        { x: w - 60, y: 60 },
        { x: w / 2, y: 52 },
        { x: 60, y: 60 }
      ]
    }, [sp.w])
    return Promise.all(spots.map((r) => pageSpot(page, r.x, r.y, sp)))
  }
  /** Click or tap the pause button (each likely spot until one pauses). Returns the screen after, and where it tried. */
  const pressPause = async (page, tap) => {
    const spots = await pauseSpots(page)
    let after = null
    for (const spot of spots) {
      if (tap) await page.touchscreen.tap(spot.x, spot.y)
      else {
        await page.mouse.move(spot.x - 30, spot.y + 10)
        await page.mouse.move(spot.x, spot.y, { steps: 3 })
        await page.mouse.click(spot.x, spot.y)
      }
      await acted(page, 'paused')
      after = await screen(page)
      if (after === 'paused') break
    }
    return { after, tried: spots.map(describeSpot).join(' / ') }
  }
  const pageSpot = (page, gx, gy, sp) =>
    page.evaluate(
      ([gx, gy, w, h]) => {
        const r = document.querySelector('canvas')?.getBoundingClientRect()
        return r && r.width ? { x: r.left + (gx / w) * r.width, y: r.top + (gy / h) * r.height } : { x: gx, y: gy }
      },
      [gx, gy, sp.w, sp.h]
    )
  const describeSpot = (s) => `${Math.round(s.x)},${Math.round(s.y)}`

  // --- Pass 1: controller. A once (most games start on A), the stick nudges right, then Start must pause.
  {
    const context = await browser.newContext({ viewport: VIEWPORT, deviceScaleFactor: 1 })
    await offline(context)
    const page = await context.newPage()
    try {
      await page.addInitScript(() => {
        // The check drives A and Start itself (press() below), held and released over whole frames.
        const check = (window.__kitCheck = { a: false, start: false, audio: [] })
        const button = (pressed) => ({ pressed, touched: pressed, value: pressed ? 1 : 0 })
        const pad = () => {
          const t = window.__kitFirstFrame === null ? 0 : performance.now() - window.__kitFirstFrame
          return {
            id: 'Headless check gamepad (STANDARD GAMEPAD)',
            index: 0,
            connected: true,
            mapping: 'standard',
            timestamp: t,
            axes: [t > 1500 && t < 2200 ? 0.8 : 0, 0, 0, 0],
            buttons: Array.from({ length: 17 }, (_, i) => button((i === 0 && check.a) || (i === 9 && check.start))),
            vibrationActuator: null
          }
        }
        Object.defineProperty(Navigator.prototype, 'getGamepads', { value: () => [pad(), null, null, null] })
        window.addEventListener('load', () => {
          setTimeout(() => window.dispatchEvent(Object.assign(new Event('gamepadconnected'), { gamepad: pad() })), 100)
        })
        for (const name of ['AudioContext', 'webkitAudioContext']) {
          const Original = window[name]
          if (!Original) continue
          window[name] = class extends Original {
            constructor(...args) {
              super(...args)
              check.audio.push(this)
            }
          }
        }
      })
      watch(page)
      /** Hold a pad button for three of the game's frames, then release it for three. */
      const press = async (button) => {
        const frames = () => page.evaluate(() => window.__kitFrames).catch(() => 0)
        const waitFrames = async (n) => {
          const target = (await frames()) + n
          await page.waitForFunction((t) => window.__kitFrames >= t, target, { timeout: 5000 }).catch(() => {})
        }
        await page.evaluate((b) => (window.__kitCheck[b] = true), button)
        await waitFrames(3)
        await page.evaluate((b) => (window.__kitCheck[b] = false), button)
        await waitFrames(3)
      }
      const started = Date.now()
      await open(page, '')
      await drawn(page)
      await page.waitForTimeout(600)
      // A on the title, again (up to three times) while a game that exposes its screen still shows it.
      for (let i = 0; i < 3; i++) {
        await press('a')
        if ((await screen(page)) !== 'title') break
      }
      await page.waitForTimeout(Math.max(500, CHECK_RUN_MS - (Date.now() - started)))
      for (const path of server.missing) if (!path.startsWith('/__')) errors.push(`missing file: ${path} (404)`)
      if (!(await responsive(page, ''))) return { errors: [...new Set(errors)], warnings: [...new Set(warnings)] }

      let shot = await capture(page, '')
      // An engine export may still be unpacking: give a game that isn't on the kit's runtime
      // until CHECK_FIRST_PICTURE_MS to show its first picture.
      const deadline = started + CHECK_FIRST_PICTURE_MS
      while (!kit && shot && (await looksBlank(page, shot)) && Date.now() < deadline) {
        await page.waitForTimeout(1500)
        shot = await capture(page, '')
      }
      if (shot) {
        writeFileSync(join(out, ART_DIR, 'screenshot.png'), shot)
        if (await looksBlank(page, shot)) {
          errors.push(
            kit
              ? `after ${CHECK_RUN_MS / 1000}s the screen is one flat color. The game should draw something right away (a title screen counts)`
              : `after ${CHECK_FIRST_PICTURE_MS / 1000}s the screen is still one flat color. The game should show something (a loading screen counts) while it starts`
          )
        }
      }

      const before = await screen(page)
      if (before === null) {
        warnings.push(
          hints
            ? "window.__game.state.screen is missing, so the check can't verify that Start / Esc pause the game. Expose it: window.__game = { state, TUNING }"
            : "pausing wasn't verified: the game doesn't say which screen it is on. Make sure Start on a controller and Esc pause it"
        )
      } else if (before !== 'playing' && !((manifest.online || manifest.party) && before === 'lobby')) {
        // Online and party games go to their lobby first (one copy can't play alone); netCheck
        // plays two together, partyCheck brings phones.
        reportFor('gamepad')(`pressing A on the title didn't start the game: after ${CHECK_RUN_MS / 1000}s state.screen is "${before}", not "playing"${manifest.online || manifest.party ? ' (or "lobby")' : ''}. The title menu's first item must start play`)
      } else {
        await press('start')
        await page.waitForTimeout(200)
        const after = await screen(page)
        if (after !== 'paused') reportFor('gamepad')(`pressing Start during play didn't pause: state.screen is "${after}", not "paused". Open the pause menu on input.pressed('menu')`)
      }
      const audio = await page.evaluate(() => {
        const list = window.__kitCheck?.audio ?? []
        return { created: list.length, running: list.some((c) => c.state === 'running') }
      })
      if (audio.created && !audio.running) warnings.push('an AudioContext was created but never started running after input: resume it on the first key, tap or button press (createAudio from audio.js does this)')
    } finally {
      await context.close()
    }
  }

  // --- Pass 2: keyboard only, no controller. Enter starts, Escape must pause.
  {
    const context = await browser.newContext({ viewport: VIEWPORT, deviceScaleFactor: 1 })
    await offline(context)
    const page = await context.newPage()
    try {
      watch(page)
      await open(page, ' (keyboard pass)')
      await drawn(page)
      const before = await capture(page, ' (keyboard pass)')
      await page.keyboard.press('Enter')
      await acted(page, null, { floor: 600 })
      await page.waitForFunction(() => window.__game?.state?.screen !== 'title', null, { timeout: 1500 }).catch(() => {})
      await page.keyboard.press('Escape')
      await acted(page, 'paused')
      const state = await screen(page)
      if (state !== null) {
        if (state !== 'paused') reportFor('keyboard')(`with only a keyboard, Enter then Escape didn't pause the game: state.screen is "${state}", not "paused". Enter chooses (a), Escape opens the pause menu (menu)`)
      } else if (before && before.equals(await capture(page, ' (keyboard pass)'))) {
        warnings.push('with only a keyboard, pressing Enter then Escape changed nothing on screen. Menus must work with Enter / arrows and Escape must pause')
      }
    } finally {
      await context.close()
    }
  }

  // --- Pass 3: touch only. Tapping the first title menu item should leave the title.
  {
    const context = await browser.newContext({ viewport: VIEWPORT, deviceScaleFactor: 1, hasTouch: true })
    await offline(context)
    const page = await context.newPage()
    try {
      watch(page)
      await open(page, ' (touch pass)')
      await drawn(page)
      const before = await capture(page, ' (touch pass)')
      const state = await screen(page)
      const spot = await titleSpot(page)
      await page.touchscreen.tap(spot.x, spot.y)
      await page.waitForTimeout(500)
      const after = await screen(page)
      if (state !== null) {
        if (after === state) warnings.push(`with touch only, tapping the first title menu item (at ${describeSpot(spot)}) changed nothing: state.screen is still "${after}". Menus must be tappable; expose the title menu as window.__game.titleMenu so the check knows where to tap`)
      } else if (before && before.equals(await capture(page, ' (touch pass)'))) {
        warnings.push('with touch only, tapping the title menu changed nothing on screen. Menus must be tappable')
      }
    } finally {
      await context.close()
    }
  }

  // --- Pass 3b: mouse only, no keyboard or controller. Click the first title item, then the on-screen pause button.
  // Gameplay with a mouse is promised by "mouse" in inputs (the Keyboard & mouse label); menus must work with one regardless.
  {
    const context = await browser.newContext({ viewport: VIEWPORT, deviceScaleFactor: 1 })
    await offline(context)
    const page = await context.newPage()
    const report = reportFor('mouse')
    try {
      watch(page)
      await open(page, ' (mouse pass)')
      await drawn(page)
      const state = await screen(page)
      const spot = await titleSpot(page)
      await page.mouse.move(spot.x - 40, spot.y - 20)
      await page.mouse.move(spot.x, spot.y, { steps: 3 })
      await page.mouse.click(spot.x, spot.y)
      await page.waitForTimeout(500)
      if (state === null) {
        /* nothing to verify without window.__game (the controller pass already warned) */
      } else if ((await screen(page)) === state) {
        report(`with only a mouse, clicking the first title menu item (at ${describeSpot(spot)}) changed nothing: state.screen is still "${state}". Menus must work by click (createMenu does); expose the title menu as window.__game.titleMenu so the check knows where to click`)
      } else {
        await page.waitForFunction(() => window.__game?.state?.screen !== 'title', null, { timeout: 1500 }).catch(() => {})
        if ((await screen(page)) === 'playing') {
          const { after, tried } = await pressPause(page, false)
          if (after !== 'paused') {
            report(
              `with only a mouse, clicking the on-screen pause button (tried ${tried}) didn't pause: state.screen is "${after}", not "paused". Keep a ≥ 56×56 px pause button during play that calls input.requestMenu(), and expose its rect as window.__game.pauseButton = { x, y, w, h } so the check knows where it is`
            )
          }
        }
      }
    } finally {
      await context.close()
    }
  }

  // --- Pass 4: a denser 16:9 screen (Legion Go class, launcher zoom). Not blank, canvas centred.
  {
    const { deviceScaleFactor, ...viewport } = VIEWPORT_DENSE
    const context = await browser.newContext({ viewport, deviceScaleFactor })
    await offline(context)
    const page = await context.newPage()
    try {
      watch(page)
      await open(page, ` (${viewport.width}×${viewport.height} @${deviceScaleFactor}x)`)
      await drawn(page)
      await page.waitForTimeout(900)
      // Twice the pixels through a software GPU: give the capture longer.
      let shot = await capture(page, ` (${viewport.width}×${viewport.height} @${deviceScaleFactor}x)`, 45_000)
      const deadline = Date.now() + CHECK_FIRST_PICTURE_MS
      while (!kit && shot && (await looksBlank(page, shot)) && Date.now() < deadline) {
        await page.waitForTimeout(1500)
        shot = await capture(page, ` (${viewport.width}×${viewport.height} @${deviceScaleFactor}x)`, 45_000)
      }
      if (shot && (await looksBlank(page, shot))) errors.push(`at ${viewport.width}×${viewport.height} with ${deviceScaleFactor}× pixels the screen is one flat color. Use fitCanvas from fit.js to size and centre the game`)
      const placement = await page.evaluate(() => {
        const canvases = [...document.querySelectorAll('canvas')].map((c) => c.getBoundingClientRect()).filter((r) => r.width > 0)
        if (!canvases.length) return null
        const r = canvases.sort((a, b) => b.width * b.height - a.width * a.height)[0]
        return { dx: r.left + r.width / 2 - innerWidth / 2, dy: r.top + r.height / 2 - innerHeight / 2, w: r.width, h: r.height }
      })
      if (placement && (Math.abs(placement.dx) > 2 || Math.abs(placement.dy) > 2)) {
        warnings.push(`at ${viewport.width}×${viewport.height} the canvas (${Math.round(placement.w)}×${Math.round(placement.h)}) isn't centred (off by ${Math.round(placement.dx)},${Math.round(placement.dy)}px). ${hints ? 'fitCanvas from fit.js letterboxes and centres it' : 'Scale the game to fill the window and centre it'}`)
      }
      // A TV, a 16:9 monitor and a docked handheld are this shape: bars there are the first thing a player sees.
      else if (placement && !manifest.phone && (placement.w < viewport.width - 4 || placement.h < viewport.height - 4)) {
        warnings.push(`on a 16:9 screen (a TV, a monitor, a docked handheld) the game has bars at the sides: it draws ${Math.round(placement.w)}×${Math.round(placement.h)} of a ${viewport.width}×${viewport.height} window. ${hints ? 'fitCanvas(canvas, { w: 1280, h: 800, fill: true }) grows the space to the screen\'s shape; lay out from fit.w / fit.h and keep the game inside fit.minW × fit.minH' : "Let the game's view grow to the screen's shape instead of letterboxing (Godot: stretch aspect expand; Unity: a Canvas Scaler that matches height and a camera that widens)"}`)
      }
    } finally {
      await context.close()
    }
  }

  // --- Pass 5: phone games. Touch only on a phone (390×844 or 844×390 at 3×): tap the title menu, the
  // screen locking (visibilitychange) must pause, the on-screen pause button must pause, and no text may be
  // drawn smaller than PHONE_MIN_TEXT_PX game units of a 720-wide space.
  if (manifest.phone && !phoneByController(manifest)) {
    const orientations = manifest.phone.orientation === 'any' ? ['portrait', 'landscape'] : [manifest.phone.orientation]
    for (const orientation of orientations) {
      const { deviceScaleFactor, ...viewport } = VIEWPORT_PHONE[orientation]
      const label = ` (phone pass, ${orientation} ${viewport.width}×${viewport.height} @${deviceScaleFactor}x)`
      const context = await browser.newContext({ viewport, deviceScaleFactor, hasTouch: true, isMobile: true })
      await offline(context)
      const page = await context.newPage()
      try {
        await page.addInitScript(smallTextProbe, PHONE_MIN_TEXT_PX)
        watch(page)
        await open(page, label)
        await drawn(page)
        const state = await screen(page)
        const spot = await titleSpot(page)
        await page.touchscreen.tap(spot.x, spot.y)
        await page.waitForTimeout(500)
        await page.waitForFunction(() => window.__game?.state?.screen !== 'title', null, { timeout: 1500 }).catch(() => {})
        const after = await screen(page)
        if (state !== null && after === state) {
          errors.push(`on a phone, tapping the first title menu item (at ${describeSpot(spot)}) changed nothing: state.screen is still "${state}". Build menus with createMenu, lay them out for the ${orientation} space (${orientation === 'portrait' ? '720×1280' : '1280×720'}; pass x: W / 2), and expose the title menu as window.__game.titleMenu`)
        } else if (state !== null && after === 'playing') {
          // The screen locks / the app goes to the background: input.onPause must pause the game.
          await page.waitForTimeout(800)
          await page.evaluate(() => {
            Object.defineProperty(document, 'hidden', { get: () => true, configurable: true })
            Object.defineProperty(document, 'visibilityState', { get: () => 'hidden', configurable: true })
            document.dispatchEvent(new Event('visibilitychange'))
          })
          await acted(page, 'paused')
          const hidden = await screen(page)
          if (hidden !== 'paused') errors.push(`on a phone, the screen locking (visibilitychange → hidden) didn't pause: state.screen is "${hidden}", not "paused". Pause in input.onPause(cb) (the runtime fires it) and save there`)
          await page.evaluate(() => {
            Object.defineProperty(document, 'hidden', { get: () => false, configurable: true })
            Object.defineProperty(document, 'visibilityState', { get: () => 'visible', configurable: true })
            document.dispatchEvent(new Event('visibilitychange'))
          })
          // Back to play through the pause menu (its first item resumes), then the on-screen pause button.
          const resume = await space(page).then(async (sp) => {
            const r = await page.evaluate(() => {
              const menu = window.__game?.pauseMenu
              const rect = typeof menu?.rect === 'function' ? menu.rect(0) : null
              return rect ? { x: rect.x + rect.w / 2, y: rect.y + rect.h / 2 } : null
            })
            return r ? pageSpot(page, r.x, r.y, sp) : null
          })
          if (hidden === 'paused' && resume) {
            await page.touchscreen.tap(resume.x, resume.y)
            await acted(page, 'playing')
          }
          if ((await screen(page)) === 'playing') {
            const { after: paused, tried } = await pressPause(page, true)
            if (paused !== 'paused') {
              errors.push(`on a phone, tapping the on-screen pause button (tried ${tried}) didn't pause: state.screen is "${paused}", not "paused". Keep a ≥ 56×56 px pause button inside fit.safe during play that calls input.requestMenu(), and expose it as window.__game.pauseButton = { x, y, w, h }`)
            }
          } else if (hidden === 'paused') {
            warnings.push(`on a phone, the pause button couldn't be checked: expose the pause menu as window.__game.pauseMenu (its first item should resume) so the check can get back to play`)
          }
        }
        const shot = await capture(page, label, 30_000)
        if (shot) writeFileSync(join(out, ART_DIR, `screenshot-phone-${orientation}.png`), shot)
        if (shot && (await looksBlank(page, shot))) errors.push(`on a ${orientation} phone the screen is one flat color. Use fitCanvas from fit.js with the ${orientation} space (${orientation === 'portrait' ? 'w: 720, h: 1280' : 'w: 1280, h: 720'})`)
        const small = await smallText(page)
        if (small) errors.push(small)
      } finally {
        await context.close()
      }
    }
  }

  // --- Pass 5b: phone games played with a controller ("phone", "gamepad" and no "touch" in inputs).
  // A phone (390×844 or 844×390 at 3×), first with no controller: a tap must not start play (touch
  // can't play it; device-gate.js asks for a controller). Then a controller is paired: A on the title
  // must start play, the screen locking must pause, and Start must pause. Text below PHONE_MIN_TEXT_PX
  // is a note here, not a failure: the game is laid out for a controller's screens too.
  if (phoneByController(manifest)) {
    const orientations = manifest.phone.orientation === 'any' ? ['portrait', 'landscape'] : [manifest.phone.orientation]
    const lobbyFirst = Boolean(manifest.online || manifest.party)
    for (const orientation of orientations) {
      const { deviceScaleFactor, ...viewport } = VIEWPORT_PHONE[orientation]
      const label = ` (phone pass with a controller, ${orientation} ${viewport.width}×${viewport.height} @${deviceScaleFactor}x)`
      const context = await browser.newContext({ viewport, deviceScaleFactor, hasTouch: true, isMobile: true })
      await offline(context)
      const page = await context.newPage()
      try {
        await page.addInitScript(smallTextProbe, PHONE_MIN_TEXT_PX)
        await page.addInitScript(() => {
          // No controller until the check pairs one (kit.paired); then A and Start as the check presses them.
          const kit = (window.__kitPhonePad = { paired: false, a: false, start: false })
          const button = (pressed) => ({ pressed, touched: pressed, value: pressed ? 1 : 0 })
          const pad = () => ({
            id: 'Headless check gamepad (STANDARD GAMEPAD)',
            index: 0,
            connected: true,
            mapping: 'standard',
            timestamp: performance.now(),
            axes: [0, 0, 0, 0],
            buttons: Array.from({ length: 17 }, (_, i) => button((i === 0 && kit.a) || (i === 9 && kit.start))),
            vibrationActuator: null
          })
          Object.defineProperty(Navigator.prototype, 'getGamepads', { value: () => (kit.paired ? [pad(), null, null, null] : [null, null, null, null]) })
        })
        watch(page)
        const frames = () => page.evaluate(() => window.__kitFrames).catch(() => 0)
        const waitFrames = async (n) => {
          const target = (await frames()) + n
          await page.waitForFunction((t) => window.__kitFrames >= t, target, { timeout: 5000 }).catch(() => {})
        }
        /** Hold a pad button for three of the game's frames, then release it for three. */
        const press = async (button) => {
          await page.evaluate((b) => (window.__kitPhonePad[b] = true), button)
          await waitFrames(3)
          await page.evaluate((b) => (window.__kitPhonePad[b] = false), button)
          await waitFrames(3)
        }
        await open(page, label)
        await drawn(page)
        const state = await screen(page)
        // No controller yet: a tap on the title's first item must not start play.
        const spot = await titleSpot(page)
        await page.touchscreen.tap(spot.x, spot.y)
        await page.waitForTimeout(500)
        const tapped = await screen(page)
        if (state !== null && tapped === 'playing') {
          warnings.push(`on a phone with no controller, a tap started play${label}, but "inputs" leaves out "touch", so nothing on the screen can play it. Stand createDeviceGate from device-gate.js in front of the game's screens: it asks the player to pair a controller`)
        }
        // Pair a controller and press A until the title is left.
        await page.evaluate(() => (window.__kitPhonePad.paired = true))
        await waitFrames(3)
        for (let i = 0; i < 4; i++) {
          await press('a')
          const now = await screen(page)
          if (now === 'playing' || (lobbyFirst && now === 'lobby')) break
        }
        const after = await screen(page)
        if (state !== null && after !== 'playing' && !(lobbyFirst && after === 'lobby')) {
          errors.push(`on a phone with a controller paired, pressing A on the title didn't start the game${label}: state.screen is "${after}", not "playing"${lobbyFirst ? ' (or "lobby")' : ''}. Let the controller in once it is paired (device-gate.js stands down by itself) and make the title menu's first item start play`)
        } else if (after === 'playing') {
          // The screen locks / the app goes to the background: input.onPause must pause the game.
          await page.evaluate(() => {
            Object.defineProperty(document, 'hidden', { get: () => true, configurable: true })
            Object.defineProperty(document, 'visibilityState', { get: () => 'hidden', configurable: true })
            document.dispatchEvent(new Event('visibilitychange'))
          })
          await acted(page, 'paused')
          const hidden = await screen(page)
          if (hidden !== 'paused') errors.push(`on a phone, the screen locking (visibilitychange → hidden) didn't pause${label}: state.screen is "${hidden}", not "paused". Pause in input.onPause(cb) (the runtime fires it) and save there`)
          await page.evaluate(() => {
            Object.defineProperty(document, 'hidden', { get: () => false, configurable: true })
            Object.defineProperty(document, 'visibilityState', { get: () => 'visible', configurable: true })
            document.dispatchEvent(new Event('visibilitychange'))
          })
          // Back to play (the pause menu's first item resumes), then Start must pause.
          if (hidden === 'paused') {
            await press('a')
            await acted(page, 'playing')
          }
          if ((await screen(page)) === 'playing') {
            await press('start')
            await acted(page, 'paused')
            const paused = await screen(page)
            if (paused !== 'paused') errors.push(`on a phone with a controller, pressing Start during play didn't pause${label}: state.screen is "${paused}", not "paused". Open the pause menu on input.pressed('menu')`)
          }
        }
        const shot = await capture(page, label, 30_000)
        if (shot) writeFileSync(join(out, ART_DIR, `screenshot-phone-${orientation}.png`), shot)
        if (shot && (await looksBlank(page, shot))) errors.push(`on a ${orientation} phone the screen is one flat color${label}. Use fitCanvas from fit.js with fill: true`)
        const small = await smallText(page)
        if (small) warnings.push(`${small}. Played with a controller the phone is held further away, if anything: make the HUD and menus larger on a phone (fit.w and fit.h say how big the space has grown)`)
      } finally {
        await context.close()
      }
    }
  }

  return { errors: [...new Set(errors)], warnings: [...new Set(warnings)] }
}

const NET_VERSION = /export const NET_VERSION = (\d+)/

/**
 * Online games that use the kit's net.js: find it and warn when the copy is older than the kit's.
 * Returns null for games that bring their own networking (they skip the two-copy check).
 */
function netLibrary(dir) {
  const find = (d) => {
    for (const entry of readdirSync(d, { withFileTypes: true })) {
      if (entry.name.startsWith('.') || entry.name === 'node_modules' || entry.name === 'dist') continue
      const full = join(d, entry.name)
      if (entry.isDirectory()) {
        const found = find(full)
        if (found) return found
      } else if (entry.name === 'net.js' && NET_VERSION.test(readFileSync(full, 'utf8'))) return full
    }
    return null
  }
  const file = find(dir)
  if (!file) return null
  const theirs = Number(readFileSync(file, 'utf8').match(NET_VERSION)[1])
  const ours = Number(readFileSync(join(import.meta.dirname, 'templates/online/net.js'), 'utf8').match(NET_VERSION)[1])
  return {
    warnings: theirs < ours ? [`${display(file)} is version ${theirs}; the kit has version ${ours}. Copy ${display(join(import.meta.dirname, 'templates/online'))}/net.js and lobby.js over it`] : []
  }
}

/**
 * Whether the host's state reached this copy: true, false, or null when its page never answered.
 * waitForFunction looks once a frame, and a copy that takes a second or more over each frame can
 * run out its time with the state already there. So before calling it missing, ask the page itself.
 */
export async function stateArrived(page, { wait = NET_STATE_MS, answer = NET_ANSWER_MS } = {}) {
  const has = () => JSON.stringify(window.__kitNet.state) !== '{}'
  if (await page.waitForFunction(has, null, { timeout: wait }).then(() => true, () => false)) return true
  let timer
  const late = new Promise((r) => (timer = setTimeout(() => r(null), answer)))
  return Promise.race([page.evaluate(has).catch(() => false), late]).finally(() => clearTimeout(timer))
}

/**
 * Online games: two copies quick-match through the local relay, the host starts, and they play
 * for a moment. Checks that they met, that the second copy received the host's game state, and
 * how much the game sends.
 */
async function netCheck(browser, server, entry, relay) {
  const errors = []
  const warnings = []
  const contexts = []
  const status = (p) => p.evaluate(() => window.__kitNet && { status: window.__kitNet.status, error: window.__kitNet.error, room: window.__kitNet.room }).catch(() => null)
  // Each copy in its own window, as on two Decks.
  const open = async () => {
    const context = await browser.newContext({ viewport: VIEWPORT, deviceScaleFactor: 1 })
    contexts.push(context)
    await context.addInitScript(() => (window.__kitNetTest = true))
    const page = await context.newPage()
    page.on('pageerror', (err) => errors.push(`the game crashed during the two-player online check: ${err.message}`))
    await page.goto(`${server.url}/${entry}`, { waitUntil: 'load', timeout: 20_000 })
    return page
  }
  // Press A (Space) until the copy leaves the title; in the check, the lobby then quick-matches by itself.
  const enterRoom = async (page) => {
    const deadline = Date.now() + NET_MEET_MS
    while (Date.now() < deadline) {
      const s = await status(page)
      if (s?.room) return true
      if (!s || s.status === 'idle') {
        await page.keyboard.down('Space')
        await page.waitForTimeout(120)
        await page.keyboard.up('Space')
      }
      await page.waitForTimeout(400)
    }
    return false
  }
  const describe = (s) => (s ? `${s.status}${s.error ? `, "${s.error}"` : ''}` : 'no net')
  try {
    // The first copy opens a room before the second looks for one.
    const host = await open()
    await enterRoom(host)
    const guest = await open()
    await enterRoom(guest)
    const playing = () => window.__kitNet?.status === 'playing' && window.__kitNet.players.length >= 2
    const met = await Promise.all([host, guest].map((p) => p.waitForFunction(playing, null, { timeout: NET_START_MS }).then(() => true, () => false)))
    if (!met.every(Boolean)) {
      const s = await Promise.all([host, guest].map(status))
      if (s.some((x) => !x)) errors.push('this online game never created its net (createNet from net.js), so two copies could not meet')
      else
        errors.push(
          `two copies of the game didn't get into a match together within ${NET_START_MS / 1000}s (first: ${describe(s[0])}; second: ${describe(s[1])}). ` +
            `Keep the flow from the online template: title (A starts) → lobby (lobby.update) → play when it returns "start"`
        )
      return { errors, warnings }
    }
    const before = relay.stats.bytes
    await guest.waitForTimeout(NET_PLAY_MS)
    const perSecond = Math.round(((relay.stats.bytes - before) / NET_PLAY_MS) * 1000)
    // The state may still be on its way when the host draws slowly: wait a little longer before calling it missing.
    const received = await stateArrived(guest)
    if (received === false) errors.push("the second player never received any game state. On the host, write what players need to see into net.state (net.js sends the changes)")
    if (received === null) errors.push(`the second player's copy stopped answering for ${NET_ANSWER_MS / 1000}s once the match began. Look for a loop that never ends, or work that takes seconds per frame`)
    // Private views (net.privateView(id)), when the game uses them, reach their player.
    const secret = await host.evaluate(() => {
      const net = window.__kitNet
      const id = net.players.find((p) => p !== net.me)
      return id && net.privateViews?.[id] && JSON.stringify(net.privateViews[id], (_k, x) => (typeof x === 'number' ? Math.round(x * 100) / 100 : x))
    })
    if (secret && secret !== '{}') {
      const mine = await guest.evaluate(() => JSON.stringify(window.__kitNet.mine ?? {}))
      if (mine !== secret) errors.push("the second player's net.mine doesn't match what the host wrote with net.privateView(id)")
    }
    if (perSecond > NET_WARN_BYTES_PER_SEC) {
      warnings.push(`two players used about ${Math.round(perSecond / 1024)} KB/s through the relay; aim for under ${NET_WARN_BYTES_PER_SEC / 1024} KB/s. Keep net.state to what players must see, and key things by id instead of array position`)
    }
  } catch (err) {
    errors.push(`the two-player online check failed: ${err.message}`)
  } finally {
    await Promise.all(contexts.map((c) => c.close()))
  }
  return { errors, warnings }
}

/**
 * Party games: the TV opens its party, phones join through the real join page, and the TV starts.
 * Checks that every phone got the controller, that phone controls reach party.inputs, that each
 * phone sees exactly its own party.view(id), and that a reloaded phone gets its seat back.
 * Also reports `back` for the TV pass: whether the app's pause opened the pause menu during play.
 */
async function partyCheck(browser, server, entry, relay, manifest) {
  const errors = []
  const warnings = []
  const contexts = []
  /** Whether the app's pause opened the game's pause menu during play (null: play wasn't reached, or the game doesn't say). */
  let pausedOnBack = null
  const count = Math.max(2, Math.min(4, Number(String(manifest.players ?? '2').split('-')[0]) || 2))
  const party = (page) => page.evaluate(() => window.__kitParty && { status: window.__kitParty.status, error: window.__kitParty.error, code: window.__kitParty.code, joinUrl: window.__kitParty.joinUrl, players: window.__kitParty.players.length, started: !window.__kitParty.public.lobby }).catch(() => null)
  const controllerFrame = (page) => page.frames().find((f) => f.url().endsWith('/frame.html'))
  const ctl = async (page, fn, arg) => {
    const frame = controllerFrame(page)
    return frame ? frame.evaluate(fn, arg).catch(() => null) : null
  }
  /** Wait for fn to return something truthy, polling; null on timeout. */
  const until = async (fn, ms = NET_MEET_MS) => {
    const deadline = Date.now() + ms
    while (Date.now() < deadline) {
      const v = await fn()
      if (v) return v
      await new Promise((r) => setTimeout(r, 200))
    }
    return null
  }
  // A view as the phones get it: numbers rounded like snapshot() in net.js.
  const round = (v) => JSON.stringify(v ?? {}, (_k, x) => (typeof x === 'number' ? Math.round(x * 100) / 100 : x))
  try {
    const tvContext = await browser.newContext({ viewport: VIEWPORT, deviceScaleFactor: 1 })
    contexts.push(tvContext)
    await tvContext.addInitScript(() => (window.__kitPartyTest = true))
    const tv = await tvContext.newPage()
    tv.on('pageerror', (err) => errors.push(`the game crashed during the party check: ${err.message}`))
    await tv.goto(`${server.url}/${entry}`, { waitUntil: 'load', timeout: 20_000 })
    const opened = await until(async () => {
      const s = await party(tv)
      if (s?.code) return s
      if (!s || s.status === 'idle') {
        await tv.keyboard.down('Space')
        await tv.waitForTimeout(120)
        await tv.keyboard.up('Space')
      }
      return null
    })
    if (!opened) {
      const s = await party(tv)
      errors.push(s ? `the party never opened (${s.status}${s.error ? `, "${s.error}"` : ''}). Keep the flow from the party template: title (A) → lobby.open()` : 'this party game never created its party (createParty from party.js)')
      return { errors, warnings }
    }
    if (!opened.joinUrl) errors.push('the party has no join link, so the lobby has no QR code')

    // Phones join through the join page, as people would.
    const phones = []
    for (let i = 0; i < count; i++) {
      const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true })
      contexts.push(context)
      const page = await context.newPage()
      page.on('pageerror', (err) => errors.push(`the phone controller crashed: ${err.message}`))
      await page.goto(`${relay.joinBase}/j/${opened.code}`, { waitUntil: 'load', timeout: 20_000 })
      await page.fill('#name', `Phone ${i + 1}`)
      await page.click('#go')
      phones.push(page)
    }
    const ids = []
    for (const [i, page] of phones.entries()) {
      const id = await until(() => ctl(page, () => window.controller?.me?.id))
      if (!id) {
        const notice = await page.textContent('#notice-text').catch(() => '')
        errors.push(`phone ${i + 1} joined but never got the game's controller ("${notice}"). Party games pass controls to createParty for a shared layout, or keep their own controller.html next to index.html`)
        return { errors, warnings }
      }
      ids.push(id)
    }
    const started = await until(async () => (await party(tv))?.started, NET_MEET_MS)
    if (!started) errors.push(`with ${count} phones in, the party lobby never started the game. Keep lobby.update() from party-lobby.js and start when it returns "start"`)

    // Shared layouts: the phone shows the game's layout, and pressing one of its buttons reaches
    // party.pad(id) on the TV.
    const shared = await tv.evaluate(() => Boolean(window.__kitParty.public.controls)).catch(() => false)
    if (shared) {
      const layout = await until(() => ctl(phones[0], () => document.querySelector('#pp')?.dataset.layout), 3000)
      if (!layout) errors.push(`the phones never showed a shared layout. Keep controller-layouts.js next to party.js (${CMD} update-runtime puts it back)`)
      const button = layout && (await ctl(phones[0], () => document.querySelector('#pp .pp-btn[data-b]')?.dataset.b ?? null))
      if (button) {
        // Runs in the phone's frame, so it gets everything as its argument.
        const pointer = ([type, b]) => document.querySelector(`#pp .pp-btn[data-b="${b}"]`)?.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, pointerId: 9 }))
        await ctl(phones[0], pointer, ['pointerdown', button])
        const held = await until(() => tv.evaluate(([id, b]) => window.__kitParty.pad(id).held(b), [ids[0], button]), 3000)
        if (!held) errors.push(`pressing ${button.toUpperCase()} on a phone's ${layout} layout never showed up in party.pad(id) on the TV. Call party.update() every frame`)
        await ctl(phones[0], pointer, ['pointerup', button])
      }
    }

    // Controls: a phone's input reaches the TV.
    await ctl(phones[0], () => window.controller.input({ x: 1, y: 0, a: true }))
    const moved = await until(() => tv.evaluate((id) => window.__kitParty.inputs[id]?.x === 1, ids[0]), 3000)
    if (!moved) errors.push("a phone's controller.input({ x: 1 }) never showed up in party.inputs on the TV")
    await ctl(phones[0], () => window.controller.input({}))

    // Private views: each phone sees exactly what the TV wrote for it.
    await tv.waitForTimeout(600)
    for (const [i, page] of phones.entries()) {
      const same = await until(async () => {
        const theirs = await ctl(page, () => JSON.stringify(window.controller.mine))
        const ours = await tv.evaluate((id) => window.__kitParty.views[id] ?? {}, ids[i]).then(round)
        return theirs !== null && JSON.stringify(JSON.parse(theirs)) === ours
      }, 3000)
      if (!same) errors.push(`phone ${i + 1} doesn't show its own party.view(id) (what the TV wrote for it): check that the game writes views by player id`)
    }

    // A latecomer, after the game started: the TV sends it everything at once, before and
    // while its controller page arrives, and it must still end up with its own view.
    const maxPlayers = Number(String(manifest.players ?? '').split('-').at(-1)) || count
    if (maxPlayers > count) {
      const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true })
      contexts.push(context)
      const late = await context.newPage()
      late.on('pageerror', (err) => errors.push(`the phone controller crashed: ${err.message}`))
      await late.goto(`${relay.joinBase}/j/${opened.code}`, { waitUntil: 'load', timeout: 20_000 })
      await late.fill('#name', 'Latecomer')
      await late.click('#go')
      const id = await until(() => ctl(late, () => window.controller?.me?.id))
      const same =
        id &&
        (await until(async () => {
          const theirs = await ctl(late, () => JSON.stringify(window.controller.mine))
          const ours = await tv.evaluate((pid) => window.__kitParty.views[pid] ?? {}, id).then(round)
          return theirs !== null && JSON.stringify(JSON.parse(theirs)) === ours
        }, 3000))
      if (!same) errors.push("a phone that joined after the game started doesn't show its own party.view(id)")
    }

    // A phone that reloads (or locks and comes back) gets its seat back.
    const before = relay.stats.bytes
    await phones[0].reload({ waitUntil: 'load' })
    const back = await until(() => ctl(phones[0], () => window.controller?.me?.id))
    if (back !== ids[0]) errors.push(`a phone that reloaded came back as ${back ?? 'nobody'} instead of its old seat ${ids[0]}`)
    await tv.waitForTimeout(NET_PLAY_MS)
    const perSecond = Math.round(((relay.stats.bytes - before) / (NET_PLAY_MS + 1000)) * 1000)
    if (perSecond > NET_WARN_BYTES_PER_SEC * count) {
      warnings.push(`${count} phones used about ${Math.round(perSecond / 1024)} KB/s through the relay. Keep party.public and views to what phones show; the game itself stays on the TV`)
    }

    // For the TV pass, which can't get a party going by itself: on a TV, Back opens the app's menu
    // and the game is told it is paused. Its pause menu must answer. Asked last and never an error
    // here, so nothing the party check requires changes.
    try {
      if (await tv.evaluate(() => window.__game?.state?.screen === 'playing')) {
        await tv.evaluate((event) => window.dispatchEvent(new Event(event)), `${brand.slug}:pause`)
        pausedOnBack = Boolean(await until(() => tv.evaluate(() => window.__game?.state?.screen === 'paused'), 2000))
      }
    } catch {
      /* the TV pass then has nothing to go on, and holds nothing against the game */
    }
  } catch (err) {
    errors.push(`the party check failed: ${err.message}`)
  } finally {
    await Promise.all(contexts.map((c) => c.close()))
  }
  return { errors, warnings, back: pausedOnBack }
}

/**
 * Games with phone-pads.js: the room opens, a phone joins through the real join page and gets a
 * shared layout, and moving its stick moves the game's input like a controller would.
 */
async function phonePadCheck(browser, server, entry, relay) {
  const errors = []
  const warnings = []
  const contexts = []
  const until = async (fn, ms = NET_MEET_MS) => {
    const deadline = Date.now() + ms
    while (Date.now() < deadline) {
      const v = await fn().catch(() => null)
      if (v) return v
      await new Promise((r) => setTimeout(r, 200))
    }
    return null
  }
  try {
    const tvContext = await browser.newContext({ viewport: VIEWPORT, deviceScaleFactor: 1 })
    contexts.push(tvContext)
    const tv = await tvContext.newPage()
    tv.on('pageerror', (err) => errors.push(`the game crashed during the phone check: ${err.message}`))
    await tv.goto(`${server.url}/${entry}`, { waitUntil: 'load', timeout: 20_000 })
    const made = await until(() => tv.evaluate(() => Boolean(window.__kitPhones)), 5000)
    if (!made) {
      errors.push('this game has phone-pads.js but never called connectPhones(input, …) at start-up')
      return { errors, warnings }
    }
    await tv.evaluate(() => window.__kitPhones.phones.open())
    const code = await until(() => tv.evaluate(() => window.__kitPhones.phones.code))
    if (!code) {
      const s = await tv.evaluate(() => window.__kitPhones.phones.party.error).catch(() => '')
      errors.push(`the phone room never opened${s ? ` ("${s}")` : ''}`)
      return { errors, warnings }
    }
    const context = await browser.newContext({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true })
    contexts.push(context)
    const phone = await context.newPage()
    phone.on('pageerror', (err) => errors.push(`the phone controller crashed: ${err.message}`))
    await phone.goto(`${relay.joinBase}/j/${code}`, { waitUntil: 'load', timeout: 20_000 })
    await phone.fill('#name', 'Phone')
    await phone.click('#go')
    const frame = () => phone.frames().find((f) => f.url().endsWith('/frame.html'))
    const layout = await until(async () => frame()?.evaluate(() => document.querySelector('#pp')?.dataset.layout))
    if (!layout) {
      errors.push(`a phone joined but never showed a shared layout. Keep controller-layouts.js and controller.js next to phone-pads.js (${CMD} update-runtime puts them back)`)
      return { errors, warnings }
    }
    await frame().evaluate(() => window.controller.input({ n: 'check', x: 1, y: 0 }))
    const moved = await until(() => tv.evaluate(() => window.__kitPhones.input.pads.some((p) => p.virtual && p.connected && p.x === 1)), 3000)
    if (!moved) errors.push("a phone's stick never reached input.pads on the game. Keep input.update(dt) running every frame, on every screen")
  } catch (err) {
    errors.push(`the phone check failed: ${err.message}`)
  } finally {
    await Promise.all(contexts.map((c) => c.close()))
  }
  return { errors, warnings }
}

/** True when the screen is a single flat color (nothing drawn, or a crash to black). */
export async function looksBlank(page, png) {
  return page.evaluate(async (dataUrl) => {
    const img = new Image()
    img.src = dataUrl
    await img.decode()
    const canvas = document.createElement('canvas')
    canvas.width = 160
    canvas.height = 100
    const ctx = canvas.getContext('2d')
    ctx.drawImage(img, 0, 0, 160, 100)
    const { data } = ctx.getImageData(0, 0, 160, 100)
    const counts = new Map()
    for (let i = 0; i < data.length; i += 4) {
      const key = `${data[i] >> 3},${data[i + 1] >> 3},${data[i + 2] >> 3}`
      counts.set(key, (counts.get(key) ?? 0) + 1)
    }
    // Ignore single stray samples (scaling noise); anything else drawn counts.
    return [...counts.values()].filter((n) => n >= 2).length <= 1
  }, `data:image/png;base64,${png.toString('base64')}`)
}

/** The file a shape is drawn from: its own, else (banner and landscape) the hero's, else none (made from the screenshot). */
export const artSource = (manifest, kind) => manifest.art?.[kind] ?? (ART_FROM_HERO.includes(kind) ? manifest.art?.hero : undefined)

/**
 * Render one shape of the game's art at its exact size. SVG and HTML open as documents at the
 * shape's own viewport (so they can use the bundled fonts and lay out for each shape); an SVG's
 * root is sized to the viewport and, unless it sets its own preserveAspectRatio, cropped like a
 * picture. Pictures fill the shape (object-fit: cover), anchored at the centre and 30% down.
 * With no source, the shape is made from the screenshot (the cover with the title).
 * `errors` collects the page's errors, for art-shots. Returns a line for each font the art names
 * that it can't have (fontProblems): the build fails on them, art-shots prints them.
 */
export async function renderArt(browser, server, manifest, kind, target, { errors } = {}) {
  const size = ART[kind]
  const page = await browser.newPage({ viewport: size, deviceScaleFactor: 1 })
  if (errors) {
    page.on('pageerror', (e) => errors.push(e.message))
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
  }
  let problems = []
  try {
    const source = artSource(manifest, kind)
    if (source && /\.(svg|html)$/i.test(source)) {
      await page.goto(`${server.url}/__src/${encodeURI(source)}`, { waitUntil: 'load' })
      await page.evaluate(async ({ css, size }) => {
        const doc = document.documentElement
        const svg = doc.namespaceURI === 'http://www.w3.org/2000/svg'
        if (svg) fitSvg(doc)
        const style = svg ? document.createElementNS('http://www.w3.org/2000/svg', 'style') : document.createElement('style')
        style.textContent = css
        ;(document.head ?? doc).appendChild(style)
        await Promise.all([...document.fonts].map((f) => f.load().catch(() => {})))
        await document.fonts.ready

        // Fill the viewport like a picture with object-fit: cover at 50% 30%: the drawing is
        // scaled to cover the shape and the viewBox is cropped to what shows.
        function fitSvg(root) {
          const plain = (v) => (/^\s*\d+(\.\d+)?(px)?\s*$/.test(v ?? '') ? parseFloat(v) : 0)
          const vb = root.viewBox?.baseVal
          const box = vb && vb.width > 0 && vb.height > 0 ? [vb.x, vb.y, vb.width, vb.height] : plain(root.getAttribute('width')) && plain(root.getAttribute('height')) ? [0, 0, plain(root.getAttribute('width')), plain(root.getAttribute('height'))] : null
          root.setAttribute('width', size.width)
          root.setAttribute('height', size.height)
          if (!box) return
          if (root.hasAttribute('preserveAspectRatio')) {
            if (!vb?.width) root.setAttribute('viewBox', box.join(' '))
            return
          }
          const [x, y, w, h] = box
          const scale = Math.max(size.width / w, size.height / h)
          const [cw, ch] = [size.width / scale, size.height / scale]
          root.setAttribute('viewBox', `${x + (w - cw) * 0.5} ${y + (h - ch) * 0.3} ${cw} ${ch}`)
        }
      }, { css: fontFaces(server.url), size })
      await redrawAfterFonts(page)
      problems = fontProblems(source, await missingFonts(page), DOCS_URL)
    } else if (source) {
      await page.setContent(
        `<style>html,body{margin:0;background:#000}img{display:block;width:${size.width}px;height:${size.height}px;object-fit:cover;object-position:center 30%}</style>` +
          `<img src="${server.url}/__src/${encodeURI(source)}">`
      )
      await page.locator('img').evaluate((img) => img.decode())
    } else {
      await page.setContent(fallbackArt(kind, manifest.name, server.url, size))
      await page.evaluate(() => document.fonts.ready)
      await page.locator('img').evaluate((img) => img.decode())
    }
    await page.waitForTimeout(150)
    await page.screenshot({ path: target, clip: { x: 0, y: 0, ...size } })
  } finally {
    await page.close()
  }
  return problems
}

/** Fit inside the capture budget without cropping HUD elements or enlarging small images. */
export async function renderShot(browser, server, source, target) {
  const page = await browser.newPage({ viewport: SHOT, deviceScaleFactor: 1 })
  try {
    await page.setContent(
      `<style>html,body{margin:0;background:#000}img{display:block;width:100vw;height:100vh;object-fit:contain}</style>` +
        `<img src="${server.url}/__src/${encodeURI(source)}">`
    )
    const size = await page.locator('img').evaluate(async (img) => {
      await img.decode()
      return { width: img.naturalWidth, height: img.naturalHeight }
    })
    const scale = Math.min(1, SHOT.width / size.width, SHOT.height / size.height)
    await page.setViewportSize({
      width: Math.max(1, Math.round(size.width * scale)),
      height: Math.max(1, Math.round(size.height * scale))
    })
    await page.screenshot({ path: target, type: 'jpeg', quality: 85 })
    return size
  } finally {
    await page.close()
  }
}

export function shotWarnings(rel, size) {
  return size.width < SHOT.width && size.height < 1080
    ? [`art.screenshots "${rel}" is ${size.width} × ${size.height}. For sharper images use a 1920 px wide capture.`]
    : []
}

/** A warning for each rendered art PNG over ART_WARN_BYTES. */
function artSizeWarnings(out) {
  const mb = (bytes) => (bytes / 1024 / 1024).toFixed(1)
  return ART_SHAPES.flatMap((kind) => {
    const file = join(out, ART_DIR, `${kind}.png`)
    const size = existsSync(file) ? statSync(file).size : 0
    return size > ART_WARN_BYTES
      ? [`${ART_DIR}/${kind}.png is ${mb(size)} MB (phones skip art over 8 MB): keep each picture under ${mb(ART_WARN_BYTES)} MB with fewer fine details and less noise or grain`]
      : []
  })
}

const escapeHtml = (s) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])

/** Screenshot (+ title on the cover). Used for a shape the game has no art for. */
function fallbackArt(kind, name, base, size) {
  const cover = kind === 'cover'
  return `<style>${fontFaces(base)}
    html,body{margin:0;width:${size.width}px;height:${size.height}px;overflow:hidden;background:#0d0f14}
    img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;filter:saturate(1.1)}
    .shade{position:absolute;inset:0;background:linear-gradient(to top,rgba(13,15,20,.92),rgba(13,15,20,.15) 65%)}
    h1{position:absolute;left:36px;right:36px;bottom:40px;margin:0;color:#fff;
      font:700 64px/1 'Chakra Petch',sans-serif;text-shadow:0 2px 12px rgba(0,0,0,.5)}
  </style><img src="${base}/${ART_DIR}/screenshot.png"><div class="shade"></div>${cover ? `<h1>${escapeHtml(name)}</h1>` : ''}`
}

/** Zip each platform's build (a web zip, one per native platform, each named by its checksum) and copy the art next to them under release-asset names. */
function packageGame(id, out, { web, natives, shippedFor, art, shots = 0, clip = false }) {
  mkdirSync(distDir, { recursive: true })
  const zipDir = (dir, platform) => {
    const zip = join(distDir, `${id}-${platform}.zip`)
    rmSync(zip, { force: true })
    for (const name of readdirSync(distDir)) if (isBuildZipOf(name, id, platform)) rmSync(join(distDir, name))
    const result = spawnSync('zip', ['-qr', '-X', zip, '.'], { cwd: dir, encoding: 'utf8' })
    if (result.status !== 0) throw new GameError(id, `zip failed: ${result.stderr}`)
    // Named by its checksum, so a link to this build never serves another (old-builds.mjs).
    const file = describeFile(zip)
    const named = join(distDir, buildZipName(id, platform, file.sha256))
    renameSync(zip, named)
    return { ...file, path: named, name: basename(named) }
  }
  const files = {}
  if (web) files.web = zipDir(out, 'web')
  for (const [platform, native] of Object.entries(natives)) {
    // A native zip is the game's folder plus what the launcher reads: the manifest and the art.
    const stage = join(WORK_DIR, 'native', id, platform)
    rmSync(stage, { recursive: true, force: true })
    cpSync(native.dir, stage, { recursive: true })
    if (!platform.startsWith('windows')) chmodSync(join(stage, native.entry), 0o755)
    cpSync(join(out, ART_DIR), join(stage, ART_DIR), { recursive: true })
    writeFileSync(join(stage, MANIFEST_FILE), JSON.stringify(shippedFor({ [platform]: native.entry }, art), null, 2) + '\n')
    files[platform] = zipDir(stage, platform)
  }
  for (const kind of [...ART_SHAPES, ...(web ? ['screenshot'] : [])]) {
    const dest = join(distDir, `${id}-${kind}.png`)
    copyFileSync(join(out, ART_DIR, `${kind}.png`), dest)
    files[kind] = describeFile(dest)
  }
  // The game page's screenshots, in order, and its clip.
  for (let n = 1; n <= shots; n++) {
    const dest = join(distDir, `${id}-shot-${n}.jpg`)
    copyFileSync(join(out, ART_DIR, `shot-${n}.jpg`), dest)
    files[`shot-${n}`] = describeFile(dest)
  }
  if (clip) {
    const dest = join(distDir, `${id}-clip.webm`)
    copyFileSync(join(out, ART_DIR, 'clip.webm'), dest)
    files.clip = describeFile(dest)
  }
  return files
}

function describeFile(path) {
  return {
    path,
    name: basename(path),
    size: statSync(path).size,
    sha256: createHash('sha256').update(readFileSync(path)).digest('hex')
  }
}
