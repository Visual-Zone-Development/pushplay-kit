// Which menu template a game starts from (ui-templates.js has the templates themselves). A
// template is only a starting point: a game can switch it with one word in createUI, make one its
// own (eject-menus), or draw its menus itself. Nothing checks that a game uses the one suggested.

/** The templates createUI takes, the standard first. */
export const MENU_TEMPLATES = ['console', 'marquee', 'storybook', 'party', 'cinematic', 'zen']

/** What each looks like, in a line. */
export const MENU_TEMPLATE_LOOKS = {
  console: "PushPlay's own look: a list down the left, the key art on the right",
  marquee: 'arcade: a big centred name, chunky buttons, scanlines',
  storybook: 'the key art full screen, the menu on a framed paper card, a serif title',
  party: 'big coloured tiles in a grid, the players along the bottom',
  cinematic: 'the scene full screen, a text-only menu low on the left',
  zen: 'a centred title, a small centred menu and a lot of space'
}

/** How it's played together: these mean everyone is on one screen. */
const LOCAL_MODES = ['phones', 'local-versus', 'local-coop']

/** Mood and look tags, in the order they're read (the manifest's own order wins between them). */
const TAG_TEMPLATES = {
  'pixel-art': 'marquee',
  retro: 'marquee',
  neon: 'marquee',
  cozy: 'storybook',
  wholesome: 'storybook',
  'hand-drawn': 'storybook',
  'story-rich': 'storybook',
  spooky: 'cinematic',
  minimalist: 'zen',
  relaxing: 'zen'
}

const GENRE_TEMPLATES = {
  arcade: 'marquee',
  platformer: 'marquee',
  racing: 'marquee',
  rhythm: 'marquee',
  adventure: 'storybook',
  rpg: 'storybook',
  horror: 'cinematic',
  survival: 'cinematic',
  puzzle: 'zen',
  'card-and-board': 'zen',
  educational: 'zen',
  'trivia-and-word': 'zen',
  party: 'party',
  sports: 'party'
}

/** The most players a manifest's "players" allows ('1', '2-4', 4). */
function maxPlayers(players) {
  const m = /^(\d+)(?:-(\d+))?$/.exec(String(players ?? '1'))
  return m ? Number(m[2] ?? m[1]) : 1
}

/**
 * The template a game is best started from, by what pushplay.json says it is, and why:
 * { template, why }. How it's played together comes first (everyone on one screen: party), then
 * its mood and look tags, then its genres (the weakest sign); otherwise the console.
 */
export function pickTemplate(manifest = {}) {
  const modes = manifest.modes ?? []
  const tags = manifest.tags ?? []
  const genres = manifest.genres ?? []
  if (manifest.party) return { template: 'party', why: 'it is a party game ("party": true)' }
  const local = modes.find((mode) => LOCAL_MODES.includes(mode))
  if (local) return { template: 'party', why: `everyone plays on one screen ("modes" has "${local}")` }
  if (!manifest.online && maxPlayers(manifest.players) >= 3) return { template: 'party', why: `up to ${maxPlayers(manifest.players)} players share one screen ("players": "${manifest.players}")` }
  const tag = tags.find((t) => TAG_TEMPLATES[t])
  if (tag) return { template: TAG_TEMPLATES[tag], why: `its look or mood ("tags" has "${tag}")` }
  const genre = genres.find((g) => GENRE_TEMPLATES[g])
  if (genre) return { template: GENRE_TEMPLATES[genre], why: `its genre ("genres" has "${genre}")` }
  return { template: 'console', why: 'the standard look: nothing in pushplay.json asks for another' }
}

/**
 * Which template a game's code uses: the name in its createUI({ template }), 'custom' for a
 * template object of its own, 'console' for createUI without one, or null when it has no createUI
 * (it draws its screens itself).
 */
export function templateInCode(source) {
  const call = /createUI\(\s*\{([\s\S]*?)\}\s*\)/.exec(source)
  if (!call) return null
  const named = /\btemplate\s*:\s*['"`]([a-z-]+)['"`]/.exec(call[1])
  if (named) return named[1]
  return /\btemplate\b/.test(call[1]) ? 'custom' : 'console'
}
