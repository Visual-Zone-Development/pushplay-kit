import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { moveTag } from './move-build-tag.mjs'

/** A clone with three commits on main, and the remote it pushes to. */
function repo(t) {
  const root = mkdtempSync(join(tmpdir(), 'move-tag-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  const cwd = join(root, 'work')
  execFileSync('git', ['init', '-q', '--bare', join(root, 'remote.git')])
  execFileSync('git', ['init', '-q', '-b', 'main', cwd])
  const git = (...args) => execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim()
  git('remote', 'add', 'origin', join(root, 'remote.git'))
  const commits = ['one', 'two', 'three'].map((m) => {
    git('-c', 'user.name=t', '-c', 'user.email=t@example.com', '-c', 'commit.gpgsign=false', 'commit', '-q', '--allow-empty', '-m', m)
    return git('rev-parse', 'HEAD')
  })
  git('push', '-q', 'origin', 'main')
  return { cwd, commits, put: (c) => git('push', '-q', '-f', 'origin', `${c}:refs/tags/v1`), at: () => git('ls-remote', 'origin', 'refs/tags/v1').split(/\s/)[0] }
}

test('creates the tag when there is none, then moves it forward', (t) => {
  const { cwd, commits, at } = repo(t)
  assert.equal(moveTag('v1', commits[0], { cwd }), 'moved')
  assert.equal(moveTag('v1', commits[2], { cwd }), 'moved')
  assert.equal(at(), commits[2])
})

test('a run for an older commit that finishes late leaves the tag alone', (t) => {
  const { cwd, commits, put, at } = repo(t)
  put(commits[2])
  assert.equal(moveTag('v1', commits[1], { cwd }), 'kept')
  assert.equal(at(), commits[2])
})

test('the newest commit still gets the tag when an older run moves it first', (t) => {
  const { cwd, commits, put, at } = repo(t)
  put(commits[0])
  assert.equal(moveTag('v1', commits[2], { cwd, beforePush: (i) => i === 0 && put(commits[1]) }), 'moved')
  assert.equal(at(), commits[2])
})

test('an older commit gives way when a newer run moves the tag first', (t) => {
  const { cwd, commits, put, at } = repo(t)
  put(commits[0])
  assert.equal(moveTag('v1', commits[1], { cwd, beforePush: (i) => i === 0 && put(commits[2]) }), 'kept')
  assert.equal(at(), commits[2])
})
