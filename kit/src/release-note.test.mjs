import { describe, expect, it } from 'vitest'
import { releaseNote } from './release-note.mjs'

describe("What's new from a commit message", () => {
  it('uses the subject of a plain commit', () => {
    expect(releaseNote('Faster menus and a new map\n\nLonger body that players never see.')).toBe('Faster menus and a new map')
  })

  it("uses the pull request's title for a merge from GitHub's button", () => {
    expect(releaseNote('Merge pull request #15 from Visual-Zone-Development/claude/some-branch\n\nAdd screenshots and How to play\n')).toBe('Add screenshots and How to play')
  })

  it('gives no note for a pull request merge without a title', () => {
    expect(releaseNote('Merge pull request #15 from owner/branch\n')).toBe('')
  })

  it('gives no note for a branch merge', () => {
    expect(releaseNote("Merge branch 'main' into feature")).toBe('')
    expect(releaseNote("Merge remote-tracking branch 'origin/main'")).toBe('')
  })

  it("drops a squash merge's pull request number", () => {
    expect(releaseNote('Bots throw fewer grenades into walls (#12)')).toBe('Bots throw fewer grenades into walls')
  })

  it('keeps a note to 500 characters', () => {
    expect(releaseNote('x'.repeat(600))).toHaveLength(500)
  })

  it('gives no note for an empty message', () => {
    expect(releaseNote('')).toBe('')
    expect(releaseNote(undefined)).toBe('')
  })
})
