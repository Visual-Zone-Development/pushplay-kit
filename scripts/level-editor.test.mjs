// The level-editor skill: its examples pass the input check and build, a bad input is explained,
// the jump-reach rule the tiles shape relies on gives the right answer on small grids, a half-turn
// level copies a piece to the right place, and the walkthrough is built without mirroring the level.
// Using the built pages in a browser is the skill's own scripts/selftest.mjs, which needs Playwright.
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { checkInput, buildPage } from '../plugins/game-craft/skills/level-editor/editor/build.mjs'
import { checkWalk, walkData, walkPage, WALK_DEFAULTS } from '../plugins/game-craft/skills/level-editor/walk/build.mjs'

const SKILL = join(dirname(fileURLToPath(import.meta.url)), '..', 'plugins', 'game-craft', 'skills', 'level-editor')
const examples = readdirSync(join(SKILL, 'examples')).filter((f) => f.endsWith('.json'))
const load = (f) => JSON.parse(readFileSync(join(SKILL, 'examples', f), 'utf8'))
const jumpReach = new Function(readFileSync(join(SKILL, 'editor', 'reach.js'), 'utf8') + '\nreturn jumpReach')()
const levelSymmetry = new Function(readFileSync(join(SKILL, 'editor', 'mirror.js'), 'utf8') + '\nreturn levelSymmetry')()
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

test('a mirrored level copies a piece across one axis and swaps team kinds either way', () => {
  const sym = levelSymmetry('x', { x0: -16, y0: -10, x1: 16, y1: 10 }, { 'wall-red': 'wall-blue' })
  assert.deepEqual(sym.twin({ kind: 'wall-red', x0: -12.5, x1: -12, y0: 2, y1: 6 }), { kind: 'wall-blue', x0: 12, x1: 12.5, y0: 2, y1: 6 })
  assert.deepEqual(sym.twin({ kind: 'wall-blue', x: 3, y: 4 }), { kind: 'wall-red', x: -3, y: 4 })
  assert.equal(sym.twin({ kind: 'ramp', x0: 2, x1: 8, y0: 4, y1: 7, rise: '+x' }).rise, '-x')
  assert.equal(sym.twin({ kind: 'ramp', x0: 2, x1: 8, y0: 4, y1: 7, rise: '+y' }).rise, '+y')
  assert.deepEqual(sym.cell(1, 2, 10, 6), [8, 2])
})

test('a half-turn level copies a piece to the far side of the centre, with its ramp turned round', () => {
  // bounds that are not centred on 0, so the centre matters
  const sym = levelSymmetry('turn', { x0: 0, y0: 0, x1: 40, y1: 20 }, { 'spawn-red': 'spawn-blue' })
  assert.deepEqual(sym.twin({ kind: 'cover', x0: 4, x1: 6, y0: 1, y1: 2 }), { kind: 'cover', x0: 34, x1: 36, y0: 18, y1: 19 })
  assert.deepEqual(sym.twin({ kind: 'spawn-red', x: 2, y: 3 }), { kind: 'spawn-blue', x: 38, y: 17 })
  assert.equal(sym.twin({ kind: 'ramp', x0: 4, x1: 10, y0: 1, y1: 4, rise: '+x' }).rise, '-x')
  assert.equal(sym.twin({ kind: 'ramp', x0: 4, x1: 10, y0: 1, y1: 4, rise: '-y' }).rise, '+y')
  assert.deepEqual(sym.cell(1, 2, 10, 6), [8, 3])
  // turned twice, a piece is back where it was; a piece on the centre is its own copy
  const it = { kind: 'ramp', x0: 4, x1: 10, y0: 1, y1: 4, rise: '+y' }
  assert.deepEqual(sym.twin(sym.twin(it)), it)
  const deck = { kind: 'deck', x0: 18, x1: 22, y0: 8, y1: 12 }
  assert.deepEqual(sym.twin(deck), deck)
})

test('config.mirror takes "x", "y" or "turn", and anything else is explained', () => {
  const input = load('arena.json')
  for (const mirror of ['x', 'y', 'turn']) assert.ok(!checkInput({ ...input, config: { ...input.config, mirror } }).some((p) => p.includes('config.mirror')), mirror)
  assert.match(checkInput({ ...input, config: { ...input.config, mirror: 'spin' } }).join('\n'), /config\.mirror is "x" or "y".*"turn"/)
})

test('the walkthrough is built from a blocks input, with the kinds\' colours and a walker from config.walk', () => {
  const input = load('arena.json')
  assert.deepEqual(checkWalk(input), [])
  const d = walkData(input)
  assert.deepEqual(d.body, WALK_DEFAULTS)
  assert.equal(d.boxes.length + d.ramps.length, input.level.items.filter((it) => 'x0' in it).length)
  assert.equal(d.ramps[0].c, input.config.kinds.find((k) => k.id === 'ramp').colour)
  assert.deepEqual(d.spawns.map((s) => [s.label, s.at.length]), [['Red spawn', 2], ['Blue spawn', 2]])
  const own = walkData({ ...input, config: { ...input.config, walk: { walkSpeed: 6.5, eye: 1.7, spawns: [{ kind: 'spawn-blue', label: 'Blue', facing: '-x' }] } } })
  assert.equal(own.body.walkSpeed, 6.5)
  assert.equal(own.body.eye, 1.7)
  assert.equal(own.body.height, WALK_DEFAULTS.height)
  assert.deepEqual(own.spawns.map((s) => s.label), ['Blue'])
  const html = walkPage(input)
  assert.ok(html.startsWith('<!DOCTYPE html>') && !/__(TITLE|DATA|THREE)__/.test(html))
  assert.match(checkWalk(load('platformer.json')).join('\n'), /needs config\.shape "blocks"/)
  assert.match(checkWalk({ ...input, config: { ...input.config, walk: { gravity: 'low', spawns: [{ kind: 'ramp' }] } } }).join('\n'), /config\.walk\.gravity must be a number[\s\S]*"ramp", which is not a marker kind/)
})

test('the walkthrough never mirrors the level: left in the editor is left in 3D', () => {
  // In the page's space y is up and yaw 0 looks along -z, so someone looking along +x has -z on
  // their left. Seen from above with +y up the page (flipV), +y is on the left of +x: it must be -z.
  const input = load('arena.json')
  assert.equal(input.config.views[0].flipV, true)
  const up = walkData(input)
  const ramp = input.level.items.find((it) => it.rise), wall = input.level.items.find((it) => it.kind === 'wall-red')
  assert.deepEqual([up.boxes.find((b) => b.x0 === wall.x0).z0, up.boxes.find((b) => b.x0 === wall.x0).z1], [-wall.y1, -wall.y0])
  assert.deepEqual([up.ramps[0].z0, up.ramps[0].z1, up.ramps[0].rise], [-ramp.y1, -ramp.y0, ramp.rise])
  // With +y down the page, +y is on the right of +x: it must be +z.
  const down = walkData({ ...input, config: { ...input.config, views: [{ id: 'plan' }] } })
  assert.deepEqual([down.ramps[0].z0, down.ramps[0].z1], [ramp.y0, ramp.y1])
  // A ramp that rises along y keeps rising toward the same end of the level.
  const turned = (flipV) => walkData({ config: { ...input.config, views: [{ id: 'v', flipV }] }, level: { items: [{ kind: 'ramp', x0: 0, x1: 2, y0: 1, y1: 5, h0: 0, h1: 2, rise: '+y' }] } }).ramps[0]
  assert.equal(turned(true).rise, '-z')
  assert.equal(turned(false).rise, '+z')
  // A spawn told to face +y looks along -z when +y is up the page (yaw 0), and +x is a quarter turn right of that.
  const facing = (f) => walkData({ ...input, config: { ...input.config, walk: { spawns: [{ kind: 'spawn-red', facing: f }] } } }).spawns[0].yaw
  assert.ok(Math.abs(Math.sin(facing('+y'))) < 1e-9 && Math.cos(facing('+y')) > 0)
  assert.ok(Math.abs(facing('+x') + Math.PI / 2) < 1e-9)
  assert.equal(facing('centre'), null)
})
