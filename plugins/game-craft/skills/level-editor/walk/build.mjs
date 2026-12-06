#!/usr/bin/env node
// Builds a first-person walkthrough page from the same editor input the editor is built from
// ({ config, level }, shape "blocks"; see ../references/config.md), so the owner can walk a layout
// before it goes into the game: flat-coloured blocks in the kinds' colours, the body and movement
// numbers in config.walk, a corner map, and a timer and distance from the spawn.
//   node <skill-dir>/walk/build.mjs editor-input.json out/walkthrough.html [three.min.js]
// The page loads three.js r128 from cdnjs; pass a local three.min.js as the third argument to put
// it in the page instead, for a place that can't reach the CDN.
// It is a look at the layout only: no enemies, lighting or art, and simpler collision than the game's.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { checkInput } from '../editor/build.mjs'

const HERE = dirname(fileURLToPath(import.meta.url))

/** What a walker is when config.walk doesn't say: a person, in metres and seconds. */
export const WALK_DEFAULTS = {
  radius: 0.4, height: 1.8, eye: 1.6, crouchHeight: 1.1, crouchEye: 0.9, stepHeight: 0.4,
  walkSpeed: 5, sprintSpeed: 7.5, crouchSpeed: 2.5, gravity: 20, jumpVel: 7,
  ledgeReach: 0, pullTime: 0.5, fov: 75,
}
const FACINGS = { '+x': 0, '+y': 90, '-x': 180, '-y': 270 }

/** Problems with an input as a walkthrough's, as sentences; empty when it is fine. */
export function checkWalk(input) {
  const out = checkInput(input)
  if (out.length) return out
  const c = input.config, w = c.walk ?? {}
  if (c.shape !== 'blocks') out.push(`A walkthrough needs config.shape "blocks" (got ${JSON.stringify(c.shape)}): it walks boxes and ramps with heights.`)
  for (const k of Object.keys(WALK_DEFAULTS)) {
    if (k in w && !(Number.isFinite(w[k]) && w[k] >= 0)) out.push(`config.walk.${k} must be a number, 0 or more (got ${JSON.stringify(w[k])}).`)
  }
  const kinds = new Map(c.kinds.map((k) => [k.id, k]))
  for (const s of w.spawns ?? []) {
    if (!kinds.get(s.kind)?.marker) out.push(`config.walk.spawns names "${s.kind}", which is not a marker kind in config.kinds.`)
    if (s.facing != null && s.facing !== 'centre' && !(s.facing in FACINGS) && !Number.isFinite(s.facing)) out.push(`config.walk.spawns: facing is "centre", "+x", "-x", "+y", "-y" or degrees from +x toward +y (got ${JSON.stringify(s.facing)}).`)
  }
  for (const id of w.skip ?? []) if (!kinds.has(id)) out.push(`config.walk.skip names "${id}", which config.kinds doesn't list.`)
  return out
}

/**
 * What the page walks: the level in the page's 3D space (x across, y up, z the editor's other axis),
 * the walker's numbers and the spawns. The editor's plane is seen from above, so a view that puts
 * +y up the page (flipV) has +y at -z here and one that puts +y down the page has it at +z: either
 * way what is on the left in the editor is on the left in 3D, and the level is never mirrored.
 */
export function walkData(input) {
  const c = input.config, w = c.walk ?? {}, b = c.bounds
  const kinds = new Map(c.kinds.map((k) => [k.id, k]))
  const sgn = (w.flipV ?? c.views?.[0]?.flipV ?? false) ? -1 : 1
  const zz = (y0, y1) => (sgn > 0 ? [y0, y1] : [-y1, -y0])
  const skip = new Set(w.skip ?? [])
  const boxes = [], ramps = [], marks = [], left = []
  for (const it of input.level.items ?? []) {
    const k = kinds.get(it.kind)
    if (skip.has(it.kind)) continue
    if (k.marker || !('x0' in it)) { marks.push({ kind: it.kind, c: k.colour, x: it.x, z: sgn * it.y, y: it.h ?? null }); continue }
    const y0 = it.h0 ?? k.h?.[0], y1 = it.h1 ?? k.h?.[1]
    if (!(y1 > y0)) { left.push(it); continue }
    const [z0, z1] = zz(it.y0, it.y1), o = { c: k.colour, x0: it.x0, x1: it.x1, z0, z1, y0, y1 }
    const rise = it.rise ?? (typeof k.rise === 'string' ? k.rise : null)
    if (rise) ramps.push({ ...o, rise: rise[1] === 'x' ? rise : (rise[0] === '+') === (sgn > 0) ? '+z' : '-z' })
    else boxes.push(o)
  }
  const solid = [...boxes, ...ramps]
  const floor = w.floor === false ? null : Number.isFinite(w.floor) ? w.floor : solid.length ? Math.min(...solid.map((o) => o.y0)) : 0
  const [bz0, bz1] = zz(b.y0, b.y1)
  const named = w.spawns ?? c.kinds.filter((k) => k.marker && /spawn|start/i.test(`${k.id} ${k.label ?? ''}`)).map((k) => ({ kind: k.id }))
  const spawns = named.map((s) => {
    const f = s.facing ?? 'centre', deg = f === 'centre' ? null : (FACINGS[f] ?? f), rad = deg === null ? 0 : (deg * Math.PI) / 180
    return {
      kind: s.kind, label: s.label ?? kinds.get(s.kind).label ?? s.kind, c: kinds.get(s.kind).colour,
      // yaw 0 looks along -z and turns left as it grows
      yaw: deg === null ? null : Math.atan2(-Math.cos(rad), -sgn * Math.sin(rad)),
      at: marks.filter((m) => m.kind === s.kind).map(({ x, z, y }) => ({ x, z, y })),
    }
  }).filter((s) => s.at.length)
  const spawnKinds = new Set(spawns.map((s) => s.kind))
  return {
    title: c.title, unit: c.unit ?? '', grid: c.grid ?? 1, flip: sgn,
    bounds: { x0: b.x0, x1: b.x1, z0: bz0, z1: bz1 }, floor,
    body: Object.fromEntries(Object.entries(WALK_DEFAULTS).map(([k, v]) => [k, w[k] ?? v])),
    boxes, ramps, spawns, leftOut: left.length,
    marks: marks.map((m) => ({ c: m.c, x: m.x, z: m.z, y: m.y, spawn: spawnKinds.has(m.kind) })),
  }
}

/** The page's HTML for an editor input; `three` is the text of a three.min.js to put in the page instead of loading it from the CDN. */
export function walkPage(input, three = null) {
  const esc = (s) => String(s).replace(/[&<>"']/g, (ch) => `&#${ch.charCodeAt(0)};`)
  const lib = three ? `<script>${three.replace(/<\/script/gi, '<\\/script')}</script>` : '<script src="https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js"></script>'
  return readFileSync(resolve(HERE, 'page.html'), 'utf8')
    .replace('__TITLE__', () => esc(`${input.config.title}: walkthrough`))
    .replace('__DATA__', () => JSON.stringify(walkData(input)).replace(/</g, '\\u003c'))
    .replace('__THREE__', () => lib)
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [from, to, three] = process.argv.slice(2)
  if (!from || !to) { console.error('usage: node build.mjs editor-input.json out.html [three.min.js]'); process.exit(2) }
  const input = JSON.parse(readFileSync(from, 'utf8'))
  const problems = checkWalk(input)
  if (problems.length) { console.error(problems.map((p) => '- ' + p).join('\n')); process.exit(1) }
  mkdirSync(dirname(resolve(to)), { recursive: true })
  const html = walkPage(input, three ? readFileSync(three, 'utf8') : null)
  writeFileSync(to, html)
  const d = walkData(input)
  console.log(`wrote ${to} (${Math.round(html.length / 1024)} KB): ${d.boxes.length} boxes, ${d.ramps.length} ramps, ${d.spawns.length} spawn kind${d.spawns.length === 1 ? '' : 's'}`)
  if (d.leftOut) console.log(`${d.leftOut} piece${d.leftOut > 1 ? 's have' : ' has'} no height (h0 and h1, or the kind's h) and ${d.leftOut > 1 ? 'were' : 'was'} left out.`)
  if (!d.spawns.length) console.log('No spawn markers were found, so the walk starts in the middle. Name the spawn kinds in config.walk.spawns.')
}
