// The level-editor skill: its examples pass the input check and build, a bad input is explained,
// and the jump-reach rule the tiles shape relies on gives the right answer on small grids.
// Using the built pages in a browser is the skill's own scripts/selftest.mjs, which needs Playwright.
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { checkInput, buildPage } from '../plugins/game-craft/skills/level-editor/editor/build.mjs'

const SKILL = join(dirname(fileURLToPath(import.meta.url)), '..', 'plugins', 'game-craft', 'skills', 'level-editor')
const examples = readdirSync(join(SKILL, 'examples')).filter((f) => f.endsWith('.json'))
const load = (f) => JSON.parse(readFileSync(join(SKILL, 'examples', f), 'utf8'))
const jumpReach = new Function(readFileSync(join(SKILL, 'editor', 'reach.js'), 'utf8') + '\nreturn jumpReach')()
const solid = (ch) => ch === '#'
const deadly = (ch) => ch === '^'

test('every example passes the input check and builds into one page with its data inlined', () => {
  assert.ok(examples.length >= 4)
  for (const f of examples) {
    const input = load(f)
    assert.deepEqual(checkInput(input), [], f)
    const html = buildPage(input)
    assert.ok(html.startsWith('<!DOCTYPE html>'), f)
    assert.ok(!/__(TITLE|DATA|SCRIPT)__/.test(html), `${f}: a placeholder was left in the page`)
    assert.ok(html.includes(JSON.stringify(input.config.title)), f)
  }
})

test('the examples cover the tiles, blocks and paths shapes', () => {
  for (const shape of ['tiles', 'blocks', 'paths']) assert.ok(examples.some((f) => load(f).config.shape === shape), shape)
})

test('a bad input is explained in sentences instead of building a blank page', () => {
  const input = load('platformer.json')
  input.level.rows[0] = 'X' + input.level.rows[0].slice(1)
  input.level.items.push({ kind: 'dragon', x: 1, y: 1 })
  const problems = checkInput(input).join('\n')
  assert.match(problems, /"X", which no tile kind has as its char/)
  assert.match(problems, /kind "dragon", which config\.kinds doesn't list/)
  assert.match(checkInput({ ...input, config: { ...input.config, shape: 'hexes' } }).join('\n'), /config\.shape must be one of/)
  assert.deepEqual(checkInput({}), ['The input needs a "config" and a "level".'])
})

test('a jump clears a gap as wide as "across" but not one cell wider', () => {
  const level = (gap) => ['.'.repeat(4 + gap + 4), '.'.repeat(4 + gap + 4), '#'.repeat(4) + '.'.repeat(gap) + '#'.repeat(4)]
  const far = (gap) => `${4 + gap},1`
  assert.ok(jumpReach(level(4), { solid, deadly }, { up: 2, across: 4 }, [0, 1]).reach.has(far(4)))
  assert.ok(!jumpReach(level(5), { solid, deadly }, { up: 2, across: 4 }, [0, 1]).reach.has(far(5)))
})

test('a ledge is reachable up to "up" cells higher and no higher', () => {
  // a floor, and a one-cell ledge 3 or 4 rows above it, beside the floor's end
  const level = (rise) => {
    const rows = Array.from({ length: 6 }, () => '.'.repeat(8))
    rows[5] = '####....'
    rows[5 - rise] = '....#...'
    return rows
  }
  assert.ok(jumpReach(level(3), { solid, deadly }, { up: 3, across: 2 }, [0, 4]).reach.has('4,1'))
  assert.ok(!jumpReach(level(4), { solid, deadly }, { up: 3, across: 2 }, [0, 4]).reach.has('4,0'))
})

test('spikes are never a place to stand, and a pit stops the walk', () => {
  const rows = ['........', '##^^##..', '######..']
  const { reach, stand } = jumpReach(rows, { solid, deadly }, { up: 1, across: 3 }, [0, 0])
  assert.ok(!stand.has('2,0') && !stand.has('3,0'), 'standing on spikes')
  assert.ok(reach.has('5,0'), 'jumping over the spikes')
  assert.ok(![...reach].some((k) => k.startsWith('6,') || k.startsWith('7,')), 'standing in the pit')
})

test('every coin and the exit in the platformer example can be reached', () => {
  const { config, level } = load('platformer.json')
  const kinds = new Map(config.kinds.filter((k) => k.tile).map((k) => [k.char, k]))
  const start = level.items.find((it) => it.kind === 'start')
  const { reach } = jumpReach(level.rows, { solid: (ch) => !!kinds.get(ch) && kinds.get(ch).solid !== false, deadly: (ch) => !!kinds.get(ch)?.deadly }, config.rules.jump, [Math.floor(start.x), Math.floor(start.y)])
  for (const it of level.items.filter((it) => config.rules.jump.reach.includes(it.kind))) {
    const c = Math.floor(it.x), r = Math.floor(it.y)
    assert.ok([...reach].some((k) => { const [c2, r2] = k.split(',').map(Number); return Math.abs(c2 - c) <= 1 && r2 - r >= 0 && r2 - r <= config.rules.jump.up }), `${it.kind} at ${c},${r}`)
  }
})
