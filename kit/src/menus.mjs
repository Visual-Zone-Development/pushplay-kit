// <kit> menus [game-id ...]
// Which menu template each game uses, and the one its pushplay.json suggests, with why. Only a
// suggestion: a game keeps any template it likes, makes one its own (eject-menus) or draws its
// menus itself, and nothing checks it.
import { relative } from 'node:path'
import { CMD } from './config.mjs'
import { MENU_TEMPLATE_LOOKS, pickTemplate } from './menu-templates.mjs'
import { findGame, listGames, log, menusInCode, readManifest } from './repo.mjs'

const ids = process.argv.slice(2).filter((a) => !a.startsWith('--'))
const games = ids.length ? ids.map((id) => findGame(id) ?? { missing: id }) : listGames()
if (!games.length) {
  log(`No games here. Make one with ${CMD} new-game <id>.`)
  process.exit(1)
}

let failed = false
for (const game of games) {
  if (game.missing) {
    log(`${game.missing}: no game with that id here.`)
    failed = true
    continue
  }
  const manifest = readManifest(game)
  const { template, why } = pickTemplate(manifest)
  const now = menusInCode(game.dir)
  log(`${game.id}`)
  if (!now) log('  Now:       its own screens (no createUI in its code)')
  else log(`  Now:       ${now.template === 'custom' ? 'a template of its own' : `${now.template}, ${MENU_TEMPLATE_LOOKS[now.template] ?? 'not a kit template'}`} (${relative(game.dir, now.file)})`)
  log(`  Suggested: ${template}, ${MENU_TEMPLATE_LOOKS[template]}: ${why}.`)
  if (now && now.template !== template && now.template !== 'custom') log(`  To switch: template: '${template}' in createUI. To start one of your own from it: ${CMD} eject-menus ${template}${ids.length || games.length > 1 ? ` ${game.id}` : ''}`)
}
if (failed) process.exit(1)
