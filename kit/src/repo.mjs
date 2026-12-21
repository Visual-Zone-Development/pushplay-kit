import { createHash } from 'node:crypto'
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, isAbsolute, join, relative, resolve, sep } from 'node:path'
import Ajv from 'ajv/dist/2020.js'
import { ART, ART_FROM_HERO, ART_SHAPES, brand, CLIP, CMD, DOCS_URL, GAMES_DIR, IGNORE_FILE, MANIFEST_FILES, MAX_SHOTS, MIN_DESCRIPTION, RUNTIME_FILES, RUNTIME_HEADER_RE, SHOT } from './config.mjs'
import { templateInCode } from './menu-templates.mjs'
import { whatsNewAdvice } from './whats-new.mjs'

/** The game repo being built: where commands run from (CI and npm scripts both use the root). */
export const ROOT = resolve(process.env.KIT_REPO_ROOT ?? process.cwd())
/**
 * Scratch output: builds, rendered art and zips. Never inside the game repo (nothing the kit does
 * leaves files there); KIT_WORK_DIR names a folder, otherwise each repo gets its own under the
 * system's temp folder.
 */
export const WORK_DIR = process.env.KIT_WORK_DIR
  ? resolve(process.env.KIT_WORK_DIR)
  : join(tmpdir(), `${brand.slug}-work`, `${basename(ROOT).replace(/[^\w.-]+/g, '-')}-${createHash('sha1').update(ROOT).digest('hex').slice(0, 10)}`)
export const outDir = (id) => join(WORK_DIR, 'out', id)
export const distDir = join(WORK_DIR, 'dist')

// The schemas the launcher reads manifests and indexes with; these are copies of its published ones.
function loadSchema(name) {
  const file = join(import.meta.dirname, name)
  return new Ajv({ allErrors: true, strict: false }).compile(JSON.parse(readFileSync(file, 'utf8')))
}
const validateSchema = loadSchema('manifest.schema.json')
const validateIndexSchema = loadSchema('kit-index.schema.json')

// The platform's lists, a copy of the launcher's schema/categories.json (ADR 0025): which of a
// game's words players can find it by. Every launcher drops the rest.
const CATEGORIES = JSON.parse(readFileSync(join(import.meta.dirname, 'categories.json'), 'utf8'))
const GENRE_SLUGS = new Set(CATEGORIES.genres.map((g) => g.slug))
const TAG_SLUGS = new Set(CATEGORIES.tagGroups.flatMap((g) => g.tags.map((t) => t.slug)))
const categorySlug = (word) =>
  String(word)
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')

/**
 * What a manifest's words become in the launcher's categories: its genres (from "genres", and words
 * in "tags" that name one), the words that belong in "modes" or "inputs" instead, and the words on
 * no list, which players never see.
 */
export function categoryAdvice(manifest) {
  const genres = new Set()
  const dropped = []
  const elsewhere = []
  for (const g of manifest.genres ?? []) (GENRE_SLUGS.has(g) ? genres.add(g) : dropped.push(g))
  for (const word of manifest.tags ?? []) {
    const slug = categorySlug(word)
    const meaning = CATEGORIES.words[slug]
    if (GENRE_SLUGS.has(slug)) genres.add(slug)
    else if (TAG_SLUGS.has(slug) || meaning?.tag) continue
    else if (meaning?.genre) genres.add(meaning.genre)
    else if (meaning?.mode) elsewhere.push(`"${word}" goes in "modes" ("local-${meaning.mode}" or "online-${meaning.mode}")`)
    else if (meaning?.control) elsewhere.push(`"${word}" goes in "inputs" ("${meaning.control}")`)
    else dropped.push(word)
  }
  return { genres: [...genres].slice(0, 3), dropped, elsewhere }
}

/** Problems with a release index the kit is about to publish (empty when it's valid). */
export function validateIndex(index) {
  if (validateIndexSchema(index)) return []
  return (validateIndexSchema.errors ?? []).map((e) => `${e.instancePath || '(root)'} ${e.message}`)
}

export class GameError extends Error {
  constructor(id, message) {
    super(message)
    this.gameId = id
  }
}

const manifestIn = (dir) => MANIFEST_FILES.map((f) => join(dir, f)).find((f) => existsSync(f))

/**
 * 'single': the whole repo is one game (manifest at the root).
 * 'collection': one game per folder under games/ (the template layout).
 */
export function layout(root = ROOT) {
  return manifestIn(root) ? 'single' : 'collection'
}

/**
 * Every game in the repo: { id, dir, rel, manifestPath }. `rel` is the game's folder relative to
 * the repo root ('' for a single-game repo), used to tell which games a push changed.
 */
export function listGames(root = ROOT) {
  if (layout(root) === 'single') {
    const manifestPath = manifestIn(root)
    let id
    try {
      id = JSON.parse(readFileSync(manifestPath, 'utf8')).id
    } catch {
      id = undefined
    }
    return [{ id: typeof id === 'string' && id ? id : basename(root), dir: root, rel: '', manifestPath }]
  }
  const gamesRoot = join(root, GAMES_DIR)
  if (!existsSync(gamesRoot)) return []
  return readdirSync(gamesRoot, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => ({ id: d.name, dir: join(gamesRoot, d.name), rel: `${GAMES_DIR}/${d.name}`, manifestPath: manifestIn(join(gamesRoot, d.name)) }))
    .filter((g) => g.manifestPath)
    .sort((a, b) => a.id.localeCompare(b.id))
}

/** Never shipped from a game folder: tooling, notes and anything in the game's ignore file. */
const DEFAULT_IGNORES = ['tools', 'mockups', '*.py', '__pycache__', 'DESIGN.md', '*.psd', '*.ase', '*.aseprite', '*.blend', '*.kra']

/**
 * Also never shipped when the game is the repo root (a single-game repo): the repo's agent
 * prompts, glossary and docs sit next to the game there. Anchored, so only the root copies.
 */
const SINGLE_GAME_IGNORES = ['/AGENTS.md', '/CLAUDE.md', '/GLOSSARY.md', '/GLOSSARY-MAP.md', '/docs']

/**
 * Patterns for files to leave out of a game's build: the defaults plus one glob per line in
 * the game's ignore file (`#` comments; a trailing `/` matches a folder). Globs match a file or
 * folder name, or a path relative to the game folder when they contain a `/`; a leading `/` in
 * the defaults anchors a pattern to the game folder itself.
 */
export function ignorePatterns(game) {
  const patterns = [...DEFAULT_IGNORES, ...(game.rel === '' ? SINGLE_GAME_IGNORES : [])]
  const file = join(game.dir, IGNORE_FILE)
  if (existsSync(file)) {
    for (const raw of readFileSync(file, 'utf8').split('\n')) {
      const line = raw.trim()
      if (line && !line.startsWith('#')) patterns.push(line.replace(/^\.?\//, ''))
    }
  }
  return patterns
}

/** True when a file or folder (path relative to the game folder, forward slashes) matches a pattern. */
export function ignored(rel, patterns, isDir = false) {
  const name = rel.split('/').pop()
  return patterns.some((p) => {
    if (p.startsWith('/')) return rel === p.slice(1)
    const dirOnly = p.endsWith('/')
    const pattern = dirOnly ? p.slice(0, -1) : p
    if (dirOnly && !isDir) return false
    const re = new RegExp('^' + pattern.split('*').map((s) => s.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('.*') + '$')
    return re.test(pattern.includes('/') ? rel : name)
  })
}

/**
 * The games a command was given by id, or every game when it was given none. An id that isn't a
 * game here is an error that lists the games there is: it prints that and exits 1.
 */
export function gamesNamed(ids, games = listGames()) {
  const unknown = ids.filter((id) => !games.some((g) => g.id === id))
  if (unknown.length) {
    log(`Unknown game(s): ${unknown.join(', ')}. Games: ${games.map((g) => g.id).join(', ') || 'none'}`)
    process.exit(1)
  }
  return ids.length ? games.filter((g) => ids.includes(g.id)) : games
}

export function findGame(id, root = ROOT) {
  return listGames(root).find((g) => g.id === id)
}

export function readManifest(game) {
  try {
    return JSON.parse(readFileSync(game.manifestPath, 'utf8'))
  } catch (err) {
    throw new GameError(game.id, `${display(game.manifestPath)} is not valid JSON: ${err.message}`)
  }
}

/**
 * Branches the repo's manifests name in `channels` (`"branch": "next"`): pushes to them publish
 * to their own release, so players can follow them. Read from the branch being built.
 */
export function channelBranches(root = ROOT) {
  const branches = new Set()
  for (const game of listGames(root)) {
    let manifest
    try {
      manifest = readManifest(game)
    } catch {
      continue
    }
    for (const c of Array.isArray(manifest?.channels) ? manifest.channels : []) if (typeof c?.branch === 'string' && c.branch) branches.add(c.branch)
  }
  return [...branches]
}

/** Path relative to the repo root, for messages. */
export const display = (path) => relative(ROOT, path) || '.'

/** A game that takes phones as controllers (phone-pads.js): it needs the relay, like a party game. */
export function usesPhonePads(dir) {
  return ['', 'src'].some((sub) => existsSync(join(dir, sub, 'phone-pads.js')))
}

/**
 * A game with the kit's motion.js (swings, tilt, steering from a phone's sensors). Told by the
 * runtime header: a file of the game's own that happens to be called motion.js doesn't count.
 */
/** Whether the game has the kit's party-camera.js (phones as cameras), as a runtime file. */
export function usesPartyCamera(dir) {
  return ['', 'src'].some((sub) => {
    const file = join(dir, sub, 'party-camera.js')
    return existsSync(file) && RUNTIME_HEADER_RE.test(readFileSync(file, 'utf8').slice(0, 200))
  })
}

/**
 * Where a camera game's camera is (the manifest's "camera"): 'device' (the screen it runs on, a
 * webcam), 'phones' (each player's phone, through the join page) or 'both'. Without "camera",
 * a game that lists "camera" and "phones" plays with the phones' cameras, and one that lists
 * "camera" alone with the device's. null for a game without "camera" in "inputs".
 */
export function cameraSource(manifest) {
  const inputs = Array.isArray(manifest?.inputs) ? manifest.inputs : []
  if (!inputs.includes('camera')) return null
  if (['device', 'phones', 'both'].includes(manifest.camera)) return manifest.camera
  return inputs.includes('phones') ? 'phones' : 'device'
}

/** Folders that hold built output, downloaded packages or files copied in as they are, not the game's own code. */
const NOT_OWN_CODE = ['node_modules', 'dist', 'build', 'out', 'art', 'public', 'vendor']

/**
 * The first of the game's own files (scripts and pages, not the kit's runtime files, built output
 * or bundled libraries) that asks for this device's camera, relative to the game's folder, or null.
 */
export function deviceCameraCall(dir, depth = 0) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.name.startsWith('.') || NOT_OWN_CODE.includes(entry.name)) continue
    const path = join(dir, entry.name)
    if (entry.isDirectory()) {
      const found = depth < 3 ? deviceCameraCall(path, depth + 1) : null
      if (found) return join(entry.name, found)
    } else if (/\.(m?js|[jt]sx?|html?)$/.test(entry.name) && !/\.min\.js$/.test(entry.name)) {
      const text = readFileSync(path, 'utf8')
      if (/\bgetUserMedia\b/.test(text) && !RUNTIME_HEADER_RE.test(text.slice(0, 200))) return entry.name
    }
  }
  return null
}

export function usesMotion(dir) {
  return ['', 'src'].some((sub) => {
    const file = join(dir, sub, 'motion.js')
    return existsSync(file) && RUNTIME_HEADER_RE.test(readFileSync(file, 'utf8').slice(0, 200))
  })
}

/** Path inside root, or null if it escapes. */
export function inside(root, rel) {
  const target = resolve(root, rel)
  const fromRoot = relative(root, target)
  if (fromRoot.startsWith('..' + sep) || fromRoot === '..' || isAbsolute(fromRoot)) return null
  return target
}

function packageJson(dir) {
  try {
    return JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8'))
  } catch {
    return null
  }
}

/**
 * How to build the game: 'npm' runs its package.json "build" script and ships the output folder;
 * 'static' ships the folder as-is. The manifest's build.preset wins ("vite" means npm).
 */
export function buildMode(game, manifest) {
  // Nothing is built: the game's files are the zips on the repo's normal releases.
  if (manifest.release && !manifest.build?.outputs) return 'release'
  // The game's own build makes a folder per platform (any engine); the kit packages them.
  if (manifest.build?.outputs) return 'outputs'
  const preset = manifest.build?.preset
  if (preset === 'static') return 'static'
  if (preset === 'vite') return 'npm'
  return packageJson(game.dir)?.scripts?.build ? 'npm' : 'static'
}

const TOP_FIELDS = ['id', 'name', 'description', 'version', 'entry', 'release', 'build', 'launch', 'web', 'art', 'controls', 'tags', 'genres', 'modes', 'players', 'online', 'party', 'phone', 'inputs', 'movedFrom', 'type', 'howToPlay', 'whatsNew']
const PLATFORM_FIELDS = ['web', 'linux-x64', 'linux-arm64', 'windows-x64', 'darwin-arm64', 'darwin-x64']

/** The real field a mistyped one is closest to, when it is close (one or two letters off, or the start of a platform name). */
function nearestField(name, instancePath) {
  const candidates = /\/(entry|release|launch|outputs)$/.test(instancePath) ? PLATFORM_FIELDS : TOP_FIELDS
  const distance = (a, b) => {
    const row = Array.from({ length: b.length + 1 }, (_, i) => i)
    for (let i = 1; i <= a.length; i++) {
      let prev = i - 1
      row[0] = i
      for (let j = 1; j <= b.length; j++) {
        const next = Math.min(row[j] + 1, row[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1))
        prev = row[j]
        row[j] = next
      }
    }
    return row[b.length]
  }
  const lower = name.toLowerCase()
  const prefixed = candidates.filter((c) => c.startsWith(lower + '-'))
  if (prefixed.length) return prefixed[0]
  const best = candidates.map((c) => [c, distance(lower, c)]).sort((a, b) => a[1] - b[1])[0]
  return best && best[1] <= 2 ? best[0] : null
}

/**
 * Validate a game's manifest. Returns { errors, warnings } as readable sentences
 * aimed at whoever (or whatever AI) is fixing the game.
 */
export function validateManifest(game, manifest) {
  const errors = []
  const warnings = []
  const where = display(game.manifestPath)

  if (!validateSchema(manifest)) {
    const found = validateSchema.errors ?? []
    // A field the manifest doesn't have (usually a typo) explains everything that follows from it,
    // so it is reported alone: fix the name and check again.
    const unknown = found.filter((e) => e.params?.additionalProperty)
    if (unknown.length) {
      for (const e of unknown) {
        const at = e.instancePath ? `${e.instancePath.slice(1).replaceAll('/', '.')}: ` : ''
        const name = e.params.additionalProperty
        const near = nearestField(name, e.instancePath)
        errors.push(`${where}: ${at}"${name}" isn't a field${near ? `. Did you mean "${near}"?` : ` (the fields are listed at ${DOCS_URL}#the-manifest)`}`)
      }
      return { errors, warnings, share: [] }
    }
    for (const e of found) {
      // "must match one of" lines only repeat what the specific lines beside them say.
      if (['anyOf', 'oneOf', 'const'].includes(e.keyword) && found.length > 1) continue
      // An empty "inputs" gets its own line below, which says what to list.
      if (e.instancePath === '/inputs' && e.keyword === 'minItems') continue
      // Too many screenshots gets its own line below, which says how many the page shows.
      if (e.instancePath === '/art/screenshots' && e.keyword === 'maxItems') continue
      const path = e.instancePath ? e.instancePath.slice(1).replaceAll('/', '.') : '(root)'
      errors.push(`${where}: ${path} ${e.message}`)
    }
  }
  if (manifest.release && typeof manifest.release === 'object') {
    for (const [platform, name] of Object.entries(manifest.release)) {
      if (typeof name === 'string' && /[\\/]/.test(name)) errors.push(`${where}: release.${platform} "${name}" is a path. Give the file's name as it appears in the release (for example "${name.split(/[\\/]/).pop()}")`)
    }
  }
  if (game.rel && manifest.id !== game.id) errors.push(`${where}: "id" must match the folder name ("${game.id}")`)
  const mode = buildMode(game, manifest)
  // What makes a game look and filter better in the library is asked for, never demanded: a
  // brand-new game plays (and is published) before it has any of it. `share` names what is
  // still to do before showing the game to anyone.
  const share = []
  const wanted = (message, what) => {
    warnings.push(message)
    if (what && !share.includes(what)) share.push(what)
  }
  /** What the check plays the game by, so it has to be there (except for a game that plays from its releases, which isn't played). */
  const needed = (message) => (mode === 'release' ? warnings : errors).push(message)
  if (manifest.release && manifest.build) errors.push(`${where}: "release" plays the game from the repo's normal releases, so there is nothing to build: remove "build" (or remove "release" to have it built here)`)
  if (!manifest.description || manifest.description.trim().length < MIN_DESCRIPTION) {
    wanted(`${where}: add a "description" of 1–3 sentences (at least ${MIN_DESCRIPTION} characters). Players read it in the library`, 'a description')
  }

  const command = manifest.build?.command
  if (mode === 'release') {
    for (const platform of Object.keys(manifest.entry ?? {})) {
      if (typeof manifest.release === 'object' && !manifest.release[platform]) errors.push(`${where}: entry.${platform} has no file in "release": add "release": { "${platform}": "<the zip's name in your release>" }`)
    }
  } else if (mode === 'outputs') {
    // Every platform the game says it plays on needs its folder; the folders themselves are
    // checked after the build command has run.
    for (const platform of Object.keys(manifest.entry ?? {})) {
      if (!manifest.build.outputs[platform]) errors.push(`${where}: entry.${platform} has no folder in build.outputs: add "build": { "outputs": { "${platform}": "<folder>" } }`)
    }
    for (const platform of Object.keys(manifest.build.outputs)) {
      if (!manifest.entry?.[platform]) errors.push(`${where}: build.outputs.${platform} has no entry.${platform}: say which file in that folder starts the game`)
    }
  } else {
    for (const platform of Object.keys(manifest.entry ?? {})) {
      if (platform !== 'web') errors.push(`${where}: entry.${platform} needs "build": { "outputs": { "${platform}": "<the folder your build writes>" } } so it can be packaged`)
    }
  }
  if (mode === 'static') {
    const entry = manifest.entry?.web
    if (!entry) errors.push(`${where}: games without a build step need "entry": { "web": "index.html" }`)
    else if (!command && (!inside(game.dir, entry) || !existsSync(join(game.dir, entry)))) errors.push(`${where}: entry.web "${entry}" doesn't exist`)
  }
  if (mode === 'npm' && !command && !packageJson(game.dir)?.scripts?.build) {
    errors.push(`${where}: build preset "vite" needs a package.json with a "build" script`)
  }
  const web = Boolean(manifest.entry?.web)

  for (const kind of ART_SHAPES) {
    const rel = manifest.art?.[kind]
    if (!rel) {
      // Banner and landscape are made from the hero's source, or from the screenshot as the hero is.
      if (ART_FROM_HERO.includes(kind)) continue
      // A cover can be made from a screenshot, and only web builds are played to take one.
      if (mode === 'release') warnings.push(`no art.${kind}: the launcher makes one up. Add a ${ART[kind].width}×${ART[kind].height} picture to the repo and name it in "art" for a real one`)
      else if (web) warnings.push(`no art.${kind}: ${kind === 'hero' ? 'the hero, banner and landscape' : 'one'} will be generated from a screenshot, but custom art looks much better`)
      else if (!errors.some((e) => e.includes('needs art.cover and art.hero'))) errors.push(`${where}: a game with no web build needs art.cover and art.hero (there is no screenshot to make them from)`)
      continue
    }
    if (!/\.(svg|html|png|jpe?g|webp)$/i.test(rel)) errors.push(`${where}: art.${kind} must be .svg, .html, .png, .jpg or .webp`)
    const file = inside(game.dir, rel)
    if (!file || !existsSync(file) || !statSync(file).isFile()) errors.push(`${where}: art.${kind} "${rel}" doesn't exist`)
    else if (mode === 'release' && /\.(svg|html)$/i.test(rel)) {
      warnings.push(`art.${kind} "${rel}" is drawn by the ${brand.name} build, so the launcher only shows it once the workflow file is added. Without the workflow, use a .png, .jpg or .webp`)
    } else if (/\.(svg|html)$/i.test(rel) && readFileSync(file, 'utf8').includes('PLACEHOLDER ART')) {
      wanted(`${display(file)} is still the placeholder, so the library shows the starter's picture. Design real ${kind} art for this game`, kind === 'cover' ? 'your own cover' : 'your own banner')
    }
  }
  const media = mediaProblems(game, manifest)
  errors.push(...media.map((problem) => `${where}: ${problem}`))
  if (!manifest.controls) warnings.push(`set "controls": "gamepad" once the game works with a controller`)
  // Genres, modes and tags are the platform's lists (ADR 0015, 0025): a word on none of them is dropped.
  const advice = categoryAdvice(manifest)
  if (!advice.genres.length) wanted(`${where}: add "genres" (1–3 from the list in the build guide, the main one first, e.g. ["arcade"]) so players can find the game by genre`, 'genres')
  if (advice.elsewhere.length) warnings.push(`${where}: in "tags", ${advice.elsewhere.join('; ')}. How a game is played together or controlled isn't a tag`)
  if (advice.dropped.length) {
    const words = advice.dropped.map((w) => `"${w}"`).join(', ')
    warnings.push(`${where}: ${words} ${advice.dropped.length === 1 ? 'isn’t' : 'aren’t'} on ${brand.name}'s lists, so players never see ${advice.dropped.length === 1 ? 'it' : 'them'}. Use a genre, or a tag from the build guide's "Genres, modes and tags"`)
  }
  // The game's page shows its screenshots: a web game can take them itself, from a shot list.
  if (web && mode !== 'release' && !manifest.art?.screenshots?.length) {
    wanted(`${where}: add screenshots for the game's page: write the moments to show in art/shots.json and run ${CMD} screenshots, which plays the game, takes them at ${SHOT.width}×${SHOT.height} and lists them in "art"`, 'screenshots')
  }
  // What's new on the game's page: a line per version in pushplay.json, in a player's words (ADR 0028).
  const news = whatsNewAdvice(manifest)
  if (news?.missing) {
    wanted(`${where}: add a What's new line for ${news.version}: "whatsNew": { "${news.version}": "…" }, what a player will notice in this version, in a sentence. The game's page shows it`, "What's new")
  } else if (news?.developer) {
    warnings.push(`${where}: What's new for ${news.version} reads like a note for developers (it ${news.developer}). Players see it on the game's page: say what they will notice, e.g. "A shooting range to warm up in"`)
  }
  const takesPhones = Boolean(manifest.party) || usesPhonePads(game.dir)
  const inputs = Array.isArray(manifest.inputs) ? manifest.inputs : null
  const phonesHint = takesPhones ? ` This game takes phones: list "phones"${usesMotion(game.dir) ? ' and "motion"' : ''}.` : ''
  if (!inputs) {
    needed(`${where}: add "inputs": the ways the whole game, menus included, plays, from "gamepad", "keyboard", "mouse", "touch", "phones", "motion" and "camera" (list only what works).${phonesHint}`)
  } else if (!inputs.length) {
    needed(`${where}: "inputs" is empty, so nothing plays the game: list what it plays with, from "gamepad", "keyboard", "mouse", "touch", "phones", "motion" and "camera".${phonesHint}`)
  } else {
    if (inputs.includes('phones') && !takesPhones) {
      errors.push(`${where}: "inputs" lists "phones", but the game doesn't take them: make it a party game ("party": true) or add phones as controllers (phone-pads.js), or remove "phones"`)
    }
    if (inputs.includes('motion') && !(inputs.includes('phones') && usesMotion(game.dir))) {
      errors.push(`${where}: "inputs" lists "motion", which needs "phones" in "inputs" and the kit's motion.js (${CMD} new-game <id> --party --controller motion adds it), or remove "motion"`)
    }
    const camera = cameraSource(manifest)
    if (manifest.camera !== undefined && !inputs.includes('camera')) {
      errors.push(`${where}: "camera" says where the game's camera is, but "inputs" doesn't list "camera": add it, or remove "camera"`)
    }
    if (camera === 'phones' || camera === 'both') {
      const why = manifest.camera ? `"camera": "${manifest.camera}"` : `"inputs" lists "camera" and "phones", so the camera is on the players' phones, which`
      if (!inputs.includes('phones')) errors.push(`${where}: ${why} needs "phones" in "inputs"`)
      else if (!manifest.party) errors.push(`${where}: ${why} needs a party game ("party": true): phones lend their cameras through the party's join page`)
      else if (!usesPartyCamera(game.dir))
        errors.push(
          `${where}: ${why} needs the kit's party-camera.js on the TV (${CMD} new-game <id> --party --controller camera adds it; ${CMD} update-runtime keeps it current)${manifest.camera ? '' : `. If the camera is the screen's own (a webcam), add "camera": "device"`}`
        )
    }
    // Nothing in a game's own code would fail a check here: the launcher refuses the call quietly,
    // and the player is never asked, so the game looks as if the camera is switched off.
    const asks = camera === 'phones' ? deviceCameraCall(game.dir) : null
    if (asks) {
      warnings.push(
        `${where}: ${asks.split(sep).join('/')} asks for this device's camera (getUserMedia), but ${manifest.camera ? '"camera": "phones" says' : '"inputs" lists "camera" and "phones" without "camera", which says'} the camera is on the players' phones, so the launcher never lets the game have it, never asks the player and shows no Camera switch. If the game also plays with the screen's own camera (a webcam), add "camera": "both" (or "device" with no phones' cameras)`
      )
    }
    if (inputs.includes('camera') && inputs.length === 1) {
      warnings.push(`${where}: "inputs" lists only "camera", so the game can't be played where there is no camera (a Steam Deck, most TVs) or when the player says no to it, and the check plays it without one. List the controls it also plays with`)
    }
    if (takesPhones && !inputs.includes('phones')) {
      warnings.push(`${where}: the game takes phones, so add "phones" to "inputs"${usesMotion(game.dir) ? ' (and "motion": it reads their motion)' : ''}`)
    }
  }
  // A phone game plays by touch, or (with no "touch") with a controller paired to the phone: device-gate.js asks for one.
  if (manifest.phone && manifest.inputs?.length && !manifest.inputs.includes('touch') && !manifest.inputs.includes('gamepad')) {
    errors.push(`${where}: a phone game ("phone": { "orientation": "${manifest.phone.orientation}" }) is played by touch, or with a controller paired to the phone, so "inputs" must include "touch" or "gamepad" (the phone pass plays it that way)`)
  }
  if (manifest.phone && manifest.inputs?.length && !manifest.inputs.includes('touch') && manifest.phone.orientation !== 'landscape') {
    warnings.push(`${where}: a phone game played with a controller ("phone" without "touch" in "inputs") is held sideways in a controller clip or on a stand: "orientation": "landscape" fits it best`)
  }

  return { errors, warnings, share }
}

/**
 * What is wrong with the game page's screenshots and clip (art.screenshots, art.clip): too many,
 * a file that isn't a picture (or a WebM), one that isn't in the game's folder, a clip that is too big.
 */
function mediaProblems(game, manifest) {
  const problems = []
  const shots = Array.isArray(manifest.art?.screenshots) ? manifest.art.screenshots : []
  if (shots.length > MAX_SHOTS) problems.push(`art.screenshots lists ${shots.length} pictures, and the game's page shows up to ${MAX_SHOTS}: keep your best ${MAX_SHOTS}`)
  const found = (rel) => {
    const file = typeof rel === 'string' && inside(game.dir, rel)
    return !file || !existsSync(file) || !statSync(file).isFile() ? null : file
  }
  for (const rel of shots) {
    if (typeof rel !== 'string') continue
    if (!/\.(png|jpe?g|webp)$/i.test(rel)) problems.push(`art.screenshots "${rel}" must be a .png, .jpg or .webp picture`)
    else if (!found(rel)) problems.push(`art.screenshots "${rel}" doesn't exist${/^art\/screenshots\//.test(rel) ? `: run ${CMD} screenshots to take it` : ''}`)
  }
  const clip = manifest.art?.clip
  if (typeof clip === 'string') {
    const file = found(clip)
    if (!/\.webm$/i.test(clip)) problems.push(`art.clip "${clip}" must be a .webm video (${CMD} screenshots records one)`)
    else if (!file) problems.push(`art.clip "${clip}" doesn't exist`)
    else if (statSync(file).size > CLIP.maxBytes) {
      const mb = (bytes) => (bytes / 1_000_000).toFixed(1)
      problems.push(`art.clip "${clip}" is ${mb(statSync(file).size)} MB, over the ${mb(CLIP.maxBytes)} MB a clip may be: record a shorter one (up to ${CLIP.maxSeconds} s), or one with less moving at once`)
    }
  }
  return problems
}

/**
 * Options for spawning npm/npx. On Windows they're .cmd scripts, which Node only runs through a
 * shell; `quote` the arguments then (paths there often have spaces, and can't contain quotes).
 */
export const npmSpawn = process.platform === 'win32' ? { shell: true } : {}
export const quote = (args) => (process.platform === 'win32' ? args.map((a) => (/\s/.test(a) ? `"${a}"` : a)) : args)

export function log(message = '') {
  process.stdout.write(message + '\n')
}


/**
 * The game's own code that calls createUI, and the menu template it names: { file, template }
 * (see templateInCode), or null when no file does (the game draws its screens itself).
 */
export function menusInCode(dir, depth = 0) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.name.startsWith('.') || ['node_modules', 'dist', 'build', 'out', 'art'].includes(entry.name)) continue
    const path = join(dir, entry.name)
    if (entry.isDirectory()) {
      if (depth < 3) {
        const found = menusInCode(path, depth + 1)
        if (found) return found
      }
    } else if (/\.(m?js|ts)$/.test(entry.name) && !RUNTIME_FILES.includes(entry.name)) {
      const template = templateInCode(readFileSync(path, 'utf8'))
      if (template) return { file: path, template }
    }
  }
  return null
}
