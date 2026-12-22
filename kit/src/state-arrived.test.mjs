import { describe, expect, it } from 'vitest'
import { stateArrived } from './pipeline.mjs'

// A page whose polling runs out (it draws too slowly to be polled), then answers a direct question or doesn't.
const page = (answer, polled = false) => ({
  waitForFunction: () => (polled ? Promise.resolve() : Promise.reject(new Error('Timeout'))),
  evaluate: () => answer
})
const limits = { wait: 10, answer: 30 }

describe('whether the second copy received the game state', () => {
  it('passes a copy that draws too slowly to be polled but has the state', async () => {
    expect(await stateArrived(page(Promise.resolve(true)), limits)).toBe(true)
  })
  it('fails a copy that answers with no state', async () => {
    expect(await stateArrived(page(Promise.resolve(false)), limits)).toBe(false)
  })
  it('tells a copy that never answers from one with no state', async () => {
    expect(await stateArrived(page(new Promise(() => {})), limits)).toBe(null)
  })
  it('does not ask again when polling found it', async () => {
    expect(await stateArrived(page(Promise.resolve(false), true), limits)).toBe(true)
  })
})
