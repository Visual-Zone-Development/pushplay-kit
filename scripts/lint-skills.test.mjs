// The rules in docs/writing-skills.md, checked on small fixture repos and on this repo itself.
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { lint, listSkills, longParagraphs, lowerBaseline } from './lint-skills.mjs'

const REPO = join(dirname(fileURLToPath(import.meta.url)), '..')

function fixture(files) {
  const root = mkdtempSync(join(tmpdir(), 'lint-skills-'))
  for (const [rel, text] of Object.entries(files)) {
    mkdirSync(dirname(join(root, rel)), { recursive: true })
    writeFileSync(join(root, rel), text)
  }
  return root
}
const skill = (name, body = 'Body.', extra = '') => `---\nname: ${name}\ndescription: Does a thing. Use for "a thing".\n${extra}---\n\n# ${name}\n\n${body}\n`

test('every skill in this repo follows the rules', () => {
  assert.deepEqual(lint(REPO), [])
})

test('no skill name is used by both plugins, so they can be installed side by side in one flat folder', () => {
  const names = listSkills(REPO).map((s) => s.name)
  assert.equal(new Set(names).size, names.length)
  const root = fixture({ 'plugins/game-craft/skills/camera/SKILL.md': skill('camera'), 'plugins/pushplay/skills/camera/SKILL.md': skill('camera') })
  assert.match(lint(root).join('\n'), /pushplay\/camera: skill name also used in game-craft/)
})

test('a clean skill with a reference file and a sibling link passes', () => {
  const root = fixture({
    'plugins/game-craft/skills/camera/SKILL.md': skill('camera', 'See [notes](references/notes.md) and [feel](../game-feel/SKILL.md).'),
    'plugins/game-craft/skills/camera/references/notes.md': 'Notes.',
    'plugins/game-craft/skills/game-feel/SKILL.md': skill('game-feel')
  })
  assert.deepEqual(lint(root), [])
})

test('frontmatter must be name and description only, with the folder name, and parse as strict YAML', () => {
  const root = fixture({
    'plugins/game-craft/skills/a/SKILL.md': skill('a', 'Body.', 'allowed-tools: Bash\n'),
    'plugins/game-craft/skills/b/SKILL.md': skill('other'),
    'plugins/game-craft/skills/c/SKILL.md': 'No frontmatter.',
    'plugins/game-craft/skills/d/SKILL.md': '---\nname: d\ndescription: For a phone: thumb zones.\n---\n',
    'plugins/game-craft/skills/e/notes.md': 'A folder without a skill file.'
  })
  const problems = lint(root).join('\n')
  assert.match(problems, /game-craft\/a: frontmatter key "allowed-tools" is not portable/)
  assert.match(problems, /game-craft\/b: frontmatter name is "other"/)
  assert.match(problems, /game-craft\/c: SKILL\.md has no frontmatter/)
  assert.match(problems, /game-craft\/d: description has ": "/)
  assert.match(problems, /game-craft\/e: no SKILL\.md/)
})

test('paths that only exist in one layout, broken links and links into the other plugin are reported', () => {
  const root = fixture({
    'plugins/pushplay/skills/new-game/SKILL.md': skill(
      'new-game',
      'Run `node .claude/skills/new-game/scripts/x.mjs`, read docs/game-design/kickoff.md, [gone](references/gone.md), [craft](../../../game-craft/skills/camera/SKILL.md). Use AskUserQuestion.'
    ),
    'plugins/game-craft/skills/camera/SKILL.md': skill('camera')
  })
  const problems = lint(root).join('\n')
  assert.match(problems, /new-game\/SKILL\.md:\d+: path into \.claude\/skills/)
  assert.match(problems, /new-game\/SKILL\.md:\d+: docs\/game-design path/)
  assert.match(problems, /new-game\/SKILL\.md:\d+: names one agent's question tool/)
  assert.match(problems, /broken link: references\/gone\.md/)
  assert.match(problems, /link leaves the plugin's skills folder: \.\.\/\.\.\/\.\.\/game-craft/)
})

test('a general skill may not mention PushPlay, its commands or its runtime files; a PushPlay skill may', () => {
  const body = 'Run `npm run check`, read `pushplay.json`, call `input.label("a")` from input.js on the Steam Deck at 1280×800.'
  const root = fixture({
    'plugins/game-craft/skills/game-ui/SKILL.md': skill('game-ui', body),
    'plugins/game-craft/skills/game-ui/toolkit/hud.js': '// uses createMenu from menu.js\n',
    'plugins/pushplay/skills/cover-art/SKILL.md': skill('cover-art', body.replace('npm run check', 'pushplay check'))
  })
  const problems = lint(root)
  assert.ok(problems.length >= 6)
  assert.ok(problems.every((p) => p.startsWith('game-craft/game-ui/')), problems.join('\n'))
  assert.ok(problems.some((p) => p.includes('toolkit/hud.js')))
})

test('a PushPlay skill may not send an agent to npm scripts or a kit folder that game repos no longer have', () => {
  const body = 'Run `npm run check`, then read `.github/pushplay/config.mjs`.'
  const root = fixture({
    'plugins/pushplay/skills/improve-game/SKILL.md': skill('improve-game', body)
  })
  const problems = lint(root)
  assert.equal(problems.length, 2, problems.join('\n'))
  assert.ok(problems.every((p) => p.startsWith('pushplay/improve-game/')))
})

test('a craft skill keeps browser-only parts under a heading that names the web, so any engine can use the rest', () => {
  const neutral = 'A jump pressed up to 100 ms before landing still fires.'
  const web = 'Drive it with Playwright and keep the best score in localStorage.'
  const root = fixture({
    // Browser terms in the general method: reported.
    'plugins/game-craft/skills/playtest/SKILL.md': skill('playtest', `${neutral}\n\n${web}`),
    // The same terms under a web heading, and under its sub-headings: fine.
    'plugins/game-craft/skills/game-audio/SKILL.md': skill('game-audio', `${neutral}\n\n## In a web game\n\n${web}\n\n### The harness\n\nUse requestAnimationFrame.\n\n## Finish\n\nRun the project's checks.`),
    // A stack skill is about one technology and may use them anywhere.
    'plugins/game-craft/skills/threejs-models/SKILL.md': skill('threejs-models', `Bundle with Vite. ${web}`),
    // After the web section ends, the rule applies again.
    'plugins/game-craft/skills/camera/SKILL.md': skill('camera', `## In a browser\n\n${web}\n\n## Tuning\n\nOpen DevTools.`)
  })
  const problems = lint(root)
  assert.deepEqual(problems.map((p) => p.replace(/:\d+: /, ': ')).sort(), [
    'game-craft/camera/SKILL.md: DevTools outside a web section (put browser-only parts under a heading that names the web)',
    'game-craft/playtest/SKILL.md: Playwright outside a web section (put browser-only parts under a heading that names the web)',
    'game-craft/playtest/SKILL.md: localStorage outside a web section (put browser-only parts under a heading that names the web)'
  ])
})

const sheet = (sections) => '# A style\n\n' + sections.map((name) => `## ${name}\n\nText.\n`).join('\n')
const catalogue = (links, sheets) => ({
  'plugins/game-craft/skills/art-styles/SKILL.md': skill('art-styles', links.map((f) => `[${f}](references/${f})`).join(' ')),
  // the fenced block is an example a sheet shows, not a section every sheet must have
  'plugins/game-craft/skills/art-styles/references/_sheet-template.md': sheet(['Reads as', 'Palette', 'Pitfalls']) + '\n```md\n## Scene look\n```\n',
  'plugins/game-craft/skills/art-styles/references/external.md': 'Other skills. Not a sheet.',
  ...Object.fromEntries(Object.entries(sheets).map(([file, sections]) => [`plugins/game-craft/skills/art-styles/references/${file}`, sheet(sections)]))
})

test('a style sheet that follows the template and is in the picker passes', () => {
  const root = fixture(catalogue(['toon.md', 'voxel.md'], { 'toon.md': ['Reads as', 'Palette', 'Pitfalls'], 'voxel.md': ['Reads as', 'Palette', 'Pitfalls', 'Extra'] }))
  assert.deepEqual(lint(root), [])
})

test('fails when a style sheet is missing from the art-styles picker', () => {
  const root = fixture(catalogue(['toon.md'], { 'toon.md': ['Reads as', 'Palette', 'Pitfalls'], 'voxel.md': ['Reads as', 'Palette', 'Pitfalls'] }))
  assert.deepEqual(lint(root), ['game-craft/art-styles/references/voxel.md: sheet is not linked from SKILL.md (add it to the table)'])
})

test('fails when a style sheet lacks a section from the sheet template', () => {
  const root = fixture(catalogue(['toon.md'], { 'toon.md': ['Reads as', 'Pitfalls'] }))
  assert.deepEqual(lint(root), ['game-craft/art-styles/references/toon.md: sheet has no "## Palette" section (the sheet template lists the sections)'])
})

const recipe = 'A step that goes on and on. '.repeat(25).trim()

test('a paragraph or bullet over 600 characters fails, counted across wrapped lines but not in code or tables', () => {
  const wrapped = recipe.match(/.{1,100}(\s|$)/g).join('\n')
  assert.equal(longParagraphs(`- ${wrapped}\n- short`).length, 1)
  assert.equal(longParagraphs('- short\n- also short').length, 0)
  assert.equal(longParagraphs('```\n' + recipe + '\n```').length, 0)
  assert.equal(longParagraphs(`| a | ${recipe} |`).length, 0)
  const root = fixture({ 'plugins/game-craft/skills/camera/SKILL.md': skill('camera', `- ${recipe}`) })
  assert.match(lint(root).join('\n'), /game-craft\/camera\/SKILL\.md: 1 paragraph\(s\) over 600 characters where 0 were allowed \(lines 8\)/)
})

test('a file in the baseline may keep its long paragraphs but not add one, and the baseline only goes down', () => {
  const root = fixture({
    'plugins/game-craft/skills/camera/SKILL.md': skill('camera', `- ${recipe}\n- ${recipe}`),
    'scripts/long-paragraphs.json': JSON.stringify({ 'game-craft/camera/SKILL.md': 2, 'game-craft/camera/gone.md': 1 })
  })
  assert.match(lint(root).join('\n'), /camera\/gone\.md: has 0 long paragraph\(s\), fewer than the 1/)
  assert.deepEqual(lowerBaseline(root), { 'game-craft/camera/SKILL.md': 2 })
  assert.deepEqual(lint(root), [])
  writeFileSync(join(root, 'plugins/game-craft/skills/camera/SKILL.md'), skill('camera', `- ${recipe}\n- ${recipe}\n- ${recipe}`))
  assert.match(lint(root).join('\n'), /3 paragraph\(s\) over 600 characters where 2 were allowed/)
  lowerBaseline(root)
  assert.deepEqual(JSON.parse(readFileSync(join(root, 'scripts/long-paragraphs.json'), 'utf8')), { 'game-craft/camera/SKILL.md': 2 })
})
