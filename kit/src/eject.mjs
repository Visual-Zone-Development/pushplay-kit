// The text of a game's own menus.js, started from one of the kit's menu templates: that
// template's drawing code with the helpers it uses, as the game's file (no runtime header, so
// update-runtime leaves it alone). eject-menus writes it; the runtime test checks it draws the same.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { brand, KIT_VERSION } from './config.mjs'
import { MENU_TEMPLATES } from './menu-templates.mjs'

const SHARED = join(import.meta.dirname, 'templates/shared')
/** The line between sections of ui-templates.js: the helpers, the menu looks, then a template each. */
const SECTION = /^\/\/ -{20,}$/m

const read = (file) => readFileSync(join(SHARED, file), 'utf8').replaceAll('{{SLUG}}', brand.slug).replaceAll('{{BRAND}}', brand.name)

/** The kit's code for `template`: its own section and everything it is drawn with, ending in `export const menus`. */
function code(template) {
  if (template === 'console') {
    // The console lives in ui.js, with the helpers ui.js exports.
    const ui = read('ui.js')
    const start = ui.indexOf('/** What every screen of a template starts from')
    const body = ui.slice(start, ui.indexOf('\n}\n', ui.indexOf('const CONSOLE = {')) + 3)
    return `import { glow, hexAlpha, wrapText } from './ui.js'\n\n${body}\nexport const menus = CONSOLE\n`
  }
  const sections = read('ui-templates.js').split(SECTION)
  // The first section is the file's header comment, then the helpers: keep the helpers.
  const helpers = sections[0].slice(sections[0].search(/^const /m))
  const looks = `// ${sections[1].trimStart()}`
  const own = sections.find((s) => new RegExp(`^const ${template.toUpperCase()} = \\{`, 'm').test(s))
  const body = `// ${own.trimStart()}`.replace(/\n\/\*\* The templates by name[\s\S]*$/, '\n')
  return `${helpers}\n${looks}\n${body.trimEnd()}\n\nexport const menus = ${template.toUpperCase()}\n`
}

/** The whole of the game's menus.js for `template`. */
export function ejectedMenus(template) {
  if (!MENU_TEMPLATES.includes(template)) throw new Error(`no menu template "${template}": ${MENU_TEMPLATES.join(', ')}`)
  return `// This game's own menus: the title, pause and results screens. Started from the kit's
// ${template} template (${brand.slug} eject-menus, kit v${KIT_VERSION}); it is the game's file now, so change
// anything. update-runtime never touches it. game.js uses it with createUI({ template: menus }).
//
// What to keep, however it looks (the build check looks for some of it):
// - Every menu is a menu.js menu, placed with menu.place() and drawn with menu.draw(ctx, { ui }),
//   so it works with a controller, a keyboard, a mouse and touch, and the check can find its items.
// - The pause menu keeps Resume, Restart (if the game has one), Settings and Quit to title, in that
//   order; inside the launcher menu.js adds Quit to library at the end.
// - Text no smaller than ui.px(15) (32 on a phone), and everything inside ui.safe().
// - Focus never moves or resizes an item, and an accent edge is a straight line on a square shape.
// The full list is "Menus of your own" in the kit's docs/pushplay-build.md.

${code(template)}`
}
