// Moves the tag every game repo builds with to a tested commit on main, never backwards. Runs on
// main can finish out of order: a run for an older commit leaves the tag alone, and a run that
// loses a race to another looks again.
//   node scripts/move-build-tag.mjs <tag> <commit>      (needs the full history)
import { execFileSync, spawnSync } from 'node:child_process'
import { pathToFileURL } from 'node:url'

const TRIES = 5

/** Returns 'moved', or 'kept' when the tag is already on this commit or a later one. `beforePush` is for the tests. */
export function moveTag(tag, commit, { cwd = process.cwd(), beforePush = () => {} } = {}) {
  const git = (...args) => execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim()
  const ref = `refs/tags/${tag}`
  let error = ''
  for (let i = 0; i < TRIES; i++) {
    const current = git('ls-remote', 'origin', ref).split(/\s/)[0]
    if (current) {
      git('fetch', '--quiet', '--no-tags', 'origin', ref)
      const ancestor = spawnSync('git', ['merge-base', '--is-ancestor', commit, 'FETCH_HEAD'], { cwd, encoding: 'utf8' })
      if (ancestor.status === 0) return 'kept'
      if (ancestor.status !== 1) throw new Error(`could not compare ${commit} with ${tag}: ${ancestor.stderr}`)
    }
    beforePush(i)
    // Only if the tag is still where it was read (an empty value: only if it still doesn't exist).
    const push = spawnSync('git', ['push', `--force-with-lease=${ref}:${current}`, 'origin', `${commit}:${ref}`], { cwd, encoding: 'utf8' })
    if (push.status === 0) return 'moved'
    error = push.stderr
  }
  throw new Error(`could not move ${tag} after ${TRIES} tries: ${error}`)
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [tag, commit] = process.argv.slice(2)
  if (!tag || !commit) throw new Error('usage: node scripts/move-build-tag.mjs <tag> <commit>')
  console.log(moveTag(tag, commit) === 'moved' ? `${tag} moved to ${commit}` : `${tag} is already on ${commit} or a later commit: left alone`)
}
