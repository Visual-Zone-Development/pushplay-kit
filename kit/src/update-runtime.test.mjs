// update-runtime's arguments: --help and unknown flags change nothing, and game ids limit it to those games.
import { execFileSync, spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { MANIFEST_FILE, RUNTIME_HEADER } from './config.mjs'
import { kitTree } from './kit.mjs'

const SRC = import.meta.dirname
const OLD_INPUT = `${RUNTIME_HEADER}1 — old\nexport const input = {}`
const OLD_MENU = `${RUNTIME_HEADER}1 — old\nexport const createMenu = () => {}`

const write = (file, text) => {
  mkdirSync(dirname(file), { recursive: true })
  writeFileSync(file, text)
}
const git = (root, ...args) => execFileSync('git', ['-c', 'user.email=t@t', '-c', 'user.name=t', ...args], { cwd: root, encoding: 'utf8' })

/** A committed workshop repo with two games, a and b, both on an old kit's runtime files. */
function twoGames() {
  const root = mkdtempSync(join(tmpdir(), 'kit-update-runtime-'))
  for (const id of ['a', 'b']) {
    write(join(root, `games/${id}/game.js`), 'import { input } from "./input.js"')
    write(join(root, `games/${id}/input.js`), OLD_INPUT)
    write(join(root, `games/${id}/menu.js`), OLD_MENU)
    write(join(root, `games/${id}`, MANIFEST_FILE), JSON.stringify({ id, name: id.toUpperCase(), version: '1.0.0', entry: 'index.html' }))
  }
  git(root, 'init', '-q', '-b', 'main')
  git(root, 'add', '-A')
  git(root, 'commit', '-q', '-m', 'two games')
  return root
}

const run = (root, ...args) => {
  const result = spawnSync('node', [join(SRC, 'update-runtime.mjs'), ...args], { cwd: root, encoding: 'utf8', env: { ...process.env, KIT_REPO_ROOT: root } })
  return { status: result.status, output: result.stdout + result.stderr }
}
const changes = (root) => git(root, 'status', '--porcelain', '--untracked-files=all')
const fresh = (file) => kitTree()[`templates/shared/${file}`]

describe('update-runtime', () => {
  it('prints its usage and the games it would touch for --help and -h, and changes nothing', () => {
    const root = twoGames()
    for (const flag of ['--help', '-h']) {
      const { status, output } = run(root, flag)
      expect(status, output).toBe(0)
      expect(output).toMatch(/Usage: .*update-runtime \[<id> \.\.\.\]/)
      expect(output).toMatch(/Games here built on the runtime: a, b/)
    }
    // Even next to a game id, --help only prints.
    expect(run(root, 'a', '--help').status).toBe(0)
    expect(changes(root)).toBe('')
  })

  it('refuses an unknown option and changes nothing', () => {
    const root = twoGames()
    const { status, output } = run(root, '--nope')
    expect(status).not.toBe(0)
    expect(output).toMatch(/Unknown option\(s\): --nope\. Nothing was changed/)
    expect(changes(root)).toBe('')
  })

  it("updates only the named game, leaving the other's files byte for byte as they were", () => {
    const root = twoGames()
    const { status, output } = run(root, 'a')
    expect(status, output).toBe(0)
    expect(readFileSync(join(root, 'games/a/input.js'), 'utf8')).toBe(fresh('input.js'))
    expect(readFileSync(join(root, 'games/a/menu.js'), 'utf8')).toBe(fresh('menu.js'))
    expect(readFileSync(join(root, 'games/b/input.js'), 'utf8')).toBe(OLD_INPUT)
    expect(readFileSync(join(root, 'games/b/menu.js'), 'utf8')).toBe(OLD_MENU)
    expect(changes(root).split('\n').filter(Boolean).every((line) => line.includes('games/a/'))).toBe(true)
    expect(output).toMatch(/Runtime files \(a\) are now those of kit/)
  })

  it('refuses an id that is not a game here, lists the games, and changes nothing', () => {
    const root = twoGames()
    const { status, output } = run(root, 'a', 'zzz')
    expect(status).not.toBe(0)
    expect(output).toMatch(/Unknown game\(s\): zzz\. Games: a, b/)
    expect(changes(root)).toBe('')
  })

  it('updates every game when given no id, and says which', () => {
    const root = twoGames()
    const { status, output } = run(root)
    expect(status, output).toBe(0)
    for (const id of ['a', 'b']) expect(readFileSync(join(root, `games/${id}/input.js`), 'utf8')).toBe(fresh('input.js'))
    expect(output).toMatch(/Runtime files \(a, b\) are now those of kit/)
  })
})
