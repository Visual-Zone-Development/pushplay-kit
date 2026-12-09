// <kit> new-game <game-id> [--workshop] [--vite] [--phone [portrait|landscape]] [--online | --party [--controller <layout>|custom]] [--players 2-4] [--menus <template>] [--name "Display Name"]
// Creates a game from the starter template: title, pause and settings screens that work with a
// controller, a keyboard, a mouse and touch (keep the ones that suit the game), a manifest, and
// placeholder art.
//   Where: a repo with a games/ folder is a workshop (a collection of games), so the game goes in
//   games/<game-id>/. Otherwise the repo becomes this one game, at the root, unless --workshop
//   asks for a workshop (it creates games/). A repo that already has a game at the root can't
//   take another: finished workshop games move into repos like that with the kit's promote.
//   default:   plain HTML + ES modules, no build step (best for most 2D games)
//   --vite:    a Vite project, for games that need npm packages (three.js, etc.)
//   --online:  online multiplayer through the shared relay: net.js, a controller lobby, and a
//              starter where the host runs the game. --players sets how many (default 2).
//   --party:   a party game: it runs on the TV and players join from their phones (QR code or
//              room code) or with local controllers. Phones show one of the kit's shared layouts
//              (--controller classic, the default: a stick and A B X Y; pad, twin, dpad, tap,
//              swipe, slider, trackpad, choices, motion, camera, gamepad; see controller-layouts.js), which
//              the kit keeps up to date, or with --controller custom a phone screen of the game's
//              own (controller.html). motion also adds motion.js, which reads the phone on the TV;
//              camera adds party-camera.js, which reads each phone's camera (body points) on the TV.
//              --players sets how many (default 2-8, up to 16).
//   --phones:  phones as controllers, in a game that isn't a party game (single-player too): a
//              "Connect a phone" screen with a QR code, and every phone that joins shows a shared
//              layout and is a controller in input.pads (phone-pads.js). Not with --party, which
//              has phones already.
//   --phone:   a phone game: the 720×1280 portrait or 1280×720 landscape space, the
//              "phone" manifest field, on-screen touch controls (touch.js), a layout inside the
//              safe area and text at the phone minimum. Works with --online; not with --party
//              (the TV runs a party game). The check adds the touch-only phone pass.
//   --menus:   the layout of the title, pause and results screens: console (PushPlay's own look),
//              marquee, storybook, party, cinematic or zen. Without it, the one pickTemplate
//              suggests from what new-game knows (a party game gets party; the rest console).
//              It is one word in game.js's createUI({ template }), so it is easy to change later
//              (`menus` suggests one from pushplay.json once its genres and tags are in).
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { join } from 'node:path'
import { brand, CMD, CONTROLLER_LAYOUTS, DOCS_URL, GAMES_DIR, MANIFEST_FILE, MANIFEST_SCHEMA_URL, PARTY_RUNTIME_FILES, PHONE_RUNTIME_FILES, RUNTIME_FILES, WORKFLOW_FILE } from './config.mjs'
import { callerWorkflow } from './workflow.mjs'
import { MENU_TEMPLATES, MENU_TEMPLATE_LOOKS, pickTemplate } from './menu-templates.mjs'
import { layout, log, npmSpawn, ROOT } from './repo.mjs'

const gamesRoot = join(ROOT, GAMES_DIR)

const args = process.argv.slice(2)
const vite = args.includes('--vite')
const workshop = args.includes('--workshop')
const online = args.includes('--online')
const party = args.includes('--party')
const phones = args.includes('--phones')
const valueOf = (flag) => (args.indexOf(flag) >= 0 ? args[args.indexOf(flag) + 1] : undefined)
const name = valueOf('--name')
const controller = valueOf('--controller') ?? 'classic'
const players = valueOf('--players') ?? (party ? '2-8' : online ? '2' : '1')
const ORIENTATIONS = ['portrait', 'landscape']
const phoneValue = valueOf('--phone')
const phone = args.includes('--phone') && ORIENTATIONS.includes(phoneValue) ? phoneValue : null
const id = args.find((a, i) => !a.startsWith('--') && !['--name', '--players', '--controller', '--menus'].includes(args[i - 1]) && !(args[i - 1] === '--phone' && ORIENTATIONS.includes(a)))
const [minPlayers, maxPlayers = minPlayers] = players.split('-').map(Number)
/** The menu template: asked for, or suggested from what new-game knows of the game so far. */
const picked = pickTemplate({ party, online, players, modes: party ? ['phones'] : [] })
const menus = valueOf('--menus') ?? picked.template

if (!id || !/^[a-z0-9][a-z0-9-]{0,63}$/.test(id)) {
  log('Usage: ' + CMD + ' new-game <game-id> [--workshop] [--vite] [--phone portrait|landscape] [--online | --party [--controller <layout>|custom]] [--players 2-4] [--menus <template>] [--name "Display Name"]')
  log('  game-id: lowercase letters, digits and dashes, e.g. tower-panic')
  process.exit(1)
}
if (!/^\d+(-\d+)?$/.test(players) || !(minPlayers >= 1 && maxPlayers >= minPlayers && maxPlayers <= (party ? 16 : 8)) || (online && minPlayers < 2)) {
  log('--players is a count or range like 2 or 2-4 (online games: 2 to 8; party games: up to 16)')
  process.exit(1)
}
if (!MENU_TEMPLATES.includes(menus)) {
  log(`--menus is a menu template: ${MENU_TEMPLATES.map((t) => `${t} (${MENU_TEMPLATE_LOOKS[t]})`).join('; ')}`)
  process.exit(1)
}
if (online && party) {
  log('Pick one: --online (every player runs the game) or --party (the TV runs it, phones join)')
  process.exit(1)
}
if (args.includes('--phone') && !phone) {
  log('--phone needs how the phone is held: --phone portrait (720×1280) or --phone landscape (1280×720)')
  process.exit(1)
}
if (phones && party) {
  log('A party game takes phones already: drop --phones (--controller picks their layout)')
  process.exit(1)
}
if (phones && online) {
  log("--phones is for games played on one screen; an online game's players each have their own")
  process.exit(1)
}
if (phone && party) {
  log("A party game runs on the TV, so it isn't a phone game: drop --phone (phones join it as controllers)")
  process.exit(1)
}
if (![...CONTROLLER_LAYOUTS, 'custom'].includes(controller)) {
  log(`--controller is a shared phone layout (${CONTROLLER_LAYOUTS.join(', ')}; try them all with ${CMD} controllers) or custom (the game draws its own phone screen, controller.html)`)
  process.exit(1)
}
if (controller === 'camera' && !party) {
  log('--controller camera lends each phone\'s camera to a party game on the TV: add --party')
  process.exit(1)
}
if (layout() === 'single') {
  log(`This repo is already a game (${MANIFEST_FILE} at the root): one game per repo. Start the next one in a new repo (or make a workshop for many: new-game --workshop in an empty repo).`)
  process.exit(1)
}
// --workshop on a fresh repo: make it a workshop (games/), so this and later games live side by side.
if (workshop) mkdirSync(gamesRoot, { recursive: true })
// No games/ folder: this repo becomes the game itself.
const single = !existsSync(gamesRoot)
const dir = single ? ROOT : join(gamesRoot, id)
/** Where the game's files are, for messages: '' at the root, 'games/<id>/' in a collection. */
const at = single ? '' : `${GAMES_DIR}/${id}/`
if (!single && existsSync(dir)) {
  log(`games/${id} already exists.`)
  process.exit(1)
}
if (single) {
  const taken = ['index.html', 'game.js', 'src', 'art', 'vite.config.js'].filter((f) => existsSync(join(ROOT, f)))
  if (taken.length) {
    log(`This repo already has ${taken.join(', ')} at the root. Move them aside (or start in an empty folder) before making a game here.`)
    process.exit(1)
  }
}

const title = name ?? id.replace(/-/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())
const templates = join(import.meta.dirname, 'templates')
/** The drawing space: the Deck's 1280×800, or the phone space for the chosen orientation. */
const space = phone === 'portrait' ? { w: 720, h: 1280 } : phone === 'landscape' ? { w: 1280, h: 720 } : { w: 1280, h: 800 }
/** Lines marked // {{PHONES}} are the phone-controller parts of the starter: kept with --phones. */
const phoneLines = (text) =>
  text
    .split('\n')
    .filter((line) => phones || !line.endsWith(' // {{PHONES}}'))
    .map((line) => line.replace(/ \/\/ \{\{PHONES\}\}$/, ''))
    .join('\n')
const fill = (text) =>
  phoneLines(text)
    .replaceAll('{{NAME}}', title)
    .replaceAll('{{ID}}', id)
    .replaceAll('{{W}}', String(space.w))
    .replaceAll('{{H}}', String(space.h))
    .replaceAll('{{PHONE}}', String(Boolean(phone)))
    .replaceAll('{{ORIENTATION}}', phone ? `, orientation: '${phone}'` : '')
    .replaceAll('{{SLUG}}', brand.slug)
    .replaceAll('{{BRAND}}', brand.name)
    .replaceAll('{{MIN_PLAYERS}}', String(minPlayers))
    .replaceAll('{{MAX_PLAYERS}}', String(maxPlayers))
    .replaceAll('{{TEMPLATE}}', menus)
    .replaceAll('{{CONTROLS}}', controller === 'custom' ? 'null' : `'${controller}'`)

/** Copy a template folder, filling placeholders in text files. */
function copyTemplate(from, to) {
  mkdirSync(to, { recursive: true })
  for (const entry of readdirSync(from)) {
    const src = join(from, entry)
    const dest = join(to, entry)
    if (statSync(src).isDirectory()) copyTemplate(src, dest)
    else writeFileSync(dest, fill(readFileSync(src, 'utf8')))
  }
}

const codeDir = vite ? join(dir, 'src') : dir
copyTemplate(join(templates, 'static'), codeDir)
if (online) copyTemplate(join(templates, 'online'), codeDir) // its game.js replaces the offline one
if (party) {
  // party.js uses net.js's change tracking; the rest of net.js goes unused.
  writeFileSync(join(codeDir, 'net.js'), fill(readFileSync(join(templates, 'online/net.js'), 'utf8')))
  for (const file of [...PARTY_RUNTIME_FILES, 'game.js']) writeFileSync(join(codeDir, file), fill(readFileSync(join(templates, 'party', file), 'utf8')))
  // A phone screen of the game's own sits next to index.html (in public/ for Vite, so it's copied
  // as is). Shared layouts need nothing: party.js sends phones the kit's page.
  if (controller === 'custom') {
    const page = fill(readFileSync(join(templates, 'party-controllers', 'custom.html'), 'utf8'))
    mkdirSync(vite ? join(dir, 'public') : dir, { recursive: true })
    writeFileSync(join(vite ? join(dir, 'public') : dir, 'controller.html'), page)
  }
  // Motion: the TV side that reads it (a runtime file, so it stays in step with the phone's layout).
  if (controller === 'motion') writeFileSync(join(codeDir, 'motion.js'), fill(readFileSync(join(templates, 'party-motion/motion.js'), 'utf8')))
  // Phones as cameras: the TV side that reads the body points the join page sends.
  if (controller === 'camera') writeFileSync(join(codeDir, 'party-camera.js'), fill(readFileSync(join(templates, 'party-camera/party-camera.js'), 'utf8')))
}
// Phones as controllers (--phones): phone-pads.js and the party files under it.
if (phones) {
  writeFileSync(join(codeDir, 'net.js'), fill(readFileSync(join(templates, 'online/net.js'), 'utf8')))
  for (const file of PHONE_RUNTIME_FILES) writeFileSync(join(codeDir, file), fill(readFileSync(join(templates, 'party', file), 'utf8')))
}
// The runtime modules; the kit's update-runtime replaces them later, so extend them from game.js.
for (const file of RUNTIME_FILES) writeFileSync(join(codeDir, file), fill(readFileSync(join(templates, 'shared', file), 'utf8')))
copyTemplate(join(templates, 'shared/art'), join(dir, 'art'))

const manifest = {
  $schema: MANIFEST_SCHEMA_URL,
  id,
  name: title,
  description: '',
  version: '0.1.0',
  // What's new on the game's page: a line per version, in a player's words. Add one with each new version.
  whatsNew: { '0.1.0': 'The first playable version' },
  entry: { web: 'index.html' },
  art: { cover: 'art/cover.svg', hero: 'art/hero.svg' },
  controls: 'gamepad',
  inputs: ['gamepad', 'keyboard', 'mouse', 'touch', ...(party || phones ? ['phones'] : []), ...(controller === 'motion' ? ['motion'] : []), ...(party && controller === 'camera' ? ['camera'] : [])],
  players,
  tags: [],
  // How it's played together goes in "modes" (ADR 0025), not in tags.
  ...(online ? { modes: ['online-coop'], online: true } : {}),
  ...(party ? { genres: ['party'], modes: ['phones'], party: true } : {}),
  ...(phone ? { phone: { orientation: phone } } : {})
}

if (vite) {
  // index.html lives at the project root for Vite; the game code lives in src/.
  const html = readFileSync(join(codeDir, 'index.html'), 'utf8').replace('./game.js', './src/game.js')
  writeFileSync(join(dir, 'index.html'), html)
  rmSync(join(codeDir, 'index.html'))
  if (single) {
    // The game is the repo, so its package.json is the repo's.
    const file = join(ROOT, 'package.json')
    const pkg = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : { private: true, type: 'module' }
    pkg.name = id
    pkg.scripts = { ...pkg.scripts, build: 'vite build' }
    pkg.devDependencies = { vite: pkg.devDependencies?.vite ?? '^7.3.7', ...pkg.devDependencies }
    writeFileSync(file, JSON.stringify(pkg, null, 2) + '\n')
  } else {
    writeFileSync(
      join(dir, 'package.json'),
      JSON.stringify({ name: id, private: true, type: 'module', scripts: { dev: 'vite', build: 'vite build' }, devDependencies: { vite: '^7.3.7' } }, null, 2) + '\n'
    )
  }
  // Relative base so the build works from any folder.
  writeFileSync(join(dir, 'vite.config.js'), `import { defineConfig } from 'vite'\n\nexport default defineConfig({ base: './' })\n`)
  manifest.build = { preset: 'vite', output: 'dist' }
}

writeFileSync(join(dir, MANIFEST_FILE), JSON.stringify(manifest, null, 2) + '\n')

// Install the game's packages and write package-lock.json, so CI's install matches. Commit the
// lockfile. A workshop that lists its games as npm workspaces installs from the root; any other
// game installs in its own folder.
if (vite) {
  const rootPkg = existsSync(join(ROOT, 'package.json')) ? JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')) : null
  spawnSync('npm', ['install', '--no-audit', '--no-fund'], { ...npmSpawn, cwd: single || rootPkg?.workspaces ? ROOT : dir, stdio: 'inherit' })
}

// The one file the repo needs for builds: a short workflow that calls the shared build.
if (!existsSync(join(ROOT, WORKFLOW_FILE))) {
  mkdirSync(join(ROOT, WORKFLOW_FILE, '..'), { recursive: true })
  writeFileSync(join(ROOT, WORKFLOW_FILE), callerWorkflow())
  log(`Added ${WORKFLOW_FILE}: pushing this repo to GitHub builds, checks and publishes its games.`)
}

const kind = `${vite ? 'Vite' : 'plain HTML'}${phone ? `, ${phone} phone game (${space.w}×${space.h})` : ''}${online ? ', online' : ''}${phones ? ', phones as controllers' : ''}${party ? `, party with ${controller === 'custom' ? 'its own phone screen' : `the ${controller} phone layout`}` : ''}`
log(single ? `Created ${title} at the root of this repo (${kind}). This repo is now that one game.` : `Created games/${id}/ (${kind}).${workshop ? ' This repo is a workshop: make more games with new-game, and move finished ones into their own repos with ' + CMD + ' promote.' : ''}`)
log('Next:')
log(`  1. Write the game in ${at}${vite ? 'src/' : ''}game.js. Keep its title, pause and settings screens:`)
log(`     Menus: the ${menus} template, ${MENU_TEMPLATE_LOOKS[menus]}${valueOf('--menus') ? '' : ` (${picked.why})`}. Change it with one word, createUI({ template }); ${CMD} menus${single ? '' : ` ${id}`} suggests one once "genres" and "tags" are in.`)
log(`     input.js, menu.js, fit.js, audio.js, save.js, settings.js and prompts.js make them work with every input.`)
if (online) log(`     Online: the host runs the rules in hostUpdate() and writes net.state; everyone draws net.view. Don't edit net.js or lobby.js.`)
if (phones) log(`     Phones: the title's "Connect a phone" shows a QR code; each phone that joins is a controller in input.pads. Change its layout with phones.controls(…) (${CMD} controllers shows them all).`)
if (phone) log(`     Phone: lay everything out in ${space.w}×${space.h}, inside fit.safe (notch and home bar); text ≥ 32px; touch.js gives the stick and buttons. See ${DOCS_URL}#phones`)
if (party) {
  log(`     Party: the TV runs everything. party.public goes to every phone, party.view(id) to one phone only.`)
  if (controller === 'custom') log(`     The phone screen is ${at}${vite ? 'public/' : ''}controller.html. Don't edit party.js, party-lobby.js, qr.js, controller.js, controller-layouts.js, phone-menus.js or net.js.`)
  else log(`     Phones show the shared ${controller} layout: change it with party.controls(…) (${CMD} controllers shows them all). Read players with party.pad(id). Don't edit the party runtime files or net.js.`)
  if (controller === 'camera') log(`     Cameras: const cams = createPartyCamera(party) from party-camera.js; cams.update(dt) each frame, then cams.of(id).hands / .person.landmarks / .status. See ${DOCS_URL}#camera-games`)
  if (controller === 'motion') log(`     Motion: const motion = createMotion(party) from motion.js; motion.update(dt) each frame, then motion.of(id).tilt / .wheel / .swings. See ${DOCS_URL}#party-games`)
}
const target = single ? '' : ` ${id}`
log(`  2. Before you share it: fill in "description" and "genres" (and "tags", if any fit) in ${at}${MANIFEST_FILE} (keep only the inputs that suit the game${party ? `; a game played with phones alone lists just ${controller === 'motion' ? '"phones" and "motion"' : controller === 'camera' ? '"phones" and "camera"' : '"phones"'}` : ''}),`)
log(`     and replace ${at}art/cover.svg and hero.svg with real art. It plays without them.`)
log(`  3. ${CMD} dev${target}   → play it in a browser (add ?debug to the URL for the state overlay)`)
log(`  4. ${CMD} check${target} → must pass for the game to be published (it plays the game with each input it lists and says what is wrong)`)
log(`  5. Push the repo to GitHub. In ${brand.name}: Add game → Connect GitHub → pick this repo. It is in your library from then on, and every push updates it.`)
if (vite) log(`  npm packages: npm install <pkg>${single ? '' : ` (in games/${id}/)`}`)
