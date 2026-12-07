import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { MENU_TEMPLATES, MENU_TEMPLATE_LOOKS, pickTemplate, templateInCode } from './menu-templates.mjs'

const categories = JSON.parse(readFileSync(join(import.meta.dirname, '../../schema/categories.json'), 'utf8'))
const pick = (manifest) => pickTemplate(manifest).template

describe('pickTemplate: the menu template a game starts from', () => {
  it('starts everyone-on-one-screen games on the party board, before anything their look or genre says', () => {
    expect(pick({ party: true, tags: ['spooky'], genres: ['horror'] })).toBe('party')
    expect(pick({ modes: ['local-versus'], genres: ['puzzle'] })).toBe('party')
    expect(pick({ modes: ['phones'] })).toBe('party')
    expect(pick({ players: '1-4', genres: ['platformer'] })).toBe('party')
    expect(pickTemplate({ modes: ['local-coop'] }).why).toMatch(/"local-coop"/)
  })

  it("doesn't read an online game's player count as a crowd round one screen", () => {
    expect(pick({ online: true, players: '2-8', modes: ['online-versus'], genres: ['shooter'] })).toBe('console')
    expect(pick({ online: true, players: '2-4', tags: ['spooky'] })).toBe('cinematic')
  })

  it("goes by the game's look and mood next, in the order its tags list them", () => {
    expect(pick({ tags: ['pixel-art'], genres: ['puzzle'] })).toBe('marquee')
    expect(pick({ tags: ['cozy', 'neon'] })).toBe('storybook')
    expect(pick({ tags: ['neon', 'cozy'] })).toBe('marquee')
    expect(pick({ tags: ['spooky'] })).toBe('cinematic')
    expect(pick({ tags: ['minimalist'] })).toBe('zen')
    expect(pick({ tags: ['funny', 'relaxing'] })).toBe('zen')
  })

  it('then by its first genre that has a template, and otherwise the standard look', () => {
    expect(pick({ genres: ['racing'] })).toBe('marquee')
    expect(pick({ genres: ['rpg'] })).toBe('storybook')
    expect(pick({ genres: ['survival'] })).toBe('cinematic')
    expect(pick({ genres: ['strategy', 'card-and-board'] })).toBe('zen')
    expect(pick({ genres: ['sports'] })).toBe('party')
    expect(pick({ genres: ['shooter', 'strategy'] })).toBe('console')
    expect(pickTemplate({}).template).toBe('console')
    expect(pickTemplate({ genres: ['puzzle'] }).why).toMatch(/"genres" has "puzzle"/)
  })

  it('only ever names genres, tags and modes that PushPlay has, and templates the runtime has', () => {
    const genres = new Set(categories.genres.map((g) => g.slug))
    const tags = new Set(categories.tagGroups.flatMap((g) => g.tags.map((t) => t.slug)))
    const source = readFileSync(join(import.meta.dirname, 'menu-templates.mjs'), 'utf8')
    const map = (name) => Object.keys(Function(`return ${new RegExp(`const ${name} = (\\{[\\s\\S]*?\\n\\})`).exec(source)[1]}`)())
    for (const tag of map('TAG_TEMPLATES')) expect(tags.has(tag), tag).toBe(true)
    for (const genre of map('GENRE_TEMPLATES')) expect(genres.has(genre), genre).toBe(true)
    for (const mode of ['phones', 'local-versus', 'local-coop']) expect(categories.modes).toContain(mode)
    const runtime = readFileSync(join(import.meta.dirname, 'templates/shared/ui-templates.js'), 'utf8')
    const names = /export const TEMPLATES = \{([^}]*)\}/.exec(runtime)[1].split(',').map((p) => p.split(':')[0].trim())
    expect(['console', ...names].sort()).toEqual([...MENU_TEMPLATES].sort())
    expect(Object.keys(MENU_TEMPLATE_LOOKS).sort()).toEqual([...MENU_TEMPLATES].sort())
  })
})

describe('templateInCode: which template a game uses', () => {
  it('reads the name in createUI, a template of its own, the console by default, or none at all', () => {
    expect(templateInCode("const ui = createUI({ fit, input, template: 'zen', name: 'Fold' })")).toBe('zen')
    expect(templateInCode('const ui = createUI({\n  fit,\n  template: "party",\n})')).toBe('party')
    expect(templateInCode('const ui = createUI({ fit, template: myMenus })')).toBe('custom')
    expect(templateInCode("const ui = createUI({ fit, input, name: 'Orbs' })")).toBe('console')
    expect(templateInCode('drawMyOwnTitle(ctx)')).toBeNull()
  })
})
