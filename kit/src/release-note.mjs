// What's new for a build: one line from the message of the commit it was built from.
// A merge from GitHub's button reads "Merge pull request #15 from owner/branch" with the pull
// request's title on its third line, so the title is the note. A squash merge ends its subject in
// " (#12)", which players don't need. A plain "Merge branch …" says nothing, so it gives no note.

const PR_MERGE = /^Merge pull request #\d+ from \S+$/
const BRANCH_MERGE = /^Merge (remote-tracking )?branch(es)? /
const SQUASH_SUFFIX = /\s+\(#\d+\)$/
const MAX = 500

/** The line for What's new from a full commit message, or '' when it has nothing to say. */
export function releaseNote(message) {
  const lines = String(message ?? '')
    .split(/\r?\n/)
    .map((line) => line.trim())
  const subject = lines[0] ?? ''
  if (PR_MERGE.test(subject)) return (lines.slice(1).find(Boolean) ?? '').replace(SQUASH_SUFFIX, '').slice(0, MAX)
  if (BRANCH_MERGE.test(subject)) return ''
  return subject.replace(SQUASH_SUFFIX, '').slice(0, MAX)
}
