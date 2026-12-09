// <kit> update-runtime [game-id ...] [--help]
// Brings the runtime modules in the named games (every game when none is named) up to this kit's
// (input.js, menu.js, fit.js, …): files that carry the runtime header are replaced, missing ones
// are added, and a file the game wrote itself under the same name is left alone (with a note).
// --help prints the usage and the games it would touch, and changes nothing; any other flag is an
// error that changes nothing.
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { brand, CMD, KIT_VERSION, ONLINE_RUNTIME_FILES, PARTY_OPTIONAL_FILES, PARTY_OPTIONAL_GROUPS, PARTY_RUNTIME_FILES, PHONE_RUNTIME_FILES, RUNTIME_FILES, RUNTIME_HEADER_RE } from './config.mjs'
import { gamesNamed, listGames, log } from './repo.mjs'

/** Runtime files that old kits shipped without a header; games forked them, so they're replaced anyway. */
const LEGACY_RUNTIME = new Set(['input.js', 'menu.js', 'net.js', 'lobby.js'])
const templates = join(import.meta.dirname, 'templates')
// In the source the templates carry the product name as a placeholder; a packed kit has it filled in.
const fresh = (group, file) => readFileSync(join(templates, group, file), 'utf8').replaceAll('{{SLUG}}', brand.slug).replaceAll('{{BRAND}}', brand.name)

/**
 * Where a game's code and runtime files live: the game's folder, or its src/ when the entry is
 * there (src/game.js) or the runtime files are (a TypeScript game, whose entry is src/main.ts).
 */
const codeDirOf = (gameDir) => {
  const src = join(gameDir, 'src')
  const hasRuntime = (dir) => RUNTIME_FILES.some((f) => existsSync(join(dir, f)))
  return existsSync(join(src, 'game.js')) || (!hasRuntime(gameDir) && hasRuntime(src)) ? src : gameDir
}

const SOURCE_FILE_RE = /\.(?:js|mjs|jsx|ts|tsx)$/
const SKIPPED_FOLDERS = new Set(['node_modules', 'dist', 'build'])
const PHONE_PADS_IMPORT_RE = /from\s+['"](?:\.\.?\/)+phone-pads\.js['"]/
/** True when any source file under `dir` imports phone-pads.js (JavaScript or TypeScript, at any depth). */
const importsPhonePads = (dir) =>
  readdirSync(dir, { withFileTypes: true }).some((entry) => {
    if (entry.name.startsWith('.') || SKIPPED_FOLDERS.has(entry.name)) return false
    const path = join(dir, entry.name)
    if (entry.isDirectory()) return importsPhonePads(path)
    return SOURCE_FILE_RE.test(entry.name) && !entry.name.endsWith('.d.ts') && PHONE_PADS_IMPORT_RE.test(readFileSync(path, 'utf8'))
  })

/** Games built on the runtime: the ones this command has files for. */
const onRuntime = (game) => RUNTIME_FILES.some((f) => existsSync(join(codeDirOf(game.dir), f)))

const usage = (games) =>
  [
    `Usage: ${CMD} update-runtime [<id> ...]`,
    `  Brings the runtime files (${RUNTIME_FILES.join(', ')}, and the online, party and phone ones a game uses) up to kit v${KIT_VERSION}:`,
    `  files with the runtime header are replaced, missing ones are added, and a game's own file of the same name is kept.`,
    `  With ids, only those games; with none, every game built on the runtime.`,
    `  Games here built on the runtime: ${games.filter(onRuntime).map((g) => g.id).join(', ') || 'none'}`,
    `Options:`,
    `  -h, --help   print this and change nothing`
  ].join('\n')

const args = process.argv.slice(2)
const all = listGames()
if (args.some((a) => a === '--help' || a === '-h')) {
  log(usage(all))
  process.exit(0)
}
const flags = args.filter((a) => a.startsWith('-'))
if (flags.length) {
  log(`Unknown option(s): ${flags.join(', ')}. Nothing was changed.\n`)
  log(usage(all))
  process.exit(1)
}
const games = gamesNamed(args, all)

const replaced = []
const added = []
const forked = []
const kept = []
const touched = []
for (const game of games) {
  if (!onRuntime(game)) continue // not built on the runtime: leave it alone
  touched.push(game.id)
  const codeDir = codeDirOf(game.dir)
  // Party games (they have party.js) get the party modules too; online games (net.js) the online ones
  // (a party game's net.js as well: party.js builds on it; its lobby is party-lobby.js).
  // Phones as controllers: the game has phone-pads.js, or imports it (adding the import and running
  // update-runtime is how a game takes phones).
  const has = (f) => existsSync(join(codeDir, f))
  const phones = has('phone-pads.js') || importsPhonePads(codeDir)
  const party = has('party-lobby.js') || (has('party.js') && !phones)
  const online = has('net.js') || phones || party // party.js builds on net.js
  const onlineFiles = online ? ONLINE_RUNTIME_FILES.filter((f) => f === 'net.js' || existsSync(join(codeDir, f))) : []
  // Optional party files (motion.js, party-camera.js) are refreshed when the game has them and they carry the header.
  const optional = party ? PARTY_OPTIONAL_FILES.filter((f) => existsSync(join(codeDir, f)) && RUNTIME_HEADER_RE.test(readFileSync(join(codeDir, f), 'utf8'))) : []
  const partyFiles = [...new Set([...(party ? PARTY_RUNTIME_FILES : []), ...(phones ? PHONE_RUNTIME_FILES : [])])]
  const files = [...RUNTIME_FILES.map((f) => ['shared', f]), ...partyFiles.map((f) => ['party', f]), ...optional.map((f) => [PARTY_OPTIONAL_GROUPS[f], f]), ...onlineFiles.map((f) => ['online', f])]
  for (const [group, file] of files) {
    const dest = join(codeDir, file)
    const text = fresh(group, file)
    const rel = `${game.rel ? game.rel + '/' : ''}${codeDir === game.dir ? '' : 'src/'}${file}`
    if (!existsSync(dest)) {
      writeFileSync(dest, text)
      added.push(rel)
      continue
    }
    const current = readFileSync(dest, 'utf8')
    if (current === text) continue
    if (RUNTIME_HEADER_RE.test(current)) {
      writeFileSync(dest, text)
      replaced.push(rel)
    } else if (LEGACY_RUNTIME.has(file)) {
      writeFileSync(dest, text)
      forked.push(rel)
    } else kept.push(rel)
  }
}
if (replaced.length) log(`✓ replaced: ${replaced.join(', ')}`)
if (added.length) log(`✓ added: ${added.join(', ')}`)
if (forked.length) {
  log(`⚠ replaced without a runtime header (an old kit's copy, or hand-edited): ${forked.join(', ')}`)
  log(`  game-specific key aliases go through input.extendKeys({ KeyR: 'y' }) in game.js; re-add any other local changes there`)
}
if (kept.length) log(`⚠ kept (the game's own file shares a runtime name): ${kept.join(', ')}`)
const named = touched.length ? ` (${touched.join(', ')})` : ''
if (!touched.length) log(`No game${args.length ? ' named' : ' here'} is built on the runtime files, so there was nothing to update.`)
else if (!replaced.length && !added.length && !forked.length) log(`The runtime files${named} are already those of kit v${KIT_VERSION}.`)
else log(`\nRuntime files${named} are now those of kit v${KIT_VERSION}. Run \`${CMD} check\`, then commit.`)
