import { readFileSync } from 'node:fs'
import { join } from 'node:path'

// The product's names and addresses live in brand.json, so they never appear in this code.
export const brand = JSON.parse(readFileSync(join(import.meta.dirname, 'brand.json'), 'utf8'))

/**
 * Bumped whenever the kit's files change (kit-lock.json holds their hash; a test enforces the bump).
 * ci.mjs writes it into the release index, so the launcher can tell a repo its kit is outdated.
 */
export const KIT_VERSION = 61
/**
 * Runtime modules copied into every game; `update-runtime` replaces them by this header. The number
 * after `v` is the KIT_VERSION that shipped the file, so a game folder says which kit it carries.
 */
export const RUNTIME_HEADER = `// ${brand.slug} runtime v`
/** Matches the header whatever the product was called when the file was written. */
export const RUNTIME_HEADER_RE = /^\/\/ \S+ runtime v/
export const RUNTIME_FILES = ['input.js', 'menu.js', 'fit.js', 'audio.js', 'save.js', 'settings.js', 'prompts.js', 'touch.js', 'device-gate.js', 'ui.js', 'ui-templates.js', 'fonts.js']
/** Party games' runtime modules (templates/party), refreshed the same way in games that have party.js. */
export const PARTY_RUNTIME_FILES = ['party.js', 'party-lobby.js', 'qr.js', 'controller.js', 'controller-layouts.js', 'phone-menus.js']
/** Party runtime modules only some games have (templates/party-motion): refreshed where present, never added. */
export const PARTY_OPTIONAL_FILES = ['motion.js', 'party-camera.js']
/** Where each optional party file's template lives (kit/src/templates/<group>/<file>). */
export const PARTY_OPTIONAL_GROUPS = { 'motion.js': 'party-motion', 'party-camera.js': 'party-camera' }
/**
 * The phone layouts a game can give its players (controller-layouts.js), for new-game --controller.
 * custom: the game's own controller.html instead.
 */
export const CONTROLLER_LAYOUTS = ['classic', 'pad', 'twin', 'dpad', 'tap', 'swipe', 'slider', 'trackpad', 'choices', 'motion', 'camera', 'gamepad']
/** Phones as controllers in any game (templates/party): phone-pads.js and what it builds on (net.js too). */
export const PHONE_RUNTIME_FILES = ['phone-pads.js', 'party.js', 'qr.js', 'controller.js', 'controller-layouts.js']
/** Online games' runtime modules (templates/online), refreshed in games that have net.js (party games too: party.js builds on net.js). */
export const ONLINE_RUNTIME_FILES = ['net.js', 'lobby.js']
/** Per-game ignore list (one glob per line) for files that are never shipped. */
export const IGNORE_FILE = `.${brand.slug}ignore`

/** Current manifest name first, then names from before any rename. */
export const MANIFEST_FILES = brand.manifestFiles
export const MANIFEST_FILE = MANIFEST_FILES[0]
export const RELEASE_TAG = brand.releaseTag
/** Pushes to the `beta` branch publish here instead: the game's beta channel, with its own index. */
export const BETA_RELEASE_TAG = brand.betaReleaseTag ?? `${brand.slug}-beta`
export const BETA_BRANCH = 'beta'

/**
 * The release another branch publishes to: `<slug>-<branch>`, lowercased, with anything but
 * letters and digits as dashes (`beta` is BETA_RELEASE_TAG). The launcher looks for the same name.
 */
export function branchReleaseTag(branch) {
  if (branch === BETA_BRANCH) return BETA_RELEASE_TAG
  const name = branch.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')
  return `${brand.slug}-${name}`
}

/**
 * The release a push publishes to: the default branch's builds are the stable channel, the `beta`
 * branch's the beta channel, and a branch a channel in pushplay.json names (`"branch": "next"`)
 * its own. Other branches only build and check (null), as does a branch whose release name would
 * be the stable one's.
 */
export function releaseTagFor(branch, defaultBranch, channelBranches = []) {
  if (branch === defaultBranch) return RELEASE_TAG
  if (branch !== BETA_BRANCH && !channelBranches.includes(branch)) return null
  const tag = branchReleaseTag(branch)
  return tag === RELEASE_TAG || tag === `${brand.slug}-` ? null : tag
}
export const INDEX_ASSET = brand.indexAsset

/**
 * How the person ran the kit, for the commands its messages suggest ("<name> check"). The
 * command-line runner sets it; the kit itself is never on anyone's PATH.
 */
export const CMD = process.env.KIT_COMMAND ?? brand.slug

/**
 * The one file a game repo keeps for builds: a short workflow that calls the shared build
 * (BUILD_WORKFLOW) in the plugin repo. The kit itself is never copied into a game repo.
 */
export const WORKFLOW_FILE = `.github/workflows/${brand.slug}.yml`
export const BUILD_WORKFLOW = `${brand.pluginRepo}/.github/workflows/build.yml@${brand.buildRef}`
/** Where the release puts the kit inside the plugin repo: next to the command-line runner that unpacks it. */
export const KIT_ZIP_PATH = `plugins/${brand.slug}/skills/${brand.slug}-rules/kit.zip`
/** Where the manifest's JSON Schema is published, for editors and agents. */
export const MANIFEST_SCHEMA_URL = `https://raw.githubusercontent.com/${brand.pluginRepo}/${brand.buildRef}/schema/manifest.schema.json`
/** Where the build contract is written down; check messages point here. */
export const DOCS_URL = `https://github.com/${brand.pluginRepo}/blob/main/docs/${brand.slug}-build.md`

/** Collection repos keep one game per folder here; single-game repos have the manifest at the root. */
export const GAMES_DIR = 'games'

/** The Steam Deck's screen. Games are checked (and screenshotted) at this size. */
export const VIEWPORT = { width: 1280, height: 800 }

/**
 * The shapes of art every build makes, each for its own places in the launcher and the phone app:
 * cover (the library tile, with the title), hero (the wide picture at the top of a game's page),
 * banner (a 6:1 strip) and landscape (16:9, behind a game on a TV or a tablet).
 */
export const ART_SHAPES = ['cover', 'hero', 'banner', 'landscape']
/** Art sizes in px, from brand.json (the launcher's own copy is its source of truth). */
export const ART = Object.fromEntries(ART_SHAPES.map((shape) => [shape, brand.art[shape]]))
/** Shapes made from the hero's source when the manifest names none of their own. */
export const ART_FROM_HERO = ['banner', 'landscape']
/**
 * The game page's screenshots (brand.json media.screenshot, the launcher's copy is the source):
 * the build fits every one to this size, 16:10 like the game's own screen, and `screenshots`
 * takes them at it. A page shows up to MAX_SHOTS.
 */
export const SHOT = brand.media.screenshot
export const MAX_SHOTS = 8
/** How far a screenshot's shape may be from SHOT's before the build says it crops it (2%). */
export const SHOT_SHAPE_SLACK = 0.02
/** The game page's clip (brand.json media.clip): a WebM of up to `maxSeconds`, at most `maxBytes`. */
export const CLIP = brand.media.clip
/** Above this a rendered art PNG gets a warning: phones skip art over 8 MB. */
export const ART_WARN_BYTES = 6 * 1024 * 1024

/** How long the headless check lets a game run before judging it. */
export const CHECK_RUN_MS = 3000
/** How long a game that isn't built on the kit's runtime (an engine export still unpacking) gets to show its first picture. */
export const CHECK_FIRST_PICTURE_MS = 30_000
/** A second, denser 16:9 window the check also opens (Legion Go class screens and launcher zoom), small enough for a software GPU in CI. */
export const VIEWPORT_DENSE = { width: 1280, height: 720, deviceScaleFactor: 2 }

/**
 * The phone pass (games with "phone" in their manifest): a 6.1" phone, touch only, at 3× pixels.
 * The logical spaces are 720×1280 (portrait) and 1280×720 (landscape); see fit.js.
 */
export const VIEWPORT_PHONE = {
  portrait: { width: 390, height: 844, deviceScaleFactor: 3 },
  landscape: { width: 844, height: 390, deviceScaleFactor: 3 }
}
/** Smallest text a phone game may draw, in game units of a 720-wide (short side) space: about 4.5 mm on a 6.1" phone. */
export const PHONE_MIN_TEXT_PX = 32

/**
 * The TV pass (tv-pass.mjs): what decides whether a game earns the TV label. A 1080p Android TV
 * gives the app's WebView 960×540 CSS pixels at 2×, and the app's device hint says it is slow.
 */
export const VIEWPORT_TV = { width: 960, height: 540, deviceScaleFactor: 2 }
export const TV_DEVICE = { kind: 'tv', performance: 'low' }
/** The kit version whose runtime files first follow the device hint (fit.js draws at 1×, save.js starts graphics on low). */
export const TV_RUNTIME_KIT = 26
/** The runtime files that follow the hint: each one a game has must be from TV_RUNTIME_KIT or later. */
export const TV_RUNTIME_FILES = ['fit.js', 'save.js', 'settings.js']
/**
 * Smallest text a game may draw on a TV, in game units of an 800-tall space: 10 CSS px of the TV's
 * 540, 20 px on a 1080p panel, and the smallest label the kit's own party lobby draws. Well under
 * the 24 px the rules ask of menus and HUD: it catches text nobody can read from a sofa.
 */
export const TV_MIN_TEXT_PX = 15
/**
 * The frame-time step: how much the CPU is slowed (CDP Emulation.setCPUThrottlingRate), how long
 * the game is played that way, how much of that is left out while it settles, and the frame rate
 * under which the mobile app calls a session slow (its SLOW_DEFAULTS.fps, pad-shell.ts).
 *
 * All four, and TV_MIN_TEXT_PX above, are FIRST GUESSES. None has been measured against a real
 * Chromecast, Google TV Streamer or Fire TV yet: they are tuned from real TVs in
 * Visual-Zone-Development/pushplay#70. Until then the step only catches a game that is far too
 * heavy. It promises no frame rate on a streaming stick: it runs in a headless browser on a build
 * server, with a software GPU, not on a TV's. For that reason a game that draws with WebGL is
 * measured and reported but not judged on it (tv-pass.mjs).
 */
export const TV_CPU_THROTTLE = 4
export const TV_PLAY_MS = 20_000
export const TV_SETTLE_MS = 2000
export const TV_SLOW_FPS = 24

/**
 * The content security policy the phone app serves every game with: a copy of gameCsp() in the
 * launcher repo's apps/mobile/src/game-host/serve.ts (Visual-Zone-Development/pushplay), which is
 * the source; change both together. No inline <script>, no eval or new Function, no iframes; only
 * the game's own files, plus the relay for an online or party game (`relays`: the relay's
 * addresses, wss:// and https://). The check serves a web build with it as report-only, so a
 * game that breaks it still runs here and in the launcher, and gets a ⚠ for what phones would block.
 */
export function phonePolicy(relays = []) {
  return [
    `default-src 'self'`,
    `script-src 'self' 'wasm-unsafe-eval'`,
    `style-src 'self' 'unsafe-inline'`,
    `img-src 'self' data: blob:`,
    `media-src 'self' data: blob:`,
    `font-src 'self' data:`,
    `connect-src ${["'self'", ...relays].join(' ')}`,
    `worker-src 'self' blob:`,
    `frame-src 'none'`,
    `object-src 'none'`,
    `base-uri 'self'`,
    `form-action 'none'`
  ].join('; ')
}

/** Online games: the hosted relay (wss://), and the port of the local one `npm run dev` starts. */
export const RELAY_URL = brand.relayUrl ?? ''
export const LOCAL_RELAY_PORT = 5174
/** The two-copy online check: how long the copies get to meet, and how long they then play. */
export const NET_MEET_MS = 10_000
export const NET_PLAY_MS = 3000
/**
 * Once both copies are in a room: how long the host gets to start the match and the second copy to
 * hear of it, and how much longer the second copy then gets for the first game state. A 3D game on
 * a CI runner's software renderer draws a few frames a second with two copies open, so the start can
 * take over 10 s there. A game that works never waits this long; one that is broken fails as before.
 */
export const NET_START_MS = 30_000
export const NET_STATE_MS = 10_000
/** Then the second copy is asked directly, and gets this long to answer: one that draws slowly answers late. */
export const NET_ANSWER_MS = 20_000
/** Above this, the check warns that a game sends more than it needs to (bytes/s through the relay). */
export const NET_WARN_BYTES_PER_SEC = 20 * 1024

/** Minimum description length, so the library always has something useful to show. */
export const MIN_DESCRIPTION = 20

/**
 * Fonts available to art files by name (injected when art is rendered, so text looks the same
 * on every machine). family → [fontsource package, weights]. Only the Latin woff2 files load.
 * Every one is under the SIL Open Font License (art/FONT-LICENSES.md lists them; a test checks).
 * Art may also bring its own font file with an @font-face (art/fonts.mjs).
 */
export const ART_FONTS = {
  // Plain and friendly
  Rubik: ['rubik', [400, 700, 900]],
  Fredoka: ['fredoka', [500, 700]],
  // Sporty and cartoon
  Bungee: ['bungee', [400]],
  'Lilita One': ['lilita-one', [400]],
  Bangers: ['bangers', [400]],
  'Russo One': ['russo-one', [400]],
  // Sci-fi and tech
  'Chakra Petch': ['chakra-petch', [600, 700]],
  Orbitron: ['orbitron', [700, 900]],
  Audiowide: ['audiowide', [400]],
  // Military and gritty
  'Black Ops One': ['black-ops-one', [400]],
  // Horror
  Creepster: ['creepster', [400]],
  'Metal Mania': ['metal-mania', [400]],
  // Fantasy and storybook
  Cinzel: ['cinzel', [700, 900]],
  'Pirata One': ['pirata-one', [400]],
  // Retro arcade
  'Press Start 2P': ['press-start-2p', [400]],
  Silkscreen: ['silkscreen', [400, 700]],
  VT323: ['vt323', [400]],
  // Elegant serif
  'Playfair Display': ['playfair-display', [700, 900]],
  // Handwritten and brush
  'Kaushan Script': ['kaushan-script', [400]],
  'Caveat Brush': ['caveat-brush', [400]],
  // Condensed
  'Bebas Neue': ['bebas-neue', [400]],
  Anton: ['anton', [400]],
  Oswald: ['oswald', [500, 700]]
}

/**
 * The ways to play an index's "inputs" may carry: launchers before "phones" and "motion" read any
 * other value as a broken index, so ci.mjs leaves those out (they reach the index as party,
 * phonePads and motion).
 */
export const INDEX_INPUTS = ['gamepad', 'keyboard', 'mouse', 'touch']
/**
 * The screens the text is measured on: the pass opens each item of the title menu in turn with the
 * remote (and Settings from the pause menu, when the title has none). At most TV_TOUR_ITEMS of
 * them, in at most TV_TOUR_MS, each looked at for TV_LOOK_MS: a few frames, not TV_SETTLE_MS, so
 * the tour adds a second or so to a build, not a minute.
 */
export const TV_TOUR_ITEMS = 8
export const TV_TOUR_MS = 8000
export const TV_LOOK_MS = 150
