// <kit> eject-menus <template> [game-id]
// Makes a menu template the game's own: writes its drawing code into menus.js beside the file that
// calls createUI, and points createUI at it (template: menus). The game then changes its look
// freely; update-runtime never touches menus.js, and menu.js still does every input. It never
// overwrites a menus.js that is already there.
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, relative } from 'node:path'
import { CMD, DOCS_URL } from './config.mjs'
import { ejectedMenus } from './eject.mjs'
import { MENU_TEMPLATES, MENU_TEMPLATE_LOOKS } from './menu-templates.mjs'
import { findGame, listGames, log, menusInCode, ROOT } from './repo.mjs'

const [template, id] = process.argv.slice(2).filter((a) => !a.startsWith('--'))
const usage = () => {
  log(`Usage: ${CMD} eject-menus <template> [game-id]`)
  for (const t of MENU_TEMPLATES) log(`  ${t.padEnd(10)} ${MENU_TEMPLATE_LOOKS[t]}`)
  process.exit(1)
}
if (!MENU_TEMPLATES.includes(template)) usage()

const games = listGames()
const game = id ? findGame(id) : games.length === 1 ? games[0] : null
if (!game) {
  log(id ? `${id}: no game with that id here.` : `Which game? ${CMD} eject-menus ${template} <game-id> (${games.map((g) => g.id).join(', ') || 'none here'})`)
  process.exit(1)
}

const uses = menusInCode(game.dir)
const dir = uses ? dirname(uses.file) : game.dir
const target = join(dir, 'menus.js')
const shown = (path) => relative(ROOT, path)
if (existsSync(target)) {
  log(`${shown(target)} is already there: it may be the game's own menus. Move it aside (or delete it) and run this again.`)
  process.exit(1)
}
writeFileSync(target, ejectedMenus(template))
log(`Wrote ${shown(target)}: the ${template} template, now this game's own. Change anything in it; ${CMD} update-runtime leaves it alone.`)

// Point createUI at it: template: '<name>' becomes template: menus, with the import beside ui.js's.
if (uses && uses.template !== 'custom') {
  const file = uses.file
  let source = readFileSync(file, 'utf8')
  const call = /createUI\(\s*\{[\s\S]*?\}\s*\)/.exec(source)[0]
  const pointed = /\btemplate\s*:\s*['"`][a-z-]+['"`]/.test(call) ? call.replace(/\btemplate\s*:\s*['"`][a-z-]+['"`]/, 'template: menus') : call.replace(/createUI\(\s*\{/, (open) => `${open} template: menus,`)
  source = source.replace(call, pointed)
  const uiImport = /^import[^\n]*from\s+['"](\.\/[^'"]*?)ui\.js['"][^\n]*\n/m.exec(source)
  const line = `import { menus } from './menus.js'\n`
  source = uiImport ? source.replace(uiImport[0], uiImport[0] + line) : line + source
  writeFileSync(file, source)
  log(`${shown(file)} now draws its screens with it: createUI({ template: menus }).`)
} else {
  log(`Use it in the game: import { menus } from './menus.js', then createUI({ ..., template: menus }).`)
}
log(`What a game's own menus must keep (every input, the pause items, text sizes): ${DOCS_URL}#menus-of-your-own`)
