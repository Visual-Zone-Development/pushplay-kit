import { describe, expect, it } from 'vitest'
import { whatsNewAdvice, whatsNewLine } from './whats-new.mjs'

const game = (whatsNew, version = '1.4.0') => ({ id: 'orbit', version, whatsNew })

describe("What's new from pushplay.json", () => {
  it('publishes the line for the current version, trimmed', () => {
    expect(whatsNewLine(game({ '1.4.0': '  A shooting range to warm up in ', '1.3.0': 'A second map' }))).toBe('A shooting range to warm up in')
  })

  it('publishes nothing when the version has no line, or there is no version', () => {
    expect(whatsNewLine(game({ '1.3.0': 'A second map' }))).toBe('')
    expect(whatsNewLine(game(undefined))).toBe('')
    expect(whatsNewLine({ id: 'orbit', whatsNew: { '1.4.0': 'A shooting range' } })).toBe('')
  })
})

describe("what the check says about What's new", () => {
  it('asks for a line when the current version has none', () => {
    expect(whatsNewAdvice(game(undefined))).toEqual({ version: '1.4.0', missing: true })
    expect(whatsNewAdvice(game({ '1.3.0': 'A second map: Dockside' }))).toEqual({ version: '1.4.0', missing: true })
    expect(whatsNewAdvice(game({ '1.4.0': '   ' }))).toEqual({ version: '1.4.0', missing: true })
  })

  it('says nothing for a line a player can read, or a manifest without a version', () => {
    expect(whatsNewAdvice(game({ '1.4.0': 'A shooting range to warm up in, and faster menus' }))).toBeNull()
    expect(whatsNewAdvice({ id: 'orbit' })).toBeNull()
  })

  it.each([
    ['Play online screen in lobby-screen.js', 'names a file (lobby-screen.js)'],
    ['WIP: the new lobby, almost done', 'says WIP'],
    ['Faster menus todo: the settings screen', 'says TODO'],
    ['Faster menus and a new map (#12)', 'names an issue or pull request'],
    ['Merge pull request #15 from owner/branch', 'names an issue or pull request'],
    ['Merge branch main into the new lobby', 'is a merge message'],
    ['0.13.0', 'is only a version number'],
    ['Fixes', 'is very short']
  ])('warns that "%s" reads like a note for developers: it %s', (line, why) => {
    expect(whatsNewAdvice(game({ '1.4.0': line }))).toEqual({ version: '1.4.0', developer: why })
  })
})
