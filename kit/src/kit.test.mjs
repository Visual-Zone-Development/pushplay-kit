// End-to-end tests of the build kit against throwaway game repos (DRY_RUN: no GitHub calls).
// Each run builds games in headless Chromium, so these take a few seconds each.
import { execFileSync, spawnSync } from 'node:child_process'
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, dirname, join } from 'node:path'
import { chromium } from 'playwright'
import { deflateSync } from 'node:zlib'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { MENU_TEMPLATES } from './menu-templates.mjs'
import { ART, ART_SHAPES, BETA_RELEASE_TAG, brand, branchReleaseTag, BUILD_WORKFLOW, IGNORE_FILE, INDEX_ASSET, KIT_VERSION, MANIFEST_FILE, MANIFEST_SCHEMA_URL, RELEASE_TAG, releaseTagFor, RUNTIME_FILES, RUNTIME_HEADER, RUNTIME_HEADER_RE, WORKFLOW_FILE } from './config.mjs'
import { buildWorkflow, kitFiles, kitTree } from './kit.mjs'
import { channelBranches } from './repo.mjs'
import { tvPassOf } from './tv-pass.mjs'
import { fixtureGame, WORK } from './tv-pass.test-helper.mjs'

/** Where the tests keep the kit's scratch folder, so they can look inside it (by default it is outside the repo). */
const KIT_DIR = '.kit-test'
/** The product's short name, as the launcher's object and the build flag are called after it. */
const SLUG = basename(WORKFLOW_FILE, '.yml')

const SRC = import.meta.dirname
const SAMPLE = join(SRC, '../../samples/gamepad-tester')

function makeRepo(setup) {
  const root = mkdtempSync(join(tmpdir(), 'kit-repo-'))
  setup(root)
  execFileSync('git', ['init', '-q', '-b', 'main'], { cwd: root })
  execFileSync('git', ['-c', 'user.email=t@t', '-c', 'user.name=t', 'commit', '-q', '--allow-empty', '-m', 'init'], { cwd: root })
  return root
}

/**
 * The TV pass plays every web game for another 25 seconds, and is earned, not required, so it
 * changes nothing these tests look at: they leave it out. The tests about it (the last describe
 * here, and tv-pass.test.mjs) turn it back on with WITH_TV.
 */
const WITH_TV = { KIT_SKIP_TV: '' }

function runKit(script, root, args = [], env = {}) {
  const result = spawnSync('node', [join(SRC, script), ...args], { cwd: root, encoding: 'utf8', env: { ...process.env, KIT_REPO_ROOT: root, KIT_WORK_DIR: join(root, KIT_DIR, '.work'), KIT_SKIP_TV: '1', ...env } })
  return { status: result.status, output: result.stdout + result.stderr }
}

function runCi(root, env = {}) {
  const { status, output } = runKit('ci.mjs', root, [], { DRY_RUN: '1', BUILD_ALL: 'true', ...env })
  const indexPath = join(root, KIT_DIR, '.work/release', INDEX_ASSET)
  return { status, output, index: existsSync(indexPath) ? JSON.parse(readFileSync(indexPath, 'utf8')) : null }
}

/**
 * A build zip in the work folder, by the name it had before kit 56 ("orbit-web.zip"): the file is
 * now "orbit-web-<first 12 of its sha256>.zip" (old-builds.mjs).
 */
function distZip(root, name) {
  const dir = join(root, KIT_DIR, '.work/dist')
  const stem = name.replace(/\.zip$/, '-')
  const found = readdirSync(dir).filter((n) => n.startsWith(stem) && /^[0-9a-f]{12}\.zip$/.test(n.slice(stem.length)))
  if (found.length !== 1) throw new Error(`expected one build zip for ${name}, found ${found.join(', ') || 'none'}`)
  return join(dir, found[0])
}

const write = (file, contents) => {
  mkdirSync(dirname(file), { recursive: true })
  writeFileSync(file, typeof contents === 'string' || Buffer.isBuffer(contents) ? contents : JSON.stringify(contents, null, 2))
}

/** A game that draws but has no menus, pause or save: enough to build, with warnings. */
const DRAW = `<canvas id=c width=320 height=200></canvas><script>const x=c.getContext('2d');x.fillStyle='#f80';x.fillRect(20,20,120,80)</script>`
/** A game following the window.__game convention that never pauses. */
const NO_PAUSE = `<canvas id=c width=320 height=200></canvas><script>
  const x=c.getContext('2d');x.fillStyle='#0af';x.fillRect(10,10,200,100)
  window.__game = { state: { screen: 'playing' }, TUNING: {} }
</script>`
/** A screenshot for the game page, as a finished game has (the tests that need one write it as a 1920×1200 PNG). */
const SHOT_FILE = 'art/screenshots/play.png'
const SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 720 500"><rect width="720" height="500" fill="#123"/><circle cx="360" cy="250" r="120" fill="#fb4"/></svg>`
const manifest = (id, extra = {}) => ({
  id,
  name: id,
  description: `A fixture game called ${id} for the kit tests.`,
  entry: { web: 'index.html' },
  tags: ['test'],
  inputs: ['gamepad', 'keyboard', 'mouse', 'touch'],
  ...extra
})

describe('build kit', () => {
  it('builds a single-game repo (manifest at the root, no build step)', () => {
    const root = makeRepo((r) => cpSync(SAMPLE, r, { recursive: true }))
    const { status, output, index } = runCi(root)
    expect(status, output).toBe(0)
    expect(index.layout).toBe('single')
    expect(index.kit).toBe(KIT_VERSION)
    const game = index.games['gamepad-tester']
    expect(game).toMatchObject({ name: 'Gamepad Tester', platform: 'web', error: null })
    expect(Object.keys(game.assets).sort()).toEqual(['banner', 'cover', 'hero', 'landscape', 'screenshot', 'web'])
    expect(game.assets.web.name).toBe(`gamepad-tester-web-${game.assets.web.sha256.slice(0, 12)}.zip`)
    expect(basename(distZip(root, 'gamepad-tester-web.zip'))).toBe(game.assets.web.name)
    // No window.__game and no menu.js: the pause and menu checks only warn.
    expect(output).toMatch(/window\.__game\.state\.screen is missing/)
    expect(output).toMatch(/nothing imports menu\.js/)
  }, 120_000)

  it("builds a single-game repo with its own npm build script", () => {
    const root = makeRepo((r) => {
      write(join(r, 'package.json'), { name: 'my-game', private: true, scripts: { build: 'node build.js' } })
      write(join(r, 'build.js'), `require('fs').mkdirSync('dist',{recursive:true});require('fs').writeFileSync('dist/index.html',${JSON.stringify(DRAW)})`)
      write(join(r, MANIFEST_FILE), manifest('my-game', { name: 'My Game' }))
    })
    const { status, output, index } = runCi(root)
    expect(status, output).toBe(0)
    expect(index.games['my-game'].error).toBeNull()
  }, 120_000)

  it('names a changed build differently, so a link to the last one keeps serving it', () => {
    const root = makeRepo((r) => {
      write(join(r, 'index.html'), DRAW)
      write(join(r, MANIFEST_FILE), manifest('orbit', { name: 'Orbit' }))
    })
    const first = runCi(root)
    expect(first.status, first.output).toBe(0)
    write(join(root, 'index.html'), DRAW.replace('#f80', '#0f8'))
    const second = runCi(root)
    expect(second.status, second.output).toBe(0)
    const [before, after] = [first.index, second.index].map((index) => index.games.orbit.assets.web)
    expect(after.name).not.toBe(before.name)
    expect(after.name).toBe(`orbit-web-${after.sha256.slice(0, 12)}.zip`)
    // Only the newest build is left to upload.
    expect(readdirSync(join(root, KIT_DIR, '.work/dist')).filter((n) => n.endsWith('.zip'))).toEqual([after.name])
  }, 120_000)

  it("builds everything on a brand-new repo's first push, and records where a promoted game came from", () => {
    const root = makeRepo((r) => {
      write(join(r, 'index.html'), DRAW)
      write(join(r, MANIFEST_FILE), manifest('orbit', { name: 'Orbit', movedFrom: 'vzd/workshop' }))
    })
    // The first push of a new repo: no previous commit, and the branch is the default branch.
    execFileSync('git', ['update-ref', 'refs/remotes/origin/main', 'HEAD'], { cwd: root })
    const { status, output } = runKit('ci.mjs', root, [], { DRY_RUN: '1', BUILD_ALL: '', BEFORE_SHA: '0'.repeat(40), DEFAULT_BRANCH: 'main' })
    expect(status, output).toBe(0)
    expect(output).not.toMatch(/No game changes to build/)
    const index = JSON.parse(readFileSync(join(root, KIT_DIR, '.work/release', INDEX_ASSET), 'utf8'))
    expect(index.games.orbit).toMatchObject({ error: null, movedFrom: 'vzd/workshop' })
  }, 120_000)

  it('builds a collection repo and records a broken game without losing the good one', () => {
    const root = makeRepo((r) => {
      write(join(r, 'games/good/index.html'), DRAW)
      write(join(r, 'games/good/tools/mock.py'), 'print(1)')
      write(join(r, 'games/good/notes.txt'), 'private')
      write(join(r, 'games/good', IGNORE_FILE), '# never shipped\nnotes.txt\n')
      write(join(r, 'games/good', MANIFEST_FILE), manifest('good', { name: 'Good Game' }))
      write(join(r, 'games/broken/index.html'), '<script>nope()</script>')
      write(join(r, 'games/broken', MANIFEST_FILE), manifest('broken'))
      write(join(r, 'games/untagged/index.html'), DRAW)
      write(join(r, 'games/untagged', MANIFEST_FILE), manifest('untagged', { tags: undefined }))
    })
    const { status, output, index } = runCi(root)
    expect(status).toBe(1)
    expect(index.layout).toBe('collection')
    expect(index.games.good.error).toBeNull()
    expect(index.games.broken.error.message).toMatch(/crashed: nope is not defined/)
    // Tags are asked for, not demanded: the game is built, with a note.
    expect(index.games.untagged.error).toBeNull()
    expect(output).toMatch(/untagged[\s\S]*⚠ .*add "genres"/)
    expect(output).toMatch(/Building: broken, good, untagged/)
    // Default skips and the ignore file keep tooling and notes out of the build.
    const out = join(root, KIT_DIR, '.work/out/good')
    expect(existsSync(join(out, 'index.html'))).toBe(true)
    expect(existsSync(join(out, 'tools'))).toBe(false)
    expect(existsSync(join(out, 'notes.txt'))).toBe(false)
  }, 150_000)

  it('fails a game that exposes window.__game but never pauses, and one that binds F10', () => {
    const root = makeRepo((r) => {
      write(join(r, 'games/stuck/index.html'), NO_PAUSE)
      write(join(r, 'games/stuck', MANIFEST_FILE), manifest('stuck'))
      write(join(r, 'games/f10/index.html'), DRAW)
      write(join(r, 'games/f10/input.js'), `${RUNTIME_HEADER}13 — a kit runtime file\nexport const input = {}`)
      write(join(r, 'games/f10/game.js'), `addEventListener('keydown', (e) => { if (e.key === 'F10') location.reload() })`)
      write(join(r, 'games/f10', MANIFEST_FILE), manifest('f10'))
      // The same binding in a game that doesn't use the kit's runtime files is only pointed out.
      write(join(r, 'games/own-engine/index.html'), DRAW)
      write(join(r, 'games/own-engine/game.js'), `addEventListener('keydown', (e) => { if (e.key === 'F10') location.reload() })`)
      write(join(r, 'games/own-engine', MANIFEST_FILE), manifest('own-engine'))
    })
    const { status, index, output } = runCi(root)
    expect(status).toBe(1)
    expect(index.games['own-engine'].error).toBeNull()
    expect(output).toMatch(/own-engine[\s\S]*⚠ game\.js binds F10/)
    expect(index.games.stuck.error.message).toMatch(/pressing Start during play didn't pause/)
    expect(index.games.stuck.error.message).toMatch(/Enter then Escape didn't pause/)
    expect(index.games.f10.error.message).toMatch(/binds F10/)
  }, 150_000)

  it('holds a game only to the inputs it lists, and fails an empty list or phones and motion it does not take', () => {
    const root = makeRepo((r) => {
      write(join(r, 'games/eyes-only/index.html'), DRAW)
      write(join(r, 'games/eyes-only', MANIFEST_FILE), manifest('eyes-only', { inputs: ['camera'] }))
      write(join(r, 'games/watch-me/index.html'), NO_PAUSE)
      write(join(r, 'games/watch-me', MANIFEST_FILE), manifest('watch-me', { inputs: ['camera', 'touch'] }))
      write(join(r, 'games/touchy/index.html'), NO_PAUSE)
      write(join(r, 'games/touchy', MANIFEST_FILE), manifest('touchy', { inputs: ['touch'] }))
      write(join(r, 'games/nothing/index.html'), DRAW)
      write(join(r, 'games/nothing', MANIFEST_FILE), manifest('nothing', { inputs: [] }))
      write(join(r, 'games/no-phones/index.html'), DRAW)
      write(join(r, 'games/no-phones', MANIFEST_FILE), manifest('no-phones', { inputs: ['gamepad', 'phones'] }))
      write(join(r, 'games/no-motion/index.html'), DRAW)
      write(join(r, 'games/no-motion', MANIFEST_FILE), manifest('no-motion', { party: true, inputs: ['phones', 'motion'] }))
    })
    const { status, index, output } = runCi(root)
    expect(status).toBe(1)
    expect(index.games.touchy.error).toBeNull()
    const touchy = output.split('▶ touchy')[1]?.split('▶ ')[0] ?? ''
    expect(touchy).toMatch(/⚠ pressing Start during play didn't pause/)
    expect(touchy).toMatch(/⚠ with only a keyboard, Enter then Escape didn't pause/)
    expect(touchy).toMatch(/⚠ "inputs" leaves out "gamepad": add a controller if the game can be played with one/)
    expect(index.games.nothing.error.message).toMatch(/"inputs" is empty, so nothing plays the game/)
    expect(index.games.nothing.error.message).not.toMatch(/fewer than 1/)
    expect(index.games['no-phones'].error.message).toMatch(/lists "phones", but the game doesn't take them/)
    expect(index.games['no-motion'].error.message).toMatch(/lists "motion", which needs .* motion\.js/)
    // A camera game builds; one that lists nothing but the camera is told it can't be played without one.
    expect(index.games['eyes-only'].error).toBeNull()
    expect(index.games['watch-me'].error).toBeNull()
    expect(index.games['watch-me'].inputs).toEqual(['touch'])
    expect(output.split('▶ eyes-only')[1]?.split('▶ ')[0]).toMatch(/⚠ .*"inputs" lists only "camera", so the game can't be played where there is no camera/)
    expect(output.split('▶ watch-me')[1]?.split('▶ ')[0]).not.toMatch(/lists only "camera"/)
  }, 150_000)

  it('passes a motion party game that lists only "phones" and "motion", keeps them out of the index, and asks a party game to list "phones"', () => {
    const root = makeRepo((r) => mkdirSync(join(r, 'games')))
    const made = runKit('new-game.mjs', root, ['swing-ball', '--party', '--controller', 'motion', '--players', '1-4'])
    expect(made.status, made.output).toBe(0)
    expect(made.output).toMatch(/a game played with phones alone lists just "phones" and "motion"/)
    expect(runKit('new-game.mjs', root, ['dots', '--party', '--players', '2-4']).status).toBe(0)
    const swing = join(root, 'games/swing-ball')
    const dots = join(root, 'games/dots')
    const m = JSON.parse(readFileSync(join(swing, MANIFEST_FILE), 'utf8'))
    expect(m.inputs).toEqual(['gamepad', 'keyboard', 'mouse', 'touch', 'phones', 'motion'])
    expect(JSON.parse(readFileSync(join(dots, MANIFEST_FILE), 'utf8')).inputs).toEqual(['gamepad', 'keyboard', 'mouse', 'touch', 'phones'])
    write(join(swing, MANIFEST_FILE), { ...m, inputs: ['phones', 'motion'], description: 'Swing your phone to hit the ball on the TV.' })
    // A party game from before "phones" was a way to play: it still builds, with a note.
    const d = JSON.parse(readFileSync(join(dots, MANIFEST_FILE), 'utf8'))
    write(join(dots, MANIFEST_FILE), { ...d, inputs: ['gamepad', 'keyboard', 'mouse', 'touch'], description: 'Phones move dots around the TV.' })
    for (const dir of [swing, dots]) {
      write(join(dir, 'art/cover.svg'), SVG)
      write(join(dir, 'art/hero.svg'), SVG)
    }
    const { status, output, index } = runCi(root)
    expect(status, output).toBe(0)
    expect(index.games['swing-ball']).toMatchObject({ inputs: [], party: true, motion: true, error: null })
    expect(index.games.dots).toMatchObject({ inputs: ['gamepad', 'keyboard', 'mouse', 'touch'], party: true, error: null })
    expect(output).not.toMatch(/leaves out "gamepad"/)
    const section = (id) => output.split(`▶ ${id}`)[1]?.split('▶ ')[0] ?? ''
    expect(section('dots')).toMatch(/⚠ .*the game takes phones, so add "phones" to "inputs"/)
    expect(section('swing-ball')).not.toMatch(/add "phones"/)
  }, 300_000)

  it('passes a phone-camera party game that lists only "phones" and "camera", and holds the camera to where it can be', () => {
    const root = makeRepo((r) => {
      mkdirSync(join(r, 'games'))
      // A party game whose camera is the TV's own webcam: no party-camera.js needed.
      write(join(r, 'games/webcam-party/index.html'), DRAW)
      write(join(r, 'games/webcam-party', MANIFEST_FILE), manifest('webcam-party', { party: true, camera: 'device', inputs: ['gamepad', 'phones', 'camera'] }))
      // Phones' cameras, but the TV can't read them.
      write(join(r, 'games/no-reader/index.html'), DRAW)
      write(join(r, 'games/no-reader', MANIFEST_FILE), manifest('no-reader', { party: true, inputs: ['gamepad', 'phones', 'camera'] }))
      // Phones' cameras in a game that isn't a party.
      write(join(r, 'games/not-party/index.html'), DRAW)
      write(join(r, 'games/not-party', MANIFEST_FILE), manifest('not-party', { camera: 'phones', inputs: ['gamepad', 'camera'] }))
      // Says where the camera is, but doesn't play with one.
      write(join(r, 'games/stray/index.html'), DRAW)
      write(join(r, 'games/stray', MANIFEST_FILE), manifest('stray', { camera: 'device', inputs: ['gamepad'] }))
    })
    const made = runKit('new-game.mjs', root, ['pose-party', '--party', '--controller', 'camera', '--players', '1-4'])
    expect(made.status, made.output).toBe(0)
    expect(made.output).toMatch(/a game played with phones alone lists just "phones" and "camera"/)
    expect(made.output).toMatch(/createPartyCamera\(party\) from party-camera\.js/)
    const dir = join(root, 'games/pose-party')
    expect(readFileSync(join(dir, 'party-camera.js'), 'utf8')).toBe(kitTree()['templates/party-camera/party-camera.js'])
    expect(readFileSync(join(dir, 'game.js'), 'utf8')).toContain("'camera'")
    const m = JSON.parse(readFileSync(join(dir, MANIFEST_FILE), 'utf8'))
    expect(m.inputs).toEqual(['gamepad', 'keyboard', 'mouse', 'touch', 'phones', 'camera'])
    write(join(dir, MANIFEST_FILE), { ...m, inputs: ['phones', 'camera'], description: 'Strike the pose, each in front of your own phone.' })
    write(join(dir, 'art/cover.svg'), SVG)
    write(join(dir, 'art/hero.svg'), SVG)
    // --controller camera lends phones' cameras to a party, so it needs --party.
    expect(runKit('new-game.mjs', root, ['solo-cam', '--controller', 'camera']).output).toMatch(/--controller camera .* add --party/)

    const { output, index } = runCi(root)
    const section = (id) => output.split(`▶ ${id}`)[1]?.split('▶ ')[0] ?? ''
    expect(index.games['pose-party'], section('pose-party')).toMatchObject({ inputs: [], party: true, error: null })
    expect(section('pose-party')).not.toMatch(/lists only "camera"/)
    // (Its stub page never opens a party, which the check flags; the camera is fine.)
    expect(index.games['webcam-party'].error?.message ?? '').not.toMatch(/camera/)
    expect(index.games['no-reader'].error.message).toMatch(/the camera is on the players' phones, which needs the kit's party-camera\.js .*"camera": "device"/)
    expect(index.games['not-party'].error.message).toMatch(/"camera": "phones" needs "phones" in "inputs"/)
    expect(index.games.stray.error.message).toMatch(/"camera" says where the game's camera is, but "inputs" doesn't list "camera"/)
  }, 300_000)

  it('scaffolds a game that passes the check with every input, with "inputs" in its manifest', () => {
    const root = makeRepo((r) => mkdirSync(join(r, 'games')))
    const made = runKit('new-game.mjs', root, ['orb-run', '--name', 'Orb Run'])
    expect(made.status, made.output).toBe(0)
    const dir = join(root, 'games/orb-run')
    for (const file of RUNTIME_FILES) {
      expect(existsSync(join(dir, file)), file).toBe(true)
      expect(readFileSync(join(dir, file), 'utf8').startsWith(RUNTIME_HEADER)).toBe(true)
      expect(readFileSync(join(dir, file), 'utf8')).not.toContain('{{SLUG}}')
    }
    expect(readFileSync(join(dir, 'game.js'), 'utf8')).toContain("const ID = 'orb-run'")
    const m = JSON.parse(readFileSync(join(dir, MANIFEST_FILE), 'utf8'))
    expect(m.inputs).toEqual(['gamepad', 'keyboard', 'mouse', 'touch'])
    // What a person (or the AI) fills in before the first check.
    write(join(dir, MANIFEST_FILE), { ...m, description: 'Collect orbs before the clock runs out.', tags: ['arcade'], art: { ...m.art, screenshots: [SHOT_FILE] } })
    write(join(dir, 'art/cover.svg'), SVG)
    write(join(dir, 'art/hero.svg'), SVG)
    write(join(dir, SHOT_FILE), solidPng(1920, 1200, [0, 0, 255]))
    const { status, output, index } = runCi(root)
    expect(status, output).toBe(0)
    expect(index.games['orb-run']).toMatchObject({ inputs: ['gamepad', 'keyboard', 'mouse', 'touch'], error: null })
    expect(output).not.toMatch(/⚠/)
  }, 150_000)

  it('fills a 16:9 screen from the starter, and warns about bars when a game letterboxes instead', () => {
    const root = makeRepo((r) => mkdirSync(join(r, 'games')))
    for (const id of ['wide', 'boxed']) {
      expect(runKit('new-game.mjs', root, [id]).status).toBe(0)
      const dir = join(root, 'games', id)
      const m = JSON.parse(readFileSync(join(dir, MANIFEST_FILE), 'utf8'))
      write(join(dir, MANIFEST_FILE), { ...m, description: 'Collect orbs before the clock runs out.', tags: ['arcade'] })
      write(join(dir, 'art/cover.svg'), SVG)
      write(join(dir, 'art/hero.svg'), SVG)
    }
    // The same starter drawn at a fixed 1280×800: a TV shows it with bars at the sides.
    const boxed = join(root, 'games/boxed/game.js')
    write(boxed, readFileSync(boxed, 'utf8').replace(", fill: true", ''))
    const { status, output } = runCi(root)
    expect(status, output).toBe(0)
    const section = (id) => output.split(`▶ ${id}`)[1]?.split('▶ ')[0] ?? ''
    expect(section('wide')).not.toMatch(/bars at the sides/)
    expect(section('boxed')).toMatch(/on a 16:9 screen \(a TV, a monitor, a docked handheld\) the game has bars at the sides: it draws 1152×720 of a 1280×720 window/)
  }, 150_000)

  it('scaffolds the game at the root of a repo with no games/ folder, and ships none of the repo files', () => {
    const root = makeRepo((r) => {
      write(join(r, 'AGENTS.md'), '# rules')
      write(join(r, 'CLAUDE.md'), '@AGENTS.md')
      write(join(r, 'docs/game-design/framework.md'), '# framework')
      write(join(r, 'package.json'), { name: 'template', private: true, scripts: { dev: 'node dev', check: 'node check' } })
    })
    const made = runKit('new-game.mjs', root, ['orb-run', '--name', 'Orb Run'])
    expect(made.status, made.output).toBe(0)
    expect(made.output).toMatch(/This repo is now that one game/)
    expect(made.output).toMatch(/ check → must pass/)
    expect(existsSync(join(root, 'games'))).toBe(false)
    const m = JSON.parse(readFileSync(join(root, MANIFEST_FILE), 'utf8'))
    expect(m).toMatchObject({ id: 'orb-run', $schema: MANIFEST_SCHEMA_URL })
    write(join(root, MANIFEST_FILE), { ...m, description: 'Collect orbs before the clock runs out.', tags: ['arcade'] })
    write(join(root, 'art/cover.svg'), SVG)
    write(join(root, 'art/hero.svg'), SVG)
    // A docs folder inside the game's own files still ships; only the repo's root copy is left out.
    write(join(root, 'levels/docs/intro.txt'), 'level notes the game loads')

    const { status, output, index } = runCi(root)
    expect(status, output).toBe(0)
    expect(index).toMatchObject({ layout: 'single', games: { 'orb-run': { error: null } } })
    const out = join(root, KIT_DIR, '.work/out/orb-run')
    expect(existsSync(join(out, 'index.html'))).toBe(true)
    for (const f of ['AGENTS.md', 'CLAUDE.md', 'docs', 'package.json']) expect(existsSync(join(out, f)), f).toBe(false)
    expect(existsSync(join(out, 'levels/docs/intro.txt'))).toBe(true)

    // One game per repo: a second one is refused.
    const again = runKit('new-game.mjs', root, ['another'])
    expect(again.status).toBe(1)
    expect(again.output).toMatch(/one game per repo/)
  }, 150_000)

  it('makes a fresh repo a workshop with --workshop, where later games go in games/ too', () => {
    const root = makeRepo((r) => write(join(r, 'AGENTS.md'), '# rules'))
    const first = runKit('new-game.mjs', root, ['orb-run', '--workshop'])
    expect(first.status, first.output).toBe(0)
    expect(first.output).toMatch(/This repo is a workshop/)
    expect(existsSync(join(root, 'games/orb-run', MANIFEST_FILE))).toBe(true)
    expect(existsSync(join(root, MANIFEST_FILE))).toBe(false)
    const second = runKit('new-game.mjs', root, ['tower-panic'])
    expect(second.status, second.output).toBe(0)
    expect(existsSync(join(root, 'games/tower-panic', MANIFEST_FILE))).toBe(true)
  })

  it('starts a game on the menu template asked for, or the one suggested, and `menus` says which it uses and suggests', () => {
    const root = makeRepo((r) => mkdirSync(join(r, 'games')))
    const code = (id) => readFileSync(join(root, 'games', id, 'game.js'), 'utf8')
    const calm = runKit('new-game.mjs', root, ['calm', '--menus', 'zen'])
    expect(calm.status, calm.output).toBe(0)
    expect(code('calm')).toContain("template: 'zen'")
    expect(calm.output).toMatch(/Menus: the zen template/)
    const crowd = runKit('new-game.mjs', root, ['crowd', '--party', '--players', '2-6'])
    expect(crowd.status, crowd.output).toBe(0)
    expect(code('crowd')).toContain("template: 'party'")
    expect(crowd.output).toMatch(/Menus: the party template.*party game/)
    expect(runKit('new-game.mjs', root, ['plain']).status).toBe(0)
    expect(code('plain')).toContain("template: 'console'")
    for (const id of ['calm', 'crowd', 'plain']) expect(code(id)).not.toContain('{{TEMPLATE}}')
    const bad = runKit('new-game.mjs', root, ['fancy', '--menus', 'baroque'])
    expect(bad.status).toBe(1)
    expect(bad.output).toMatch(/--menus is a menu template: console .*marquee .*storybook .*party .*cinematic .*zen/)
    expect(existsSync(join(root, 'games/fancy'))).toBe(false)

    // Once pushplay.json says what the game is, `menus` suggests from it.
    const manifestPath = join(root, 'games/plain', MANIFEST_FILE)
    write(manifestPath, { ...JSON.parse(readFileSync(manifestPath, 'utf8')), tags: ['pixel-art'] })
    const told = runKit('menus.mjs', root, ['plain', 'calm'])
    expect(told.status, told.output).toBe(0)
    expect(told.output).toMatch(/plain\n {2}Now: {7}console, .*\(game\.js\)\n {2}Suggested: marquee, .*"tags" has "pixel-art"/)
    expect(told.output).toMatch(/To switch: template: 'marquee' in createUI/)
    expect(told.output).toMatch(/calm\n {2}Now: {7}zen, [^\n]*\n {2}Suggested: console/)
    expect(runKit('menus.mjs', root, ['nope']).output).toMatch(/nope: no game with that id here/)
  })

  it('ejects a menu template into the game as its own menus.js, which update-runtime leaves alone and nothing overwrites', () => {
    const root = makeRepo((r) => mkdirSync(join(r, 'games')))
    expect(runKit('new-game.mjs', root, ['orbs', '--menus', 'zen']).status).toBe(0)
    const dir = join(root, 'games/orbs')
    const ejected = runKit('eject-menus.mjs', root, ['marquee', 'orbs'])
    expect(ejected.status, ejected.output).toBe(0)
    expect(ejected.output).toMatch(/Wrote games\/orbs\/menus\.js: the marquee template/)
    const own = readFileSync(join(dir, 'menus.js'), 'utf8')
    expect(own).toMatch(/export const menus = MARQUEE/)
    expect(own).not.toMatch(RUNTIME_HEADER_RE)
    const game = readFileSync(join(dir, 'game.js'), 'utf8')
    expect(game).toMatch(/import \{ createTheme, createUI[^\n]*\nimport \{ menus \} from '\.\/menus\.js'\n/)
    expect(game).toContain('template: menus,')
    expect(game).not.toContain("template: 'zen'")
    expect(runKit('menus.mjs', root, ['orbs']).output).toMatch(/Now: {7}a template of its own \(game\.js\)/)

    // Never over the game's own file; update-runtime doesn't touch it either.
    writeFileSync(join(dir, 'menus.js'), own + '// changed by the game\n')
    const again = runKit('eject-menus.mjs', root, ['zen', 'orbs'])
    expect(again.status).toBe(1)
    expect(again.output).toMatch(/games\/orbs\/menus\.js is already there/)
    expect(runKit('update-runtime.mjs', root).status).toBe(0)
    expect(readFileSync(join(dir, 'menus.js'), 'utf8')).toBe(own + '// changed by the game\n')
    expect(runKit('eject-menus.mjs', root, ['baroque', 'orbs']).output).toMatch(/Usage: .*eject-menus <template>/)
  })

  it('passes the check with the starter on every menu template, and on one ejected into the game', () => {
    const root = makeRepo((r) => mkdirSync(join(r, 'games')))
    const ids = []
    for (const template of MENU_TEMPLATES) {
      const id = `on-${template}`
      ids.push(id)
      expect(runKit('new-game.mjs', root, [id, '--menus', template]).status).toBe(0)
    }
    expect(runKit('new-game.mjs', root, ['own-menus', '--menus', 'storybook']).status).toBe(0)
    expect(runKit('eject-menus.mjs', root, ['cinematic', 'own-menus']).status).toBe(0)
    ids.push('own-menus')
    for (const id of ids) {
      const path = join(root, 'games', id, MANIFEST_FILE)
      // Placeholder art fails the check on purpose; generated art is fine for this test.
      const { art: _art, ...rest } = JSON.parse(readFileSync(path, 'utf8'))
      write(path, { ...rest, description: 'Collect the orbs before the time runs out.', genres: ['arcade'] })
    }
    const { status, output, index } = runCi(root)
    expect(status, output).toBe(0)
    for (const id of ids) expect(index.games[id], id).toMatchObject({ error: null })
  }, 900_000)

  it('scaffolds an online game whose two copies meet and sync through the local relay', () => {
    const root = makeRepo((r) => mkdirSync(join(r, 'games')))
    const made = runKit('new-game.mjs', root, ['duel', '--online', '--players', '2-4'])
    expect(made.status, made.output).toBe(0)
    const dir = join(root, 'games/duel')
    expect(readFileSync(join(dir, 'game.js'), 'utf8')).toContain('createNet({ minPlayers: 2, maxPlayers: 4 })')
    for (const file of ['net.js', 'lobby.js', ...RUNTIME_FILES]) expect(existsSync(join(dir, file)), file).toBe(true)
    const manifest = JSON.parse(readFileSync(join(dir, MANIFEST_FILE), 'utf8'))
    expect(manifest).toMatchObject({ online: true, players: '2-4', modes: ['online-coop'], inputs: ['gamepad', 'keyboard', 'mouse', 'touch'] })

    // Placeholder art fails the check on purpose; generated art is fine for this test.
    const { art: _art, ...rest } = manifest
    write(join(dir, MANIFEST_FILE), { ...rest, description: 'Two players steer dots around a room together, online.' })
    const { status, output, index } = runCi(root)
    expect(status, output).toBe(0)
    expect(index.games.duel).toMatchObject({ online: true, error: null })
    expect(output).not.toMatch(/KB\/s through the relay/)
  }, 150_000)

  it('scaffolds party games on a shared phone layout and on their own phone screen, and both pass the party check', () => {
    const root = makeRepo((r) => mkdirSync(join(r, 'games')))
    const unknown = runKit('new-game.mjs', root, ['nope', '--party', '--controller', 'joystick'])
    expect(unknown.status).toBe(1)
    expect(unknown.output).toMatch(/classic, pad, twin, dpad, tap, swipe, slider, trackpad, choices, motion/)

    const twin = runKit('new-game.mjs', root, ['brawl', '--party', '--controller', 'twin', '--players', '2-4'])
    expect(twin.status, twin.output).toBe(0)
    expect(twin.output).toMatch(/the twin phone layout/)
    const brawl = join(root, 'games/brawl')
    expect(existsSync(join(brawl, 'controller.html'))).toBe(false)
    for (const file of ['party.js', 'controller.js', 'controller-layouts.js']) expect(existsSync(join(brawl, file)), file).toBe(true)
    expect(readFileSync(join(brawl, 'game.js'), 'utf8')).toContain("const CONTROLS = 'twin'")

    const custom = runKit('new-game.mjs', root, ['quiz', '--party', '--controller', 'custom', '--players', '2-4'])
    expect(custom.status, custom.output).toBe(0)
    const quiz = join(root, 'games/quiz')
    expect(existsSync(join(quiz, 'controller.html'))).toBe(true)
    expect(readFileSync(join(quiz, 'game.js'), 'utf8')).toContain('const CONTROLS = null')

    for (const [id, dir] of [['brawl', brawl], ['quiz', quiz]]) {
      const m = JSON.parse(readFileSync(join(dir, MANIFEST_FILE), 'utf8'))
      write(join(dir, MANIFEST_FILE), { ...m, description: `A party game (${id}) where phones move dots on the TV.` })
      write(join(dir, 'art/cover.svg'), SVG)
      write(join(dir, 'art/hero.svg'), SVG)
    }
    const { status, output, index } = runCi(root)
    expect(status, output).toBe(0)
    expect(index.games.brawl).toMatchObject({ party: true, error: null })
    expect(index.games.quiz).toMatchObject({ party: true, error: null })
  }, 240_000)

  it('scaffolds a one-player game that takes phones as controllers, and a phone that joins moves it', () => {
    const root = makeRepo((r) => mkdirSync(join(r, 'games')))
    expect(runKit('new-game.mjs', root, ['both', '--party', '--phones']).status).toBe(1)
    const made = runKit('new-game.mjs', root, ['solo-orbs', '--phones', '--name', 'Solo Orbs'])
    expect(made.status, made.output).toBe(0)
    expect(made.output).toMatch(/phones as controllers/)
    const dir = join(root, 'games/solo-orbs')
    for (const file of ['phone-pads.js', 'party.js', 'qr.js', 'controller.js', 'controller-layouts.js', 'net.js']) expect(existsSync(join(dir, file)), file).toBe(true)
    for (const file of ['party-lobby.js', 'phone-menus.js', 'controller.html']) expect(existsSync(join(dir, file)), file).toBe(false)
    const code = readFileSync(join(dir, 'game.js'), 'utf8')
    expect(code).toContain("import { connectPhones } from './phone-pads.js'")
    expect(code).toContain('phones.menuItem')
    expect(code).not.toContain('{{PHONES}}')
    // Without --phones the starter has none of it.
    expect(runKit('new-game.mjs', root, ['plain-orbs']).status).toBe(0)
    expect(readFileSync(join(root, 'games/plain-orbs/game.js'), 'utf8')).not.toMatch(/phone-pads|connectPhones|PHONES/)

    const m = JSON.parse(readFileSync(join(dir, MANIFEST_FILE), 'utf8'))
    write(join(dir, MANIFEST_FILE), { ...m, description: 'Collect orbs with a controller, a keyboard, or your phone.' })
    write(join(dir, 'art/cover.svg'), SVG)
    write(join(dir, 'art/hero.svg'), SVG)
    rmSync(join(root, 'games/plain-orbs'), { recursive: true })
    const { status, output, index } = runCi(root)
    expect(status, output).toBe(0)
    expect(index.games['solo-orbs'].error).toBeNull()
    // What the "Phones as controllers" label is worked out from.
    expect(index.games['solo-orbs']).toMatchObject({ phonePads: true, motion: false })
  }, 200_000)

  it('update-runtime gives a game that imports phone-pads.js the files it needs', () => {
    const root = makeRepo((r) => {
      write(join(r, 'games/takes-phones/game.js'), "import { input } from './input.js'\nimport { connectPhones } from './phone-pads.js'")
      write(join(r, 'games/takes-phones/input.js'), `${RUNTIME_HEADER}1 — old\nexport const input = {}`)
      write(join(r, 'games/takes-phones', MANIFEST_FILE), manifest('takes-phones'))
    })
    const { status, output } = runKit('update-runtime.mjs', root)
    expect(status, output).toBe(0)
    for (const file of ['phone-pads.js', 'party.js', 'qr.js', 'controller.js', 'controller-layouts.js', 'net.js']) expect(existsSync(join(root, 'games/takes-phones', file)), file).toBe(true)
    expect(existsSync(join(root, 'games/takes-phones/party-lobby.js'))).toBe(false)
  })

  it('update-runtime finds a TypeScript game in src/ and gives it phones when a .ts file imports phone-pads.js', () => {
    const root = makeRepo((r) => {
      write(join(r, 'games/typed/index.html'), '<script type="module" src="/src/main.ts"></script>')
      write(join(r, 'games/typed/src/main.ts'), "import { Game } from './core/Game'")
      write(join(r, 'games/typed/src/core/Game.ts'), "import { input } from '../input.js'\nimport { connectPhones } from '../phone-pads.js'")
      write(join(r, 'games/typed/src/input.js'), `${RUNTIME_HEADER}1 — old\nexport const input = {}`)
      write(join(r, 'games/typed', MANIFEST_FILE), manifest('typed'))
      // The same game without the import gets its runtime files refreshed in src/, and no phone files.
      write(join(r, 'games/typed-no-phones/src/main.ts'), "import { input } from './input.js'")
      write(join(r, 'games/typed-no-phones/src/input.js'), `${RUNTIME_HEADER}1 — old\nexport const input = {}`)
      write(join(r, 'games/typed-no-phones', MANIFEST_FILE), manifest('typed-no-phones'))
    })
    const { status, output } = runKit('update-runtime.mjs', root)
    expect(status, output).toBe(0)
    const tree = kitTree()
    expect(readFileSync(join(root, 'games/typed/src/input.js'), 'utf8')).toBe(tree['templates/shared/input.js'])
    for (const file of ['phone-pads.js', 'party.js', 'qr.js', 'controller.js', 'controller-layouts.js', 'net.js']) expect(existsSync(join(root, 'games/typed/src', file)), file).toBe(true)
    expect(existsSync(join(root, 'games/typed/input.js'))).toBe(false)
    expect(output).toMatch(/added: .*games\/typed\/src\/phone-pads\.js/)
    expect(readFileSync(join(root, 'games/typed-no-phones/src/input.js'), 'utf8')).toBe(tree['templates/shared/input.js'])
    expect(existsSync(join(root, 'games/typed-no-phones/src/phone-pads.js'))).toBe(false)
  })

  it('scaffolds a phone game that passes the touch-only phone pass, and fails one whose text is too small', () => {
    const root = makeRepo((r) => mkdirSync(join(r, 'games')))
    const bare = runKit('new-game.mjs', root, ['tap-tap', '--phone'])
    expect(bare.status).toBe(1)
    expect(bare.output).toMatch(/--phone portrait/)
    const made = runKit('new-game.mjs', root, ['tap-tap', '--phone', 'portrait', '--name', 'Tap Tap'])
    expect(made.status, made.output).toBe(0)
    expect(made.output).toMatch(/portrait phone game \(720×1280\)/)
    const dir = join(root, 'games/tap-tap')
    const code = readFileSync(join(dir, 'game.js'), 'utf8')
    expect(code).toContain('const MIN_W = 720')
    expect(code).toContain('const MIN_H = 1280')
    expect(code).toContain('fill: true')
    expect(code).toContain("orientation: 'portrait'")
    expect(code).toContain('createTouchControls')
    expect(existsSync(join(dir, 'touch.js'))).toBe(true)
    const m = JSON.parse(readFileSync(join(dir, MANIFEST_FILE), 'utf8'))
    expect(m).toMatchObject({ phone: { orientation: 'portrait' }, inputs: ['gamepad', 'keyboard', 'mouse', 'touch'] })
    write(join(dir, MANIFEST_FILE), { ...m, description: 'Collect orbs on your phone before the clock runs out.', tags: ['arcade'], art: { ...m.art, screenshots: [SHOT_FILE] } })
    write(join(dir, 'art/cover.svg'), SVG)
    write(join(dir, 'art/hero.svg'), SVG)
    write(join(dir, SHOT_FILE), solidPng(1920, 1200, [0, 0, 255]))

    // A second phone game, landscape, whose HUD text is Deck-sized: the phone pass must say so.
    const small = runKit('new-game.mjs', root, ['tiny', '--phone', 'landscape'])
    expect(small.status, small.output).toBe(0)
    const tinyDir = join(root, 'games/tiny')
    expect(readFileSync(join(tinyDir, 'game.js'), 'utf8')).toContain('const MIN_W = 1280')
    // Deck-sized text: no phone minimum for the standard screens, and a smaller HUD.
    write(join(tinyDir, 'game.js'), readFileSync(join(tinyDir, 'game.js'), 'utf8').replace('const UI = PHONE ? 1.35 : 1', 'const UI = 0.9').replace('minText: PHONE ? 32 : 0', 'minText: 0'))
    const tm = JSON.parse(readFileSync(join(tinyDir, MANIFEST_FILE), 'utf8'))
    write(join(tinyDir, MANIFEST_FILE), { ...tm, description: 'A phone game with text that is too small to read.', tags: ['arcade'] })
    write(join(tinyDir, 'art/cover.svg'), SVG)
    write(join(tinyDir, 'art/hero.svg'), SVG)
    // And one that claims to be a phone game without touch.
    write(join(root, 'games/notouch/index.html'), DRAW)
    write(join(root, 'games/notouch', MANIFEST_FILE), manifest('notouch', { phone: { orientation: 'any' }, inputs: ['keyboard', 'mouse'] }))

    const { status, output, index } = runCi(root)
    expect(status).toBe(1)
    expect(index.games['tap-tap']).toMatchObject({ error: null, phone: { orientation: 'portrait' } })
    expect(output).not.toMatch(/tap-tap[\s\S]*?⚠[\s\S]*?▶ tiny/)
    expect(existsSync(join(root, KIT_DIR, '.work/out/tap-tap/__art/screenshot-phone-portrait.png'))).toBe(true)
    expect(index.games.tiny.error.message).toMatch(/text is drawn too small to read: \d+px/)
    expect(index.games.notouch.error.message).toMatch(/"inputs" must include "touch" or "gamepad"/)
  }, 200_000)

  it('passes a phone game played with a controller that stands the device gate in front, and notes one that lets touch in', () => {
    const root = makeRepo((r) => mkdirSync(join(r, 'games')))
    const CONTROLLER = ['gamepad', 'keyboard', 'mouse']
    for (const id of ['padded', 'ungated']) {
      const made = runKit('new-game.mjs', root, [id])
      expect(made.status, made.output).toBe(0)
      const dir = join(root, 'games', id)
      expect(existsSync(join(dir, 'device-gate.js'))).toBe(true)
      const m = JSON.parse(readFileSync(join(dir, MANIFEST_FILE), 'utf8'))
      write(join(dir, MANIFEST_FILE), { ...m, phone: { orientation: 'landscape' }, inputs: CONTROLLER, description: 'Collect orbs on your phone with a controller paired to it.', tags: ['arcade'], art: { ...m.art, screenshots: [SHOT_FILE] } })
      write(join(dir, 'art/cover.svg'), SVG)
      write(join(dir, 'art/hero.svg'), SVG)
      write(join(dir, SHOT_FILE), solidPng(1920, 1200, [0, 0, 255]))
    }
    // The first stands the gate in front of its screens, as device-gate.js says to.
    const padded = join(root, 'games/padded/game.js')
    write(
      padded,
      readFileSync(padded, 'utf8')
        .replace("import { createTouchControls } from './touch.js'", "import { createTouchControls } from './touch.js'\nimport { createDeviceGate } from './device-gate.js'")
        .replace('const ctx = fit.ctx', `const ctx = fit.ctx\nconst gate = createDeviceGate(input, fit, { inputs: ${JSON.stringify(CONTROLLER)} })`)
        .replace('function update(dt) {', "function update(dt) {\n  if (gate.update()) {\n    if (state.screen === 'playing') pause()\n    return\n  }")
        .replace('  ctx.restore()\n  if (debug) drawDebug()', '  ctx.restore()\n  gate.draw(ctx)\n  if (debug) drawDebug()')
    )
    expect(readFileSync(padded, 'utf8')).toContain('gate.draw(ctx)')

    const { output, index } = runCi(root)
    expect(index.games.padded, output).toMatchObject({ error: null, phone: { orientation: 'landscape' } })
    expect(existsSync(join(root, KIT_DIR, '.work/out/padded/__art/screenshot-phone-landscape.png'))).toBe(true)
    // Only the ungated game is told, once for its tap and once for the import it is missing.
    expect(output.match(/a tap started play/g)).toHaveLength(1)
    expect(output.match(/should stand createDeviceGate/g)).toHaveLength(1)
    // The second lets a tap start play on a phone with no controller: a note, not a failure.
    expect(index.games.ungated.error).toBe(null)
    expect(output).toMatch(/a tap started play[\s\S]*createDeviceGate/)
  }, 300_000)

  it('fails the mouse-only pass when a game promising mouse play has no pause button to click', () => {
    const root = makeRepo((r) => {
      // Enter / A start it and Start / Esc pause it, but there is nothing to click.
      write(
        join(r, 'games/nobutton/index.html'),
        `<canvas id=c width=320 height=200></canvas><script type="module">
          const x=c.getContext('2d');x.fillStyle='#0af';x.fillRect(10,10,200,100)
          const state = { screen: 'title' }
          window.__game = { state, TUNING: {}, titleMenu: { rect: () => ({ x: 430, y: 420, w: 420, h: 64 }) } }
          addEventListener('keydown', (e) => { if (e.code === 'Enter' || e.code === 'Space') state.screen = 'playing'; if (e.code === 'Escape') state.screen = 'paused' })
          addEventListener('pointerup', () => { if (state.screen === 'title') state.screen = 'playing' })
          let pad = null
          const poll = () => { const p = navigator.getGamepads?.()[0]; if (p) { if (p.buttons[0]?.pressed && state.screen === 'title') state.screen = 'playing'; if (p.buttons[9]?.pressed && state.screen === 'playing') state.screen = 'paused' } requestAnimationFrame(poll) }
          poll()
        </script>`
      )
      write(join(r, 'games/nobutton', MANIFEST_FILE), manifest('nobutton'))
    })
    const { status, index } = runCi(root)
    expect(status).toBe(1)
    expect(index.games.nobutton.error.message).toMatch(/with only a mouse, clicking the on-screen pause button \(tried .*\) didn't pause/)
  }, 150_000)

  it('rejects duplicate or unknown inputs in the manifest', () => {
    const root = makeRepo((r) => {
      write(join(r, 'games/dup/index.html'), DRAW)
      write(join(r, 'games/dup', MANIFEST_FILE), manifest('dup', { inputs: ['gamepad', 'gamepad'] }))
      write(join(r, 'games/odd/index.html'), DRAW)
      write(join(r, 'games/odd', MANIFEST_FILE), manifest('odd', { inputs: ['wheel'] }))
    })
    const { status, index } = runCi(root)
    expect(status).toBe(1)
    expect(index.games.dup.error.message).toMatch(/inputs/)
    expect(index.games.odd.error.message).toMatch(/inputs/)
  }, 120_000)

  it('builds and checks without leaving a single file in the repo', () => {
    const root = makeRepo((r) => {
      write(join(r, 'index.html'), DRAW)
      write(join(r, MANIFEST_FILE), manifest('tidy'))
    })
    execFileSync('git', ['add', '-A'], { cwd: root })
    execFileSync('git', ['-c', 'user.email=t@t', '-c', 'user.name=t', 'commit', '-q', '-m', 'the game'], { cwd: root })
    // No KIT_WORK_DIR here: the scratch folder is the default one, outside the repo.
    const result = spawnSync('node', [join(SRC, 'check.mjs')], { cwd: root, encoding: 'utf8', env: { ...process.env, KIT_REPO_ROOT: root, KIT_WORK_DIR: '' } })
    expect(result.status, result.stdout + result.stderr).toBe(0)
    expect(execFileSync('git', ['status', '--porcelain', '--untracked-files=all'], { cwd: root, encoding: 'utf8' })).toBe('')
    const cover = /^\s+(\/\S+__art\/cover\.png)/m.exec(result.stdout)?.[1]
    expect(cover && existsSync(cover), result.stdout).toBe(true)
    expect(cover.startsWith(root)).toBe(false)
  }, 120_000)

  it('new-game leaves a repo with the game and one workflow file that calls the shared build, nothing else', () => {
    const root = makeRepo(() => {})
    expect(runKit('new-game.mjs', root, ['solo-game']).status).toBe(0)
    const files = execFileSync('git', ['ls-files', '--others', '--exclude-standard'], { cwd: root, encoding: 'utf8' }).trim().split('\n')
    expect(files).toContain(WORKFLOW_FILE)
    expect(files.filter((f) => f.startsWith('.github/'))).toEqual([WORKFLOW_FILE])
    for (const stray of ['AGENTS.md', 'CLAUDE.md', 'package.json', 'README.md']) expect(files).not.toContain(stray)
    const workflow = readFileSync(join(root, WORKFLOW_FILE), 'utf8')
    expect(workflow).toContain(`uses: ${BUILD_WORKFLOW}`)
    expect(workflow).not.toMatch(/\{\{[A-Z_]+\}\}/)
    expect(workflow.split('\n').length).toBeLessThan(30)
    // A workflow the repo already has is its own: a second game doesn't rewrite it.
    const workshop = makeRepo((r) => write(join(r, WORKFLOW_FILE), '# mine'))
    expect(runKit('new-game.mjs', workshop, ['one', '--workshop']).status).toBe(0)
    expect(readFileSync(join(workshop, WORKFLOW_FILE), 'utf8')).toBe('# mine')
  })

  it('the kit as shipped is self-contained, with names from brand.json', () => {
    const files = kitTree()
    for (const name of ['ci.mjs', 'check.mjs', 'new-game.mjs', 'update-runtime.mjs', 'promote.mjs', 'art/generate.mjs', 'workflow.yml', 'workflow.mjs']) expect(files[name], name).toBeDefined()
    expect(files['manifest.schema.json']).toContain('"$schema"')
    expect(files['kit-index.schema.json']).toContain('"kit"')
    expect(JSON.parse(files['package-lock.json']).packages[''].dependencies).toEqual(JSON.parse(files['package.json']).dependencies)
    for (const file of RUNTIME_FILES) {
      const text = files[`templates/shared/${file}`]
      expect(text.startsWith(RUNTIME_HEADER), file).toBe(true)
      expect(text).not.toContain('{{SLUG}}')
    }
    expect(Object.keys(files).some((p) => p.endsWith('.test.mjs') || p.endsWith('zip.mjs') || p.endsWith('kit-lock.json') || p === 'build.yml')).toBe(false)
    expect(files['relay-rooms.mjs']).toContain('export class Relay')
    expect(files['templates/online/net.js']).toContain('export const NET_VERSION')
    expect(files['templates/online/game.js']).not.toContain('{{SLUG}}')
    // What the launcher's "Set up auto-builds" adds to a repo: the workflow file, and only that.
    expect(Object.keys(kitFiles())).toEqual([WORKFLOW_FILE])
  })

  it('update-runtime replaces headered runtime files, adds missing ones and warns about forked copies', () => {
    const root = makeRepo((r) => {
      write(join(r, 'games/headered/game.js'), 'import { input } from "./input.js"')
      write(join(r, 'games/headered/input.js'), `${RUNTIME_HEADER}1 — old\nexport const input = {}`)
      write(join(r, 'games/headered/menu.js'), `${RUNTIME_HEADER}1 — old\nexport const createMenu = () => {}`)
      write(join(r, 'games/headered', MANIFEST_FILE), manifest('headered'))
      write(join(r, 'games/forked/input.js'), '// my own tweaks\nexport const input = {}')
      write(join(r, 'games/forked/save.js'), '// the game\'s own save module\nexport const load = () => {}')
      write(join(r, 'games/forked', MANIFEST_FILE), manifest('forked'))
      write(join(r, 'games/plain/index.html'), DRAW)
      write(join(r, 'games/plain', MANIFEST_FILE), manifest('plain'))
    })
    const { status, output } = runKit('update-runtime.mjs', root)
    expect(status, output).toBe(0)
    const fresh = (file) => kitTree()[`templates/shared/${file}`]
    expect(readFileSync(join(root, 'games/headered/input.js'), 'utf8')).toBe(fresh('input.js'))
    expect(readFileSync(join(root, 'games/headered/menu.js'), 'utf8')).toBe(fresh('menu.js'))
    expect(readFileSync(join(root, 'games/headered/fit.js'), 'utf8')).toBe(fresh('fit.js'))
    expect(readFileSync(join(root, 'games/forked/input.js'), 'utf8')).toBe(fresh('input.js'))
    expect(readFileSync(join(root, 'games/forked/save.js'), 'utf8')).toContain("the game's own save module")
    expect(existsSync(join(root, 'games/plain/input.js'))).toBe(false)
    expect(output).toMatch(/replaced without a runtime header.*games\/forked\/input\.js/)
    expect(output).toMatch(/input\.extendKeys/)
    expect(output).toMatch(/kept .*games\/forked\/save\.js/)
    expect(runKit('update-runtime.mjs', root).output).toMatch(/already those of kit/)
  })

  it('update-runtime gives party games the shared phone layouts, and refreshes motion.js only where the game has the kit’s copy', () => {
    const root = makeRepo((r) => {
      for (const id of ['old-party', 'own-motion', 'kit-motion']) {
        write(join(r, `games/${id}/game.js`), 'import { createParty } from "./party.js"')
        write(join(r, `games/${id}/input.js`), `${RUNTIME_HEADER}1 — old\nexport const input = {}`)
        write(join(r, `games/${id}/party.js`), `${RUNTIME_HEADER}10 — old\nexport const createParty = () => {}`)
        write(join(r, `games/${id}`, MANIFEST_FILE), manifest(id))
      }
      write(join(r, 'games/own-motion/motion.js'), '// the game’s own motion code\nexport const createMotion = () => {}')
      write(join(r, 'games/kit-motion/motion.js'), `${RUNTIME_HEADER}23 — old\nexport const createMotion = () => {}`)
      write(join(r, 'games/kit-motion/party-camera.js'), `${RUNTIME_HEADER}0 — old\nexport const createPartyCamera = () => {}`)
    })
    const { status, output } = runKit('update-runtime.mjs', root)
    expect(status, output).toBe(0)
    const tree = kitTree()
    expect(readFileSync(join(root, 'games/old-party/controller-layouts.js'), 'utf8')).toBe(tree['templates/party/controller-layouts.js'])
    expect(existsSync(join(root, 'games/old-party/motion.js'))).toBe(false)
    expect(readFileSync(join(root, 'games/own-motion/motion.js'), 'utf8')).toContain('the game’s own motion code')
    expect(readFileSync(join(root, 'games/kit-motion/motion.js'), 'utf8')).toBe(tree['templates/party-motion/motion.js'])
    expect(readFileSync(join(root, 'games/kit-motion/party-camera.js'), 'utf8')).toBe(tree['templates/party-camera/party-camera.js'])
    expect(existsSync(join(root, 'games/old-party/party-camera.js'))).toBe(false)
    // party.js builds on net.js, so a party game always gets it.
    expect(readFileSync(join(root, 'games/old-party/net.js'), 'utf8')).toBe(tree['templates/online/net.js'])
  })

  it('promote makes the new repo from the game and the one workflow file, with no template', () => {
    const root = makeRepo((r) => {
      write(join(r, 'games/keeper/index.html'), DRAW)
      write(join(r, 'games/keeper/DESIGN.md'), '# Keeper')
      write(join(r, 'games/keeper', MANIFEST_FILE), manifest('keeper', { name: 'Keeper' }))
      write(join(r, 'games/other/index.html'), DRAW)
      write(join(r, 'games/other', MANIFEST_FILE), manifest('other'))
    })
    const out = join(mkdtempSync(join(tmpdir(), 'promoted-')), 'keeper')
    const { status, output } = runKit('promote.mjs', root, ['keeper', '--out', out, '--no-create', '--skip-check', '--keep'], { GITHUB_REPOSITORY: 'someone/workshop' })
    expect(status, output).toBe(0)
    const files = execFileSync('git', ['ls-files'], { cwd: out, encoding: 'utf8' }).trim().split('\n').sort()
    expect(files).toEqual(['.gitignore', WORKFLOW_FILE, 'DESIGN.md', 'README.md', 'index.html', MANIFEST_FILE].sort())
    const moved = JSON.parse(readFileSync(join(out, MANIFEST_FILE), 'utf8'))
    expect(moved.movedFrom).toBe('someone/workshop')
    expect(moved.$schema).toBe(MANIFEST_SCHEMA_URL)
    // On its own it is a one-game repo the kit builds.
    expect(runCi(out).index.games.keeper.error).toBeNull()
  }, 120_000)

  it('no message the kit prints tells a maker to use an agent, a skill or an npm script the repo does not have', () => {
    const text = Object.entries(kitTree())
      .filter(([name]) => name.endsWith('.mjs'))
      .map(([, contents]) => contents)
      .join('\n')
    const messages = [...text.matchAll(/(?:log|say|fail|push|warn|error)\(\s*(`[^`]*`|'[^']*'|"[^"]*")/g)].map((m) => m[1])
    expect(messages.length).toBeGreaterThan(100)
    for (const message of messages) {
      expect(message, message).not.toMatch(/npm run (check|dev|new-game|update-kit|setup|promote|art)\b/)
      expect(message, message).not.toMatch(/\bskill\b|AGENTS\.md|plugin/i)
    }
  })

})

describe('any kind of build', () => {
  /** A page that shows nothing for a while, like an engine export still loading. */
  const SLOW = `<canvas id=c width=320 height=200 style="background:#000"></canvas><script>
    setTimeout(() => { const x = c.getContext('2d'); x.fillStyle = '#3c8'; x.fillRect(30, 30, 200, 120) }, 6000)
  </script>`
  const ELF = Buffer.concat([Buffer.from([0x7f, 0x45, 0x4c, 0x46, 2, 1, 1, 0]), Buffer.alloc(56)])
  const writeBin = (file, bytes) => {
    mkdirSync(dirname(file), { recursive: true })
    writeFileSync(file, bytes)
  }
  const zipList = (root, name) => execFileSync('unzip', ['-Z1', distZip(root, name)], { encoding: 'utf8' })
  const zipFile = (root, name, file) => execFileSync('unzip', ['-p', distZip(root, name), file], { encoding: 'utf8' })

  it('packages a web export an engine wrote to a folder, waiting for its first picture', () => {
    const root = makeRepo((r) => {
      write(join(r, 'project.godot'), '; not a JavaScript project')
      write(join(r, 'export/web/index.html'), SLOW)
      write(join(r, 'export/web/game.pck'), 'engine data')
      write(join(r, MANIFEST_FILE), manifest('slow-start', { build: { outputs: { web: 'export/web' } } }))
    })
    const { status, output, index } = runCi(root)
    expect(status, output).toBe(0)
    expect(index.games['slow-start'].platforms).toEqual(['web'])
    expect(index.games['slow-start'].platform).toBe('web')
    const files = zipList(root, 'slow-start-web.zip')
    expect(files).toContain('index.html')
    expect(files).toContain('game.pck')
    expect(files).not.toContain('project.godot')
    // Nothing in an engine's export is held to the kit's own conventions.
    expect(output).not.toMatch(/menu\.js|fit\.js|window\.__game =/)
  }, 150_000)

  it('notes pre-compressed files in a web build, which the phone app cannot serve', () => {
    const root = makeRepo((r) => {
      write(join(r, 'export/web/index.html'), DRAW)
      write(join(r, 'export/web/Build/game.wasm.br'), 'compressed')
      write(join(r, MANIFEST_FILE), manifest('packed', { build: { outputs: { web: 'export/web' } } }))
    })
    const { status, output } = runKit('check.mjs', root)
    expect(status).toBe(0)
    expect(output).toMatch(/⚠ this web build has pre-compressed files[\s\S]*not in the phone app/)
  }, 150_000)

  it('runs the build command the manifest names, in place of npm run build, and tells it this is the handheld build', () => {
    const root = makeRepo((r) => {
      write(join(r, 'package.json'), { name: 'own-release', private: true, scripts: { build: 'node -e "process.exit(1)"' } })
      write(join(r, 'make.mjs'), `import { mkdirSync, writeFileSync } from 'node:fs'
        mkdirSync('out/web', { recursive: true })
        writeFileSync('out/web/index.html', ${JSON.stringify(DRAW)} + '<!-- flag=' + process.env.${`${SLUG.toUpperCase()}_BUILD`} + ' -->')`)
      write(join(r, MANIFEST_FILE), manifest('own-release', { build: { command: 'node make.mjs', outputs: { web: 'out/web' } } }))
    })
    const { status, output } = runCi(root)
    expect(status, output).toBe(0)
    expect(zipFile(root, 'own-release-web.zip', 'index.html')).toContain('<!-- flag=1 -->')
  }, 150_000)

  it('builds the engine-export sample: a web build that loads slowly and a Linux build, with nothing JavaScript about the repo', () => {
    const root = makeRepo((r) => cpSync(join(SRC, '../../samples/engine-export'), r, { recursive: true }))
    const { status, output, index } = runCi(root)
    expect(status, output).toBe(0)
    expect(index.games['engine-export'].platforms).toEqual(['web', 'linux-x64'])
    expect(output).toMatch(/linux-x64 not played/)
  }, 150_000)

  it('says what is missing when an output folder or its entry file is not there', () => {
    const root = makeRepo((r) => {
      write(join(r, 'games/nofolder', MANIFEST_FILE), manifest('nofolder', { build: { outputs: { web: 'export/web' } } }))
      write(join(r, 'games/noentry/export/web/game.html'), DRAW)
      write(join(r, 'games/noentry', MANIFEST_FILE), manifest('noentry', { build: { outputs: { web: 'export/web' } } }))
      write(join(r, 'games/nooutput/export/web/index.html'), DRAW)
      write(join(r, 'games/nooutput', MANIFEST_FILE), manifest('nooutput', { entry: { web: 'index.html', 'linux-x64': 'game.x86_64' }, build: { outputs: { web: 'export/web' } } }))
    })
    const { status, index } = runCi(root)
    expect(status).toBe(1)
    expect(index.games.nofolder.error.message).toMatch(/build\.outputs\.web: the folder "export\/web" doesn't exist/)
    expect(index.games.noentry.error.message).toMatch(/entry\.web "index\.html" isn't in export\/web/)
    expect(index.games.nooutput.error.message).toMatch(/entry\.linux-x64 has no folder in build\.outputs/)
  }, 150_000)

  it('packages a native build next to the web one, each with its own manifest and art', () => {
    const root = makeRepo((r) => {
      write(join(r, 'export/web/index.html'), DRAW)
      writeBin(join(r, 'export/linux/game.x86_64'), ELF)
      write(join(r, 'export/linux/game.pck'), 'engine data')
      write(join(r, 'art/cover.svg'), SVG)
      write(
        join(r, MANIFEST_FILE),
        manifest('both', {
          entry: { web: 'index.html', 'linux-x64': 'game.x86_64' },
          build: { outputs: { web: 'export/web', 'linux-x64': 'export/linux' } },
          launch: { 'linux-x64': { args: ['--fullscreen'] } },
          art: { cover: 'art/cover.svg' }
        })
      )
    })
    const { status, output, index } = runCi(root)
    expect(status, output).toBe(0)
    const game = index.games.both
    expect(game.platforms).toEqual(['web', 'linux-x64'])
    expect(game.assets['linux-x64'].name).toBe(`both-linux-x64-${game.assets['linux-x64'].sha256.slice(0, 12)}.zip`)
    expect(game.assets.web.name).toBe(`both-web-${game.assets.web.sha256.slice(0, 12)}.zip`)
    const shipped = JSON.parse(zipFile(root, 'both-linux-x64.zip', MANIFEST_FILE))
    expect(shipped.entry).toEqual({ 'linux-x64': 'game.x86_64' })
    expect(shipped.launch['linux-x64'].args).toEqual(['--fullscreen'])
    expect(shipped.build).toBeUndefined()
    expect(zipList(root, 'both-linux-x64.zip')).toContain('__art/cover.png')
    // The run bit survives, so the launcher can start it.
    expect(execFileSync('unzip', ['-Z', distZip(root, 'both-linux-x64.zip'), 'game.x86_64'], { encoding: 'utf8' })).toMatch(/^-rwx/m)
    expect(JSON.parse(zipFile(root, 'both-web.zip', MANIFEST_FILE)).entry).toEqual({ web: 'index.html' })
  }, 150_000)

  it('packages a game with only a native build from its art, and refuses a file that is not a program', () => {
    const root = makeRepo((r) => {
      writeBin(join(r, 'games/native/bin/game'), ELF)
      write(join(r, 'games/native/art/cover.svg'), SVG)
      write(join(r, 'games/native/art/hero.svg'), SVG)
      write(join(r, 'games/native', MANIFEST_FILE), manifest('native', { entry: { 'linux-x64': 'game' }, build: { outputs: { 'linux-x64': 'bin' } }, art: { cover: 'art/cover.svg', hero: 'art/hero.svg' } }))
      write(join(r, 'games/notes/bin/game.exe'), 'just some text')
      write(join(r, 'games/notes/art/cover.svg'), SVG)
      write(join(r, 'games/notes/art/hero.svg'), SVG)
      write(join(r, 'games/notes', MANIFEST_FILE), manifest('notes', { entry: { 'windows-x64': 'game.exe' }, build: { outputs: { 'windows-x64': 'bin' } }, art: { cover: 'art/cover.svg', hero: 'art/hero.svg' } }))
      writeBin(join(r, 'games/noart/bin/game'), ELF)
      write(join(r, 'games/noart', MANIFEST_FILE), manifest('noart', { entry: { 'linux-x64': 'game' }, build: { outputs: { 'linux-x64': 'bin' } } }))
    })
    const { status, output, index } = runCi(root)
    expect(status).toBe(1)
    expect(index.games.native.error).toBeNull()
    expect(index.games.native.platforms).toEqual(['linux-x64'])
    expect(index.games.native.platform).toBeUndefined()
    expect(Object.keys(index.games.native.assets).sort()).toEqual(['banner', 'cover', 'hero', 'landscape', 'linux-x64'])
    expect(output).toMatch(/native[\s\S]*not played: only web builds are play-tested/)
    expect(index.games.notes.error.message).toMatch(/entry\.windows-x64 "game\.exe" isn't a Windows program/)
    expect(index.games.noart.error.message).toMatch(/a game with no web build needs art\.cover and art\.hero/)
  }, 150_000)

  it('judges a game by what it does inside the launcher, so its normal release may reach the internet or open a dialog', () => {
    const page = (guard) => `${DRAW}<script>
      if (${guard}) { fetch('https://stats.example.com/hit').catch(() => {}); alert('rate us') }
    </script>`
    const root = makeRepo((r) => {
      write(join(r, 'games/guarded/index.html'), page(`!window.${SLUG}`))
      write(join(r, 'games/guarded', MANIFEST_FILE), manifest('guarded'))
      write(join(r, 'games/always/index.html'), page('true'))
      write(join(r, 'games/always', MANIFEST_FILE), manifest('always'))
    })
    const { status, index } = runCi(root)
    expect(status).toBe(1)
    expect(index.games.guarded.error).toBeNull()
    expect(index.games.always.error.message).toMatch(/loads https:\/\/stats\.example\.com\/hit from the internet/)
    expect(index.games.always.error.message).toMatch(/opened a alert\(\) dialog/)
  }, 150_000)

  it("warns that the phone app blocks a web build's inline script and eval, and still passes it", () => {
    const root = makeRepo((r) => {
      write(join(r, 'games/inline/index.html'), `${DRAW}<script>eval('1 + 1')</script>`)
      write(join(r, 'games/inline', MANIFEST_FILE), manifest('inline'))
    })
    const { status, output } = runKit('check.mjs', root)
    expect(output).toMatch(/All 1 game\(s\) passed/)
    expect(status).toBe(0)
    expect(output).toMatch(/⚠ .*on phones the \w+ app blocks inline scripts .*move the code into a \.js file the page loads/)
    expect(output).toMatch(/⚠ .*on phones the \w+ app blocks eval\(\) and new Function\(\)/)
    // Said once per kind, however many times the game breaks it.
    expect(output.match(/blocks inline scripts/g)).toHaveLength(1)
  }, 150_000)

  it('says nothing about the phone app when the game loads its code from its own files', () => {
    const root = makeRepo((r) => {
      write(join(r, 'games/clean/index.html'), `<canvas id=c width=320 height=200></canvas><script src="game.js"></script>`)
      write(join(r, 'games/clean/game.js'), `const x = c.getContext('2d'); x.fillStyle = '#f80'; x.fillRect(20, 20, 120, 80)`)
      write(join(r, 'games/clean', MANIFEST_FILE), manifest('clean'))
    })
    const { status, output } = runKit('check.mjs', root)
    expect(status).toBe(0)
    expect(output).not.toMatch(/on phones the \w+ app blocks/)
  }, 150_000)

  it('serves the phone policy as report-only, on the game’s own pages only', async () => {
    const { serve } = await import('./server.mjs')
    const { phonePolicy } = await import('./config.mjs')
    const dir = mkdtempSync(join(tmpdir(), 'kit-serve-'))
    write(join(dir, 'index.html'), DRAW)
    write(join(dir, 'game.js'), '')
    const server = await serve({ '/': dir, '/__src/': dir }, {}, { policy: phonePolicy(['wss://relay.example']) })
    try {
      const page = await fetch(`${server.url}/index.html`)
      expect(page.headers.get('content-security-policy')).toBeNull()
      expect(page.headers.get('content-security-policy-report-only')).toMatch(/script-src 'self' 'wasm-unsafe-eval'; .*connect-src 'self' wss:\/\/relay\.example/)
      expect((await fetch(`${server.url}/game.js`)).headers.get('content-security-policy-report-only')).toBeNull()
      expect((await fetch(`${server.url}/__src/index.html`)).headers.get('content-security-policy-report-only')).toBeNull()
    } finally {
      await server.close()
    }
  })

  it('serves engine files with the types and encodings browsers need, isolated when the game asks', async () => {
    const { serve } = await import('./server.mjs')
    const dir = mkdtempSync(join(tmpdir(), 'kit-serve-'))
    write(join(dir, 'index.html'), DRAW)
    write(join(dir, 'game.wasm.br'), 'compressed')
    write(join(dir, 'game.data.gz'), 'compressed')
    write(join(dir, 'game.pck'), 'data')
    const plain = await serve({ '/': dir })
    const isolated = await serve({ '/': dir }, {}, { isolated: true })
    try {
      const wasm = await fetch(`${plain.url}/game.wasm.br`, { headers: { 'accept-encoding': 'identity' } })
      expect(wasm.headers.get('content-type')).toBe('application/wasm')
      expect(wasm.headers.get('content-encoding')).toBe('br')
      const data = await fetch(`${plain.url}/game.data.gz`, { headers: { 'accept-encoding': 'identity' } })
      expect(data.headers.get('content-encoding')).toBe('gzip')
      expect((await fetch(`${plain.url}/game.pck`)).headers.get('content-type')).toBe('application/octet-stream')
      expect((await fetch(`${plain.url}/index.html`)).headers.get('cross-origin-embedder-policy')).toBeNull()
      const html = await fetch(`${isolated.url}/index.html`)
      expect(html.headers.get('cross-origin-opener-policy')).toBe('same-origin')
      expect(html.headers.get('cross-origin-embedder-policy')).toBe('require-corp')
    } finally {
      await plain.close()
      await isolated.close()
    }
  })
})

describe('a game that plays from the repo\'s normal releases', () => {
  const ELF = Buffer.concat([Buffer.from([0x7f, 0x45, 0x4c, 0x46, 2, 1, 1, 0]), Buffer.alloc(56)])
  const bare = { id: 'star-drift', name: 'Star Drift', release: { 'linux-x64': 'StarDrift-*-linux.zip', web: 'StarDrift-web.zip' } }
  /** What the shared build's "Files from this repo's release" step leaves behind. */
  const fetched = (root, platform, files) => {
    for (const [name, contents] of Object.entries(files)) {
      const file = join(root, KIT_DIR, '.work/from-release/star-drift', platform, name)
      mkdirSync(dirname(file), { recursive: true })
      writeFileSync(file, contents)
    }
  }

  it('passes the check on a name and "release" alone, saying the files themselves are not checked', () => {
    const root = makeRepo((r) => {
      write(join(r, 'project.godot'), 'config_version=5')
      write(join(r, MANIFEST_FILE), bare)
    })
    const { status, output } = runKit('check.mjs', root)
    expect(status).toBe(0)
    expect(output).toMatch(/come from the repo's normal releases, so they aren't checked here/)
    expect(output).toMatch(new RegExp(`✓ ${MANIFEST_FILE.replace('.', '\\.')} is fine`))
    // What makes the game look better is suggested, never demanded.
    expect(output).toMatch(/⚠ .*add "genres"/)
    expect(output).not.toMatch(/✗/)
  })

  it('refuses "release" next to "build", and an entry with no release file', () => {
    const root = makeRepo((r) => write(join(r, MANIFEST_FILE), { ...bare, build: { command: 'make' }, entry: { 'windows-x64': 'Game.exe' } }))
    const { status, output } = runKit('check.mjs', root)
    expect(status).toBe(1)
    expect(output).toMatch(/"release" plays the game from the repo's normal releases, so there is nothing to build/)
    expect(output).toMatch(/entry\.windows-x64 has no file in "release"/)
  })

  it('reports a mistyped field alone, with the one it is closest to', () => {
    const root = makeRepo((r) => write(join(r, MANIFEST_FILE), { id: 'star-drift', name: 'Star Drift', relase: true }))
    const { status, output } = runKit('check.mjs', root)
    expect(status).toBe(1)
    expect(output).toMatch(/"relase" isn't a field\. Did you mean "release"\?/)
    expect(output.match(/✗/g)).toHaveLength(1)
    const platform = makeRepo((r) => write(join(r, MANIFEST_FILE), { ...bare, release: { linux: 'StarDrift-linux.zip' } }))
    expect(runKit('check.mjs', platform).output).toMatch(/release: "linux" isn't a field\. Did you mean "linux-x64"\?/)
  })

  it('refuses a path where a release file name belongs', () => {
    const root = makeRepo((r) => write(join(r, MANIFEST_FILE), { ...bare, release: { 'linux-x64': 'build/StarDrift-linux.zip' } }))
    const { status, output } = runKit('check.mjs', root)
    expect(status).toBe(1)
    expect(output).toMatch(/release\.linux-x64 "build\/StarDrift-linux\.zip" is a path\. Give the file's name as it appears in the release \(for example "StarDrift-linux\.zip"\)/)
  })

  it('leaves the published build alone on a push, and publishes nothing when there has never been one', () => {
    const root = makeRepo((r) => write(join(r, MANIFEST_FILE), bare))
    const { status, output, index } = runCi(root)
    expect(status).toBe(0)
    expect(output).toMatch(/Nothing to publish: the games here are packaged when a release is published/)
    expect(index).toBeNull()
  })

  it('packages the files of a published release, finding the program when no entry is named', () => {
    const root = makeRepo((r) => {
      write(join(r, 'art/cover.svg'), SVG)
      write(join(r, 'art/hero.svg'), SVG)
      write(join(r, MANIFEST_FILE), { ...bare, art: { cover: 'art/cover.svg', hero: 'art/hero.svg' } })
    })
    // The zip held one folder; the program sits beside its data file.
    fetched(root, 'linux-x64', { 'StarDrift/StarDrift.x86_64': ELF, 'StarDrift/StarDrift.pck': 'data' })
    fetched(root, 'web', { 'index.html': DRAW })
    const { status, output } = runKit('ci.mjs', root, [], { DRY_RUN: '1', EVENT_NAME: 'release', GITHUB_REF_NAME: 'v1.2.0', DEFAULT_BRANCH: 'main' })
    expect(output).toMatch(/Publishing to/)
    expect(status).toBe(0)
    const index = JSON.parse(readFileSync(join(root, KIT_DIR, '.work/release', INDEX_ASSET), 'utf8'))
    const game = index.games['star-drift']
    expect(game.platforms).toEqual(['web', 'linux-x64'])
    expect(game.version).toBe('v1.2.0')
    const shipped = JSON.parse(execFileSync('unzip', ['-p', distZip(root, 'star-drift-linux-x64.zip'), MANIFEST_FILE], { encoding: 'utf8' }))
    expect(shipped.entry).toEqual({ 'linux-x64': 'StarDrift.x86_64' })
    expect(shipped.release).toBeUndefined()
  }, 150_000)

  it('asks for an entry when a release zip holds more than one program', () => {
    const root = makeRepo((r) => {
      write(join(r, 'art/cover.svg'), SVG)
      write(join(r, 'art/hero.svg'), SVG)
      write(join(r, MANIFEST_FILE), { ...bare, art: { cover: 'art/cover.svg', hero: 'art/hero.svg' } })
    })
    fetched(root, 'linux-x64', { game: ELF, editor: ELF })
    const { status, output } = runKit('ci.mjs', root, [], { DRY_RUN: '1', EVENT_NAME: 'release', GITHUB_REF_NAME: 'v1', DEFAULT_BRANCH: 'main' })
    expect(status).toBe(1)
    expect(output).toMatch(/the linux-x64 zip from the release has no single obvious program in it: say which file starts the game with "entry"/)
  })

  it('matches release files the way the launcher does', async () => {
    const { releaseFilesFor } = await import('./release-files.mjs')
    const names = ['StarDrift-1.2.0-linux.zip', 'StarDrift-1.2.0-windows.zip', 'StarDrift-source.zip', 'notes.txt']
    expect(releaseFilesFor(true, names)).toEqual({ 'linux-x64': 'StarDrift-1.2.0-linux.zip', 'windows-x64': 'StarDrift-1.2.0-windows.zip' })
    expect(releaseFilesFor({ 'linux-x64': 'stardrift-*-LINUX.zip', web: 'nope.zip' }, names)).toEqual({ 'linux-x64': 'StarDrift-1.2.0-linux.zip' })
  })

  it('tells a repo with no manifest what to add, for an existing game as well as a new one', () => {
    const root = makeRepo((r) => write(join(r, 'project.godot'), 'config_version=5'))
    const { status, output } = runKit('check.mjs', root)
    expect(status).toBe(1)
    expect(output).toMatch(new RegExp(`There is no ${MANIFEST_FILE.replace('.', '\\.')} here`))
    expect(output).toMatch(/A game you already have \(any engine\)/)
  })
})

/** Width and height from a PNG's header (the IHDR chunk, bytes 16–24). */
const pngSize = (file) => {
  const bytes = readFileSync(file)
  return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) }
}

/** Width and height from a JPEG's frame header (the first SOF marker). */
const jpegSize = (file) => {
  const bytes = readFileSync(file)
  if (bytes.readUInt16BE(0) !== 0xffd8) return null
  for (let i = 2; i + 9 < bytes.length; i += 2 + bytes.readUInt16BE(i + 2)) {
    const marker = bytes[i + 1]
    if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) return { width: bytes.readUInt16BE(i + 7), height: bytes.readUInt16BE(i + 5) }
  }
  return null
}

/**
 * A solid-colour PNG, written by hand so the tests need no image package. `edges` paints a stripe
 * `edges.width` px wide down the left and right sides in `edges.color`.
 */
function solidPng(width, height, [r, g, b], edges = null) {
  const crcTable = Array.from({ length: 256 }, (_, n) => {
    let c = n
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    return c >>> 0
  })
  const crc = (buf) => {
    let c = 0xffffffff
    for (const byte of buf) c = crcTable[(c ^ byte) & 0xff] ^ (c >>> 8)
    return (c ^ 0xffffffff) >>> 0
  }
  const chunk = (type, data) => {
    const body = Buffer.concat([Buffer.from(type, 'ascii'), data])
    const out = Buffer.alloc(body.length + 8)
    out.writeUInt32BE(data.length, 0)
    body.copy(out, 4)
    out.writeUInt32BE(crc(body), body.length + 4)
    return out
  }
  const header = Buffer.alloc(13)
  header.writeUInt32BE(width, 0)
  header.writeUInt32BE(height, 4)
  header.set([8, 2, 0, 0, 0], 8) // 8-bit RGB
  const colourAt = (x) => (edges && (x < edges.width || x >= width - edges.width) ? edges.color : [r, g, b])
  const row = Buffer.concat([Buffer.from([0]), Buffer.from(Array.from({ length: width }, (_, x) => colourAt(x)).flat())])
  const pixels = deflateSync(Buffer.concat(Array.from({ length: height }, () => row)))
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', header), chunk('IDAT', pixels), chunk('IEND', Buffer.alloc(0))])
}

describe('art in every shape', () => {
  /** A hero drawn the old way, at a fixed 1920×450, solid red to its edges. */
  const OLD_HERO = `<svg xmlns="http://www.w3.org/2000/svg" width="1920" height="450" viewBox="0 0 1920 450"><rect width="1920" height="450" fill="#ff0000"/><circle cx="960" cy="200" r="150" fill="#fb4"/></svg>`
  const solidSvg = (fill) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect width="100" height="100" fill="${fill}"/></svg>`
  /** HTML art that lays itself out to the window it is given. */
  const HTML = `<!doctype html><style>html,body{margin:0;width:100vw;height:100vh;background:linear-gradient(#123,#fb4)}h1{font:700 10vh 'Chakra Petch';color:#fff}</style><h1>Art</h1>`
  /** Noise, which no PNG can squeeze: a hero over the size budget. */
  const NOISE = `<!doctype html><style>html,body{margin:0}</style><canvas id=c></canvas><script>
    c.width = innerWidth; c.height = innerHeight
    const x = c.getContext('2d'), img = x.createImageData(c.width, c.height)
    for (let i = 0; i < img.data.length; i++) img.data[i] = i % 4 === 3 ? 255 : Math.random() * 256
    x.putImageData(img, 0, 0)
  </script>`
  const games = {
    'svg-art': { files: { 'art/cover.svg': SVG, 'art/hero.svg': OLD_HERO }, art: { cover: 'art/cover.svg', hero: 'art/hero.svg' } },
    'html-art': { files: { 'art/cover.html': HTML, 'art/hero.html': HTML }, art: { cover: 'art/cover.html', hero: 'art/hero.html' } },
    'png-art': { files: { 'art/cover.png': solidPng(72, 50, [0, 0, 255]), 'art/hero.png': solidPng(192, 45, [0, 0, 255]) }, art: { cover: 'art/cover.png', hero: 'art/hero.png' } },
    'no-art': { files: {}, art: undefined },
    'own-shapes': {
      files: { 'art/cover.svg': SVG, 'art/hero.svg': solidSvg('#0000ff'), 'art/banner.svg': solidSvg('#00ff00'), 'art/landscape.png': solidPng(160, 90, [255, 255, 0]) },
      art: { cover: 'art/cover.svg', hero: 'art/hero.svg', banner: 'art/banner.svg', landscape: 'art/landscape.png' }
    },
    heavy: { files: { 'art/cover.svg': SVG, 'art/hero.html': NOISE }, art: { cover: 'art/cover.svg', hero: 'art/hero.html' } }
  }
  let root, run, browser
  const art = (id, shape) => join(root, KIT_DIR, `.work/out/${id}/__art/${shape}.png`)
  /** The colour of one pixel of a rendered PNG, as [r, g, b], read back in the browser. */
  const pixel = async (file, fx, fy) => {
    const page = await browser.newPage()
    try {
      return await page.evaluate(
        async ({ src, fx, fy }) => {
          const img = new Image()
          img.src = src
          await img.decode()
          const c = Object.assign(document.createElement('canvas'), { width: img.width, height: img.height })
          const x = c.getContext('2d')
          x.drawImage(img, 0, 0)
          return [...x.getImageData(Math.floor(fx * (img.width - 1)), Math.floor(fy * (img.height - 1)), 1, 1).data.slice(0, 3)]
        },
        { src: `data:image/png;base64,${readFileSync(file).toString('base64')}`, fx, fy }
      )
    } finally {
      await page.close()
    }
  }

  beforeAll(async () => {
    root = makeRepo((r) => {
      for (const [id, game] of Object.entries(games)) {
        write(join(r, 'games', id, 'index.html'), DRAW)
        for (const [file, contents] of Object.entries(game.files)) write(join(r, 'games', id, file), contents)
        write(join(r, 'games', id, MANIFEST_FILE), manifest(id, game.art ? { art: game.art } : {}))
      }
    })
    run = runCi(root)
    browser = await chromium.launch({ executablePath: process.env.KIT_BROWSER || undefined })
  }, 300_000)
  afterAll(async () => browser?.close())

  it('builds every game, whatever its art is drawn from', () => {
    expect(run.status, run.output).toBe(0)
    for (const id of Object.keys(games)) expect(run.index.games[id].error, id).toBeNull()
  })

  for (const [id, from] of [['svg-art', 'an SVG'], ['html-art', 'an HTML page'], ['png-art', 'a PNG'], ['no-art', 'the screenshot']]) {
    it(`renders every shape from ${from} at its exact size`, () => {
      for (const shape of ART_SHAPES) expect(pngSize(art(id, shape)), `${id} ${shape}`).toEqual(ART[shape])
    })
  }

  it('renders the hero at 3840×900, the banner at 3840×640 and the landscape at 1920×1080', () => {
    expect(ART).toEqual({ cover: { width: 720, height: 500 }, hero: { width: 3840, height: 900 }, banner: { width: 3840, height: 640 }, landscape: { width: 1920, height: 1080 } })
  })

  it('renders the banner and the landscape from the hero source, filling them to the edges', async () => {
    // The old 1920×450 hero is red to its edges: every corner of every shape made from it is red.
    for (const shape of ['hero', 'banner', 'landscape']) {
      for (const [fx, fy] of [[0, 0], [1, 1], [0, 1]]) expect(await pixel(art('svg-art', shape), fx, fy), `${shape} ${fx},${fy}`).toEqual([255, 0, 0])
    }
    for (const shape of ['hero', 'banner', 'landscape']) expect(await pixel(art('png-art', shape), 1, 1), shape).toEqual([0, 0, 255])
  })

  it('uses art.banner and art.landscape when the manifest names them', async () => {
    expect(await pixel(art('own-shapes', 'hero'), 0.5, 0.5)).toEqual([0, 0, 255])
    expect(await pixel(art('own-shapes', 'banner'), 0.5, 0.5)).toEqual([0, 255, 0])
    expect(await pixel(art('own-shapes', 'landscape'), 0.5, 0.5)).toEqual([255, 255, 0])
    expect(pngSize(art('own-shapes', 'banner'))).toEqual(ART.banner)
    expect(pngSize(art('own-shapes', 'landscape'))).toEqual(ART.landscape)
  })

  it('publishes every shape as <id>-<shape>.png, lists it in the index and points the shipped manifest at it', () => {
    const game = run.index.games['svg-art']
    expect(Object.keys(game.assets).sort()).toEqual(['banner', 'cover', 'hero', 'landscape', 'screenshot', 'web'])
    for (const shape of ART_SHAPES) {
      expect(game.assets[shape].name).toBe(`svg-art-${shape}.png`)
      expect(existsSync(join(root, KIT_DIR, '.work/dist', `svg-art-${shape}.png`)), shape).toBe(true)
    }
    const shipped = JSON.parse(execFileSync('unzip', ['-p', distZip(root, 'svg-art-web.zip'), MANIFEST_FILE], { encoding: 'utf8' }))
    expect(shipped.art).toEqual({ cover: '__art/cover.png', hero: '__art/hero.png', banner: '__art/banner.png', landscape: '__art/landscape.png', screenshots: ['__art/screenshot.png'] })
    const zipped = execFileSync('unzip', ['-Z1', distZip(root, 'svg-art-web.zip')], { encoding: 'utf8' })
    for (const shape of ART_SHAPES) expect(zipped).toContain(`__art/${shape}.png`)
  })

  it('warns, without failing, when an art picture is over 6 MB', () => {
    const section = (id) => run.output.split(`▶ ${id}`)[1]?.split('▶ ')[0] ?? ''
    expect(section('heavy')).toMatch(/⚠ __art\/hero\.png is \d+\.\d MB \(phones skip art over 8 MB\)/)
    expect(section('svg-art')).not.toMatch(/phones skip art/)
  })

  it('art-shots renders every shape from the files the manifest names, even with a screenshots list in it', () => {
    const repo = makeRepo((r) => {
      write(join(r, 'index.html'), DRAW)
      write(join(r, 'art/cover.svg'), SVG)
      write(join(r, 'art/hero.svg'), OLD_HERO)
      write(join(r, 'art/gallery.html'), HTML)
      write(join(r, MANIFEST_FILE), manifest('shots', { art: { cover: 'art/cover.svg', hero: 'art/hero.svg', screenshots: ['art/shot1.png'] } }))
    })
    const shot = runKit('art/shots.mjs', repo)
    expect(shot.status, shot.output).toBe(0)
    const dir = join(repo, KIT_DIR, '.work/out/shots/__shots')
    for (const shape of ART_SHAPES) expect(pngSize(join(dir, `${shape}.png`)), shape).toEqual(ART[shape])
    expect(pngSize(join(dir, 'cover-thumb.png'))).toEqual({ width: 216, height: 150 })
    expect(existsSync(join(dir, 'gallery.png'))).toBe(true)
    expect(shot.output).toMatch(/banner \(3840×640\): from art\/hero\.svg \(the hero\)/)
  }, 120_000)

  it('checks art.banner and art.landscape like the cover and hero', () => {
    const bad = makeRepo((r) => {
      write(join(r, 'index.html'), DRAW)
      write(join(r, 'art/banner.gif'), 'GIF89a')
      write(join(r, 'art/hero.svg'), SVG)
      write(join(r, MANIFEST_FILE), manifest('bad-art', { art: { hero: 'art/hero.svg', banner: 'art/banner.gif', landscape: 'art/missing.png' } }))
    })
    const checked = runKit('check.mjs', bad, [], { KIT_BROWSER: '/nonexistent/chromium' })
    expect(checked.status).toBe(1)
    expect(checked.output).toMatch(/art\.banner must be \.svg, \.html, \.png, \.jpg or \.webp/)
    expect(checked.output).toMatch(/art\.landscape "art\/missing\.png" doesn't exist/)

    const placeholder = makeRepo((r) => {
      write(join(r, 'index.html'), DRAW)
      write(join(r, 'art/landscape.svg'), SVG.replace('<rect', '<!-- PLACEHOLDER ART --><rect'))
      write(join(r, MANIFEST_FILE), manifest('placeholder-art', { art: { landscape: 'art/landscape.svg' } }))
    })
    const noted = runKit('check.mjs', placeholder, [], { KIT_BROWSER: '/nonexistent/chromium' })
    expect(noted.output).toMatch(/art\/landscape\.svg is still the placeholder/)
  })
})

describe("the game page's screenshots and clip", () => {
  /** A 16:9 picture, red with green stripes 60 px wide at its sides: the crop to 16:10 cuts them off. */
  const WIDE = solidPng(1600, 900, [255, 0, 0], { width: 60, color: [0, 255, 0] })
  let root, run, browser
  const shot = (n) => join(root, KIT_DIR, `.work/dist/media-shot-${n}.jpg`)
  /** The colour of one pixel of a rendered picture, as [r, g, b], read back in the browser. */
  const pixel = async (file, fx, fy) => {
    const page = await browser.newPage()
    try {
      const type = file.endsWith('.png') ? 'png' : 'jpeg'
      return await page.evaluate(
        async ({ src, fx, fy }) => {
          const img = new Image()
          img.src = src
          await img.decode()
          const c = Object.assign(document.createElement('canvas'), { width: img.width, height: img.height })
          const x = c.getContext('2d')
          x.drawImage(img, 0, 0)
          return [...x.getImageData(Math.floor(fx * (img.width - 1)), Math.floor(fy * (img.height - 1)), 1, 1).data.slice(0, 3)]
        },
        { src: `data:image/${type};base64,${readFileSync(file).toString('base64')}`, fx, fy }
      )
    } finally {
      await page.close()
    }
  }
  /** Near enough to a colour, for a JPEG. */
  const near = (got, want) => got.every((v, i) => Math.abs(v - want[i]) < 24)

  beforeAll(async () => {
    root = makeRepo((r) => {
      write(join(r, 'games/media/index.html'), DRAW)
      write(join(r, 'games/media/art/screenshots/fight.png'), solidPng(1920, 1200, [0, 0, 255]))
      write(join(r, 'games/media/art/wide.png'), WIDE)
      write(join(r, 'games/media/art/clip.webm'), Buffer.from('1a45dfa3', 'hex'))
      write(
        join(r, 'games/media', MANIFEST_FILE),
        manifest('media', {
          art: { screenshots: ['art/screenshots/fight.png', 'art/wide.png'], clip: 'art/clip.webm' },
          howToPlay: [{ action: 'Jump', gamepad: 'A', keyboard: 'Space' }],
          version: '1.4.0',
          whatsNew: { '1.4.0': ' Faster menus and a new map ', '1.3.0': 'A second map: Dockside' }
        })
      )
      write(join(r, 'games/plain/index.html'), DRAW)
      write(join(r, 'games/plain', MANIFEST_FILE), manifest('plain'))
    })
    // What's new comes from pushplay.json, never git: this merge's message must not reach players.
    execFileSync('git', ['-c', 'user.email=t@t', '-c', 'user.name=t', 'commit', '-q', '--allow-empty', '-m', 'Merge pull request #7 from owner/faster-menus', '-m', 'Refactor the menu code (menus.js)'], { cwd: root })
    // The build reads What's new from the commit it builds; on GitHub Actions GITHUB_SHA is the kit's own commit, not this repo's.
    const head = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim()
    run = runCi(root, { GITHUB_SHA: head })
    browser = await chromium.launch({ executablePath: process.env.KIT_BROWSER || undefined })
  }, 300_000)
  afterAll(async () => browser?.close())

  it('renders every screenshot as a 1920×1200 JPEG, whatever its size', () => {
    expect(run.status, run.output).toBe(0)
    expect(jpegSize(shot(1))).toEqual({ width: 1920, height: 1200 })
    expect(jpegSize(shot(2))).toEqual({ width: 1920, height: 1200 })
  })

  it('crops a 16:9 screenshot to 16:10 and says so', async () => {
    // The green stripes at the sides are cut off: the edges are the red middle.
    expect(near(await pixel(shot(2), 0, 0.5), [255, 0, 0]), 'left edge').toBe(true)
    expect(near(await pixel(shot(2), 1, 0.5), [255, 0, 0]), 'right edge').toBe(true)
    expect(run.output).toMatch(/⚠ art\.screenshots "art\/wide\.png" is 1600 × 900 \(16:9\); the build crops it to 16:10 \(1920 × 1200\)\. Take it again with \S+ screenshots to keep the edges/)
    expect(run.output).not.toMatch(/fight\.png" is/)
  })

  it('publishes the screenshots and the clip as release assets, with What\'s new for this version and How to play in the index', () => {
    const game = run.index.games.media
    expect(Object.keys(game.assets).sort()).toEqual(['banner', 'clip', 'cover', 'hero', 'landscape', 'screenshot', 'shot-1', 'shot-2', 'web'])
    expect(game.assets['shot-1'].name).toBe('media-shot-1.jpg')
    expect(game.assets['shot-2'].name).toBe('media-shot-2.jpg')
    expect(game.assets.clip.name).toBe('media-clip.webm')
    expect(readFileSync(join(root, KIT_DIR, '.work/dist/media-clip.webm'))).toEqual(Buffer.from('1a45dfa3', 'hex'))
    expect(game.notes).toBe('Faster menus and a new map')
    expect(game.howToPlay).toEqual([{ action: 'Jump', gamepad: 'A', keyboard: 'Space' }])
    // A game without them has none: no shot keys, no How to play and no What's new (git isn't read).
    expect(Object.keys(run.index.games.plain.assets)).not.toContain('shot-1')
    expect(run.index.games.plain.howToPlay).toBeUndefined()
    expect(run.index.games.plain.notes).toBeUndefined()
  })

  it("points the shipped manifest at the rendered screenshots and the clip, and keeps their sources out of the build", () => {
    const zip = distZip(root, 'media-web.zip')
    const shipped = JSON.parse(execFileSync('unzip', ['-p', zip, MANIFEST_FILE], { encoding: 'utf8' }))
    expect(shipped.art.screenshots).toEqual(['__art/shot-1.jpg', '__art/shot-2.jpg'])
    expect(shipped.art.clip).toBe('__art/clip.webm')
    const zipped = execFileSync('unzip', ['-Z1', zip], { encoding: 'utf8' }).split('\n')
    expect(zipped).toContain('__art/shot-1.jpg')
    expect(zipped).toContain('__art/clip.webm')
    expect(zipped).not.toContain('art/wide.png')
    expect(zipped).not.toContain('art/clip.webm')
    // Without screenshots of its own, a game ships the controller pass's, as before.
    const plain = JSON.parse(execFileSync('unzip', ['-p', distZip(root, 'plain-web.zip'), MANIFEST_FILE], { encoding: 'utf8' }))
    expect(plain.art.screenshots).toEqual(['__art/screenshot.png'])
    expect(plain.art.clip).toBeUndefined()
  })

  it('asks a web game with no screenshots for some before it is shared', () => {
    const section = run.output.split('▶ plain')[1]?.split('▶ ')[0] ?? ''
    expect(section).toMatch(/⚠ games\/plain\/pushplay\.json: add screenshots for the game's page: write the moments to show in art\/shots\.json and run \S+ screenshots/)
    expect(run.output.split('▶ media')[1]?.split('▶ ')[0]).not.toMatch(/add screenshots/)
  })

  it("asks for a What's new line for the game's version, and says when one reads like a note for developers", () => {
    const check = (extra) => {
      const repo = makeRepo((r) => {
        write(join(r, 'index.html'), DRAW)
        write(join(r, MANIFEST_FILE), manifest('news', { version: '1.4.0', ...extra }))
      })
      return runKit('check.mjs', repo, [], { KIT_BROWSER: '/nonexistent/chromium' }).output
    }
    expect(check({ whatsNew: { '1.3.0': 'A second map: Dockside' } })).toMatch(/⚠ pushplay\.json: add a What's new line for 1\.4\.0: "whatsNew": \{ "1\.4\.0": "…" \}, what a player will notice/)
    expect(check({ whatsNew: { '1.4.0': 'Play online screen in lobby-screen.js' } })).toMatch(/⚠ pushplay\.json: What's new for 1\.4\.0 reads like a note for developers \(it names a file \(lobby-screen\.js\)\)/)
    const good = check({ whatsNew: { '1.4.0': 'A shooting range to warm up in' } })
    expect(good).not.toMatch(/What's new line for|What's new for 1\.4\.0/)
  })

  it('refuses a ninth screenshot, a missing one, a clip that is not WebM and a clip that is too big', () => {
    const check = (art, files = {}) => {
      const repo = makeRepo((r) => {
        write(join(r, 'index.html'), DRAW)
        for (const [file, contents] of Object.entries(files)) write(join(r, file), contents)
        write(join(r, MANIFEST_FILE), manifest('bad-media', { art }))
      })
      return runKit('check.mjs', repo, [], { KIT_BROWSER: '/nonexistent/chromium' })
    }
    const nine = Array.from({ length: 9 }, (_, i) => `art/s${i}.png`)
    const many = check({ screenshots: nine }, Object.fromEntries(nine.map((f) => [f, solidPng(16, 10, [0, 0, 0])])))
    expect(many.status).toBe(1)
    expect(many.output).toMatch(/✗ .*art\.screenshots lists 9 pictures, and the game's page shows up to 8: keep your best 8/)
    expect(many.output).not.toMatch(/must NOT have more than 8 items/)

    const missing = check({ screenshots: ['art/screenshots/boss.png'] })
    expect(missing.status).toBe(1)
    expect(missing.output).toMatch(/art\.screenshots "art\/screenshots\/boss\.png" doesn't exist: run \S+ screenshots to take it/)

    const mp4 = check({ clip: 'art/clip.mp4' }, { 'art/clip.mp4': 'not a webm' })
    expect(mp4.status).toBe(1)
    expect(mp4.output).toMatch(/art\.clip "art\/clip\.mp4" must be a \.webm video/)

    const big = check({ clip: 'art/clip.webm' }, { 'art/clip.webm': Buffer.alloc(brand.media.clip.maxBytes + 1) })
    expect(big.status).toBe(1)
    expect(big.output).toMatch(/art\.clip "art\/clip\.webm" is 8\.0 MB, over the 8\.0 MB a clip may be/)
  })
})

describe('pushplay screenshots', () => {
  /** A game that turns green when A is pressed and moves its square with the left stick. */
  const PADDED = `<!doctype html><style>html,body{margin:0;overflow:hidden}canvas{display:block;width:100vw;height:100vh}</style>
<canvas id=c></canvas><script>
  c.width = innerWidth * devicePixelRatio; c.height = innerHeight * devicePixelRatio
  const x = c.getContext('2d'); let playing = false, px = 0
  ;(function frame() {
    const pad = navigator.getGamepads()[0]
    if (pad?.buttons[0].pressed) playing = true
    if (pad) px += pad.axes[0] * 20
    x.fillStyle = playing ? '#00ff00' : '#0000ff'; x.fillRect(0, 0, c.width, c.height)
    x.fillStyle = '#ffffff'; x.fillRect(px, 0, 50, 50)
    requestAnimationFrame(frame)
  })()
</script>`
  const SHOTS = [
    { name: 'title', steps: [{ wait: 200 }] },
    { name: 'playing', steps: [{ press: 'a' }, { stick: 'left', x: 1, y: 0, ms: 600 }, { snap: true }] }
  ]
  const game = (shots, extra = {}) =>
    makeRepo((r) => {
      write(join(r, 'index.html'), PADDED)
      if (shots) write(join(r, 'art/shots.json'), shots)
      write(join(r, MANIFEST_FILE), manifest('snapper', extra))
    })
  let browser
  beforeAll(async () => {
    browser = await chromium.launch({ executablePath: process.env.KIT_BROWSER || undefined })
  })
  afterAll(async () => browser?.close())
  const colour = async (file, fx, fy) => {
    const page = await browser.newPage()
    try {
      return await page.evaluate(
        async ({ src, fx, fy }) => {
          const img = new Image()
          img.src = src
          await img.decode()
          const c = Object.assign(document.createElement('canvas'), { width: img.width, height: img.height })
          c.getContext('2d').drawImage(img, 0, 0)
          return [...c.getContext('2d').getImageData(Math.floor(fx * (img.width - 1)), Math.floor(fy * (img.height - 1)), 1, 1).data.slice(0, 3)]
        },
        { src: `data:image/png;base64,${readFileSync(file).toString('base64')}`, fx, fy }
      )
    } finally {
      await page.close()
    }
  }

  it('plays the shot list and takes each screenshot at 1920×1200, then lists them in the manifest with --yes', async () => {
    const root = game(SHOTS)
    const { status, output } = runKit('art/screenshots.mjs', root, ['--yes'])
    expect(status, output).toBe(0)
    for (const name of ['title', 'playing']) expect(pngSize(join(root, `art/screenshots/${name}.png`)), name).toEqual({ width: 1920, height: 1200 })
    // The title before A; after A, the game is playing and the stick has moved the square.
    expect(await colour(join(root, 'art/screenshots/title.png'), 0.5, 0.5)).toEqual([0, 0, 255])
    expect(await colour(join(root, 'art/screenshots/playing.png'), 0.5, 0.5)).toEqual([0, 255, 0])
    expect(await colour(join(root, 'art/screenshots/playing.png'), 0, 0)).not.toEqual([255, 255, 255])
    const written = JSON.parse(readFileSync(join(root, MANIFEST_FILE), 'utf8'))
    expect(written.art.screenshots).toEqual(['art/screenshots/title.png', 'art/screenshots/playing.png'])
    expect(output).toMatch(/Listed them in pushplay\.json/)
    // And the build takes them as they are: no warning about their size or shape.
    const checked = runKit('check.mjs', root)
    expect(checked.status, checked.output).toBe(0)
    expect(checked.output).not.toMatch(/art\.screenshots/)
  }, 120_000)

  it('without --yes and nowhere to ask, prints what to add and leaves the manifest alone', () => {
    const root = game([SHOTS[0]])
    const { status, output } = runKit('art/screenshots.mjs', root)
    expect(status, output).toBe(0)
    expect(output).toMatch(/set this in pushplay\.json \(or run again with --yes\)/)
    expect(output).toMatch(/"art\/screenshots\/title\.png"/)
    expect(JSON.parse(readFileSync(join(root, MANIFEST_FILE), 'utf8')).art).toBeUndefined()
  }, 120_000)

  it('says what is wrong with a shot list before it plays anything', () => {
    const nine = Array.from({ length: 9 }, (_, i) => ({ name: `s${i}` }))
    const cases = [
      [[{ name: 'a', steps: [{ jump: true }] }], /✗ art\/shots\.json: "a", step 1: unknown step "jump"\. Steps are "press", "hold", "stick", "key", "wait", "snap", "roll"/],
      [[{ steps: [{ wait: 100 }] }], /✗ art\/shots\.json: shot 1 has no "name"/],
      [[{ name: 'a', steps: [{ press: 'z' }] }], /"z" isn't a controller button/],
      [[{ name: 'a', steps: [{ hold: 'rt' }] }], /"hold" needs "ms"/],
      [nine, /has 9 screenshots, and the game's page shows up to 8/],
      [[{ name: 'clip', record: 20000 }], /"record" is how long the clip runs in ms, up to 15000/]
    ]
    for (const [shots, message] of cases) {
      const { status, output } = runKit('art/screenshots.mjs', game(shots))
      expect(status, output).toBe(1)
      expect(output).toMatch(message)
    }
    const none = runKit('art/screenshots.mjs', game(null))
    expect(none.status).toBe(1)
    expect(none.output).toMatch(/There is no art\/shots\.json yet/)
  })

  // Recording needs Playwright's video encoder (ffmpeg), which `playwright install chromium` fetches.
  const encoder = (() => {
    const { browsers } = JSON.parse(readFileSync(join(SRC, '../node_modules/playwright-core/browsers.json'), 'utf8'))
    const revision = browsers.find((b) => b.name === 'ffmpeg')?.revision
    const home = process.env.PLAYWRIGHT_BROWSERS_PATH || join(process.env.HOME ?? '', '.cache/ms-playwright')
    return existsSync(join(home, `ffmpeg-${revision}`))
  })()
  it.skipIf(!encoder)('records the clip from the entry with "record" and lists it as art.clip', () => {
    const root = game([{ name: 'clip', record: 1500, steps: [{ press: 'a' }, { roll: true }, { stick: 'left', x: 1, y: 0, ms: 500 }] }])
    const { status, output } = runKit('art/screenshots.mjs', root, ['--yes'])
    expect(status, output).toBe(0)
    const clip = readFileSync(join(root, 'art/clip.webm'))
    expect(clip.subarray(0, 4).toString('hex')).toBe('1a45dfa3')
    expect(JSON.parse(readFileSync(join(root, MANIFEST_FILE), 'utf8')).art).toEqual({ clip: 'art/clip.webm' })
  }, 120_000)
})

describe('a brand-new game', () => {
  it('passes the check untouched and is published, with what is left to do before sharing it', () => {
    const root = makeRepo(() => {})
    expect(runKit('new-game.mjs', root, ['fresh-game']).status).toBe(0)
    const checked = runKit('check.mjs', root)
    expect(checked.output).not.toMatch(/✗/)
    expect(checked.output).toMatch(/⚠ .*add a "description"/)
    expect(checked.output).toMatch(/⚠ .*is still the placeholder/)
    expect(checked.output).toMatch(/Before you share it, give it a description, your own cover, your own banner, genres and screenshots\./)
    expect(checked.status).toBe(0)
    const { status, index } = runCi(root)
    expect(status).toBe(0)
    expect(index.games['fresh-game'].error).toBeNull()
    expect(Object.keys(index.games['fresh-game'].assets)).toContain('web')
  }, 150_000)

  it('still fails without "inputs", which the check plays it by', () => {
    const root = makeRepo((r) => {
      write(join(r, 'index.html'), DRAW)
      write(join(r, MANIFEST_FILE), manifest('no-inputs', { inputs: undefined }))
    })
    const { status, output } = runKit('check.mjs', root)
    expect(status).toBe(1)
    expect(output).toMatch(/✗ .*add "inputs"/)
  })
})

describe('the template repo', () => {
  it('is what new-game makes in an empty folder plus a README, filled in enough to pass the check as it is', () => {
    const out = join(mkdtempSync(join(tmpdir(), 'kit-template-')), 'repo')
    const made = spawnSync('node', [join(SRC, 'template.mjs'), out], { encoding: 'utf8' })
    expect(made.stdout + made.stderr).toMatch(/Wrote the template repo/)
    const fresh = makeRepo(() => {})
    expect(runKit('new-game.mjs', fresh, ['my-game', '--name', 'My Game']).status).toBe(0)
    const list = (root) => execFileSync('git', ['ls-files', '--others', '--exclude-standard'], { cwd: root, encoding: 'utf8' }).trim().split('\n').sort()
    execFileSync('git', ['init', '-q'], { cwd: out })
    expect(list(out)).toEqual([...list(fresh), 'README.md'].sort())
    // Only the manifest differs: the template's starter has a description and a tag.
    for (const file of list(fresh).filter((f) => f !== MANIFEST_FILE)) expect(readFileSync(join(out, file), 'utf8'), file).toBe(readFileSync(join(fresh, file), 'utf8'))
    const checked = runKit('check.mjs', out)
    expect(checked.output).toMatch(/All 1 game\(s\) passed/)
    expect(checked.output).toMatch(/Before you share it, give it your own cover, your own banner and screenshots\./)
    expect(checked.status).toBe(0)
    const readme = readFileSync(join(out, 'README.md'), 'utf8')
    expect(readme).toMatch(/Add game → Connect GitHub/)
    expect(readme).not.toMatch(/AGENTS\.md|plugin install|skill/i)
  }, 150_000)

  it('refuses to write over a folder that already has files', () => {
    const out = mkdtempSync(join(tmpdir(), 'kit-template-'))
    writeFileSync(join(out, 'notes.txt'), 'mine')
    const made = spawnSync('node', [join(SRC, 'template.mjs'), out], { encoding: 'utf8' })
    expect(made.status).toBe(1)
    expect(made.stdout).toMatch(/isn't empty/)
  })
})

describe('release channels', () => {
  it('publishes the default branch to the stable release and `beta` to the beta release', () => {
    expect(releaseTagFor('main', 'main')).toBe(RELEASE_TAG)
    expect(releaseTagFor('beta', 'main')).toBe(BETA_RELEASE_TAG)
    expect(releaseTagFor('feature/x', 'main')).toBeNull()
    // A repo whose default branch is called beta: that's still the stable channel.
    expect(releaseTagFor('beta', 'beta')).toBe(RELEASE_TAG)
    expect(BETA_RELEASE_TAG).not.toBe(RELEASE_TAG)
  })

  it('publishes a branch a channel in the manifest names to its own release, and nothing else', () => {
    expect(releaseTagFor('next', 'main', ['next'])).toBe(`${brand.slug}-next`)
    expect(releaseTagFor('feature/Night_Tracks', 'main', ['feature/Night_Tracks'])).toBe(`${brand.slug}-feature-night-tracks`)
    expect(releaseTagFor('next', 'main', [])).toBeNull()
    // A branch whose release would be the stable one's stays check-only.
    expect(releaseTagFor(RELEASE_TAG.slice(brand.slug.length + 1), 'main', [RELEASE_TAG.slice(brand.slug.length + 1)])).toBeNull()
    expect(branchReleaseTag('beta')).toBe(BETA_RELEASE_TAG)
  })

  it('reads the branches channels name from every manifest in the repo', () => {
    const root = makeRepo((r) => {
      write(join(r, 'games/comet', MANIFEST_FILE), { id: 'comet', name: 'Comet', entry: { web: 'index.html' }, channels: [{ id: 'next', name: 'Next', branch: 'next' }, { id: 'beta', name: 'Beta', prerelease: true }] })
      write(join(r, 'games/rally', MANIFEST_FILE), { id: 'rally', name: 'Rally', entry: { web: 'index.html' }, channels: [{ id: 'nightly', name: 'Nightly', branch: 'nightly' }] })
      write(join(r, 'games/broken', MANIFEST_FILE), '{ not json')
    })
    expect(channelBranches(root).sort()).toEqual(['next', 'nightly'])
  })

  it('the publish stage picks the release by branch (dry run)', () => {
    const publish = (branch) => {
      const root = makeRepo(() => {})
      write(join(root, KIT_DIR, '.work/dist/build-results.json'), { sha: 'a'.repeat(40), branch, buildNumber: 1, runUrl: null, games: [] })
      return runKit('ci.mjs', root, [], { DRY_RUN: '1', STAGE: 'publish', DEFAULT_BRANCH: 'main' })
    }
    const stable = publish('main')
    expect(stable.status, stable.output).toBe(0)
    expect(stable.output).toContain(`Publishing to ${RELEASE_TAG}`)
    const beta = publish('beta')
    expect(beta.status, beta.output).toBe(0)
    expect(beta.output).toContain(`Publishing to ${BETA_RELEASE_TAG}`)
    const other = publish('feature-x')
    expect(other.status, other.output).toBe(0)
    expect(other.output).toMatch(/only builds and checks; nothing published/)
  })

  it('the publish stage uses the release the build stage chose for a channel branch (dry run)', () => {
    const root = makeRepo(() => {})
    write(join(root, KIT_DIR, '.work/dist/build-results.json'), { sha: 'a'.repeat(40), branch: 'next', releaseTag: `${brand.slug}-next`, buildNumber: 1, runUrl: null, games: [] })
    const next = runKit('ci.mjs', root, [], { DRY_RUN: '1', STAGE: 'publish', DEFAULT_BRANCH: 'main' })
    expect(next.status, next.output).toBe(0)
    expect(next.output).toContain(`Publishing to ${brand.slug}-next`)
  })

  it('the workflow publishes from the default branch and the branches the build reports, one queue per release', () => {
    const workflow = buildWorkflow()
    expect(workflow).not.toMatch(/\{\{[A-Z_]+\}\}/)
    expect(workflow).toContain('workflow_call')
    expect(workflow).toMatch(/uses: actions\/checkout@[0-9a-f]{40}/)
    expect(workflow).toContain('persist-credentials: false')
    expect(workflow).toContain('id-token: write')
    expect(workflow).toContain('release-tag: ${{ steps.build.outputs.release-tag }}')
    expect(workflow).toContain("(github.event_name != 'release' && needs.build.outputs.release-tag != '')")
    expect(workflow).toContain("github.ref == format('refs/heads/{0}', github.event.repository.default_branch)")
    expect(workflow).toMatch(/group: \S+-publish-\$\{\{ \(github\.event_name == 'release' \|\| github\.ref_name == github\.event\.repository\.default_branch\) && 'latest' \|\| github\.ref_name \}\}/)
    expect(workflow).toContain(BETA_RELEASE_TAG)
  })
})

// Last in this file on purpose: two of these measure frame rates, and by now the other test files
// (which run beside this one) have finished and the machine is quiet.
describe('the TV pass in the check and the build', () => {
  /** Work worth `ms` of this machine's unslowed CPU on every frame of play, added to a starter game. */
  const heavier = (code, ms) => code.replace('function play(dt) {', `${WORK}\nfunction play(dt) {\n  work(${ms})`)

  it('a light 2D game on the runtime files earns the TV label, a deliberately heavy one fails on frame time, and both are still published', () => {
    const root = makeRepo((r) => mkdirSync(join(r, 'games')))
    for (const id of ['light', 'heavy']) {
      expect(runKit('new-game.mjs', root, [id]).status).toBe(0)
      const dir = join(root, 'games', id)
      const m = JSON.parse(readFileSync(join(dir, MANIFEST_FILE), 'utf8'))
      write(join(dir, MANIFEST_FILE), { ...m, description: 'Collect orbs before the clock runs out.', tags: ['arcade'], art: { ...m.art, screenshots: [SHOT_FILE] } })
      write(join(dir, 'art/cover.svg'), SVG)
      write(join(dir, 'art/hero.svg'), SVG)
      write(join(dir, SHOT_FILE), solidPng(1920, 1200, [0, 0, 255]))
    }
    // The same starter doing 25 ms of work a frame: fine for every required pass on this machine
    // (40 frames a second), 100 ms a frame once the TV pass slows the CPU 4×.
    const game = join(root, 'games/heavy/game.js')
    const code = readFileSync(game, 'utf8')
    expect(heavier(code, 25)).not.toBe(code)
    write(game, heavier(code, 25))

    const { status, output, index } = runCi(root, WITH_TV)
    // Failing the TV pass fails nothing: both games build and are published.
    expect(status, output).toBe(0)
    expect(output).not.toMatch(/[✗⚠]/)
    expect(index.games.light).toMatchObject({ error: null, passes: { tv: 'pass' }, phonePads: false, motion: false })
    expect(index.games.heavy).toMatchObject({ error: null, passes: { tv: 'fail' }, phonePads: false, motion: false })
    expect(Object.keys(index.games.heavy.assets)).toContain('web')
    const section = (id) => output.split(`▶ ${id}`)[1]?.split('▶ ')[0] ?? ''
    expect(section('light')).toMatch(/TV label: earned\. Frame time with the CPU slowed 4×: median \d+(\.\d)? ms, 95th percentile \d+(\.\d)? ms \(\d+ drawn frames a second over 18 s of play\)/)
    expect(section('heavy')).toMatch(/TV label: not earned\. The game still passes and is published/)
    expect(section('heavy')).toMatch(/- it runs too slowly for a TV: with the CPU slowed 4×.*it averaged \d+ drawn frames a second over 18 s of play, and the app calls a game slow under 24/)
    expect(section('heavy')).toMatch(/Frame time with the CPU slowed 4×: median \d+(\.\d)? ms, 95th percentile \d+(\.\d)? ms/)
    expect(section('heavy')).not.toMatch(/bars|too small|Back on the remote|runtime files are from before/)
    // Between the build and publish stages: the result, the frame times and whether they were judged
    // (a 2D game's are; a WebGL game's are reported only), and the lines that were printed.
    const results = JSON.parse(readFileSync(join(root, KIT_DIR, '.work/dist/build-results.json'), 'utf8'))
    const tv = Object.fromEntries(results.games.map((g) => [g.id, g.tv]))
    expect(tv.light).toMatchObject({ result: 'pass', frames: { judged: true, throttle: 4, on: 'playing' } })
    expect(tv.heavy).toMatchObject({ result: 'fail', frames: { judged: true } })
    expect(tv.heavy.frames.fps).toBeLessThan(24)
    expect(tv.heavy.lines.join('\n')).toMatch(/it runs too slowly for a TV/)
    expect(output).not.toMatch(/not judged/)
  }, 240_000)

  it('the check says why a game did not earn the TV label, and still passes it', () => {
    const root = makeRepo((r) => {
      // Played with a keyboard only: fine for the launcher on a desktop, nothing a TV has.
      write(join(r, 'games/desk/index.html'), fixtureGame())
      write(join(r, 'games/desk', MANIFEST_FILE), manifest('desk', { inputs: ['keyboard'] }))
      // On runtime files from before the device hint.
      write(join(r, 'games/behind/index.html'), fixtureGame())
      write(join(r, 'games/behind/fit.js'), `${RUNTIME_HEADER}20 — an old kit's runtime file\nexport const fitCanvas = () => {}`)
      write(join(r, 'games/behind', MANIFEST_FILE), manifest('behind', { inputs: ['gamepad', 'keyboard'] }))
    })
    const { status, output } = runKit('check.mjs', root, [], WITH_TV)
    expect(status, output).toBe(0)
    expect(output).not.toMatch(/✗/)
    expect(output).toMatch(/All 2 game\(s\) passed\./)
    const section = (id) => output.split(`▶ ${id}`)[1]?.split('▶ ')[0] ?? ''
    expect(section('desk')).toMatch(/✓ playable/)
    expect(section('desk')).toMatch(/TV label: not earned\. The game still passes and is published; it just isn't listed for TVs\. Why:\n\s+- it doesn't play with what a TV has: "inputs" has no "gamepad"/)
    expect(section('behind')).toMatch(/- its runtime files are from before kit v26: fit\.js \(kit v20\)\..* update-runtime/)
    expect(section('behind')).toMatch(/Frame time with the CPU slowed 4×: median/)
  }, 150_000)

  it('a build that leaves the TV pass out says skipped, and publishes into an index from an older kit whose games read as skipped too', () => {
    const root = makeRepo((r) => {
      write(join(r, 'games/swing/index.html'), DRAW)
      write(join(r, 'games/swing/motion.js'), `${RUNTIME_HEADER}23 — shared runtime file\nexport const createMotion = () => {}`)
      write(join(r, 'games/swing', MANIFEST_FILE), manifest('swing'))
      // What kit v26 published: no passes, phonePads or motion. This push breaks the game (its
      // manifest lost "inputs"), so that entry is kept.
      write(join(r, 'games/veteran/index.html'), DRAW)
      write(join(r, 'games/veteran', MANIFEST_FILE), manifest('veteran', { inputs: undefined }))
      const old = { id: 'veteran', name: 'veteran', inputs: ['gamepad'], party: false, phone: null, platforms: ['web'], assets: {}, error: null }
      write(join(r, KIT_DIR, '.work/release', INDEX_ASSET), { version: 1, games: { veteran: old }, repo: 'local/dry-run', layout: 'collection', kit: 26, updatedAt: '2026-11-01T00:00:00.000Z' })
    })
    const summary = join(root, KIT_DIR, 'summary.md')
    write(summary, '')
    const { status, output, index } = runCi(root, { GITHUB_STEP_SUMMARY: summary })
    expect(status, output).toBe(1)
    expect(index.kit).toBe(KIT_VERSION)
    expect(index.games.swing).toMatchObject({ error: null, passes: { tv: 'skipped' }, phonePads: false, motion: true })
    // The workflow run's summary page says what the TV pass said, next to the game's notes.
    expect(readFileSync(summary, 'utf8')).toMatch(/\| swing \| ✅ .*TV label: not checked \(KIT_SKIP_TV is set\)\./)
    expect(tvPassOf(index.games.swing)).toBe('skipped')
    expect(output).toMatch(/swing[\s\S]*TV label: not checked \(KIT_SKIP_TV is set\)\./)
    // The older entry is kept as it was (with this push's error), and reads as skipped.
    expect(index.games.veteran.error.message).toMatch(/add "inputs"/)
    expect(index.games.veteran).not.toHaveProperty('passes')
    expect(tvPassOf(index.games.veteran)).toBe('skipped')
  }, 120_000)
})
