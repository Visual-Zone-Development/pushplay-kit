import { describe, expect, it } from 'vitest'
import { categoryAdvice } from './repo.mjs'

// The kit says which of a game's words the launcher drops (ADR 0025), from its copy of the
// launcher's schema/categories.json.
describe('a game’s words in the launcher’s categories', () => {
  it('finds genres in "genres" and in words of "tags" that name one', () => {
    expect(categoryAdvice({ genres: ['sports'], tags: ['Arcade', 'fps'] }).genres).toEqual(['sports', 'arcade', 'shooter'])
  })

  it('keeps curated tags quietly, and names the words players never see', () => {
    const advice = categoryAdvice({ tags: ['neon', 'pixel art', '3d', 'score attack', 'twin stick'] })
    expect(advice.dropped).toEqual(['3d', 'score attack'])
    expect(advice.genres).toEqual(['shooter'])
  })

  it('says where words about playing together or controls go instead', () => {
    expect(categoryAdvice({ tags: ['co-op', 'motion controls'] }).elsewhere).toEqual([
      '"co-op" goes in "modes" ("local-coop" or "online-coop")',
      '"motion controls" goes in "inputs" ("motion")'
    ])
  })

  it('drops a genre that is on no list', () => {
    expect(categoryAdvice({ genres: ['puzzle', 'speedrun'] })).toMatchObject({ genres: ['puzzle'], dropped: ['speedrun'] })
  })
})
