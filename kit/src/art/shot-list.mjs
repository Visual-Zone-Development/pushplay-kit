// The shot list `screenshots` plays a game from: art/shots.json in the game's folder. Each entry is
// one screenshot (art/screenshots/<name>.png), or with "record" the clip (art/clip.webm):
//
//   [
//     { "name": "core-fight", "steps": [{ "press": "a" }, { "wait": 4000 }, { "hold": "rt", "ms": 600 }, { "snap": true }] },
//     { "name": "clip", "record": 15000, "steps": [{ "press": "a" }, { "wait": 2000 }, { "roll": true }, { "stick": "left", "x": 1, "y": 0, "ms": 3000 }] }
//   ]
//
// Steps, run in order in a fresh copy of the game (every time is wall-clock):
//   { "press": "a" }                                 press a controller button and let go
//   { "hold": "rt", "ms": 600 }                      hold one for that long
//   { "stick": "left", "x": 1, "y": 0, "ms": 800 }  push a stick (x, y from -1 to 1) for that long
//   { "key": "Space" } / { "key": "ArrowRight", "ms": 500 }   a keyboard key (Playwright's names), tapped or held
//   { "wait": 2000 }                                 wait that long
//   { "snap": true }                                 take the screenshot now (without it, after the last step)
//   { "roll": true }                                 start recording here, in a "record" entry (without it, after the last step)
// Buttons are the runtime's names (input.js): a b x y lb rb lt rt select start ls rs up down left right.
import { CLIP, MAX_SHOTS } from '../config.mjs'

/** The controller's buttons in the standard mapping's order: a button's index is its place here. */
export const PAD_BUTTONS = ['a', 'b', 'x', 'y', 'lb', 'rb', 'lt', 'rt', 'select', 'start', 'ls', 'rs', 'up', 'down', 'left', 'right']
/** Every step, by the key that names it. */
export const STEPS = ['press', 'hold', 'stick', 'key', 'wait', 'snap', 'roll']
/** The longest a single step may take, so a typo (60000 for 6000) doesn't stall the run for long. */
const LONGEST_MS = 60_000
/** What each step may carry beside its own key. */
const EXTRA = { press: [], hold: ['ms'], stick: ['x', 'y', 'ms'], key: ['ms'], wait: [], snap: [], roll: [] }

/** How long a step takes, in ms (a press is a few frames: counted as none). */
export const stepMs = (step) => (typeof step.wait === 'number' ? step.wait : typeof step.ms === 'number' ? step.ms : 0)

/**
 * Check a parsed shots.json. Returns { shots, clip, errors }: `shots` the screenshot entries in
 * order, `clip` the one entry with "record" (or null), and `errors` saying what is wrong, each
 * naming the entry and the step.
 */
export function parseShotList(list, file = 'art/shots.json') {
  const errors = []
  if (!Array.isArray(list)) return { shots: [], clip: null, errors: [`${file} must be a list of shots: [{ "name": "first-fight", "steps": [{ "press": "a" }, { "wait": 3000 }] }]`] }
  const names = new Set()
  list.forEach((entry, i) => {
    const at = `${file}: shot ${i + 1}`
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) return errors.push(`${at} must be an object with a "name" and "steps"`)
    const where = typeof entry.name === 'string' ? `${file}: "${entry.name}"` : at
    if (typeof entry.name !== 'string' || !entry.name) errors.push(`${at} has no "name": give it one, such as "boss-fight" (the screenshot is saved as art/screenshots/<name>.png)`)
    else if (!/^[a-z0-9][a-z0-9-]{0,47}$/.test(entry.name)) errors.push(`${where}: a name is lowercase letters, digits and dashes (it names the file), such as "boss-fight"`)
    else if (names.has(entry.name)) errors.push(`${where} is in the list twice: give each shot its own name`)
    else names.add(entry.name)
    for (const key of Object.keys(entry)) if (!['name', 'steps', 'record'].includes(key)) errors.push(`${where}: "${key}" isn't a field of a shot (they are "name", "steps" and "record")`)
    const record = entry.record
    if (record !== undefined && !(typeof record === 'number' && record > 0 && record <= CLIP.maxSeconds * 1000)) {
      errors.push(`${where}: "record" is how long the clip runs in ms, up to ${CLIP.maxSeconds * 1000} (${CLIP.maxSeconds} s)`)
    }
    if (entry.steps !== undefined && !Array.isArray(entry.steps)) return errors.push(`${where}: "steps" must be a list, such as [{ "press": "a" }, { "wait": 3000 }]`)
    const steps = entry.steps ?? []
    let marks = 0
    steps.forEach((step, j) => {
      const here = `${where}, step ${j + 1}`
      if (!step || typeof step !== 'object' || Array.isArray(step)) return errors.push(`${here} must be an object, such as { "press": "a" }`)
      const kinds = Object.keys(step).filter((k) => STEPS.includes(k))
      if (kinds.length !== 1) {
        const unknown = Object.keys(step).filter((k) => !STEPS.includes(k) && !Object.values(EXTRA).flat().includes(k))
        return errors.push(
          kinds.length > 1
            ? `${here} does ${kinds.map((k) => `"${k}"`).join(' and ')} at once: give each its own step`
            : `${here}: ${unknown.length ? `unknown step "${unknown[0]}"` : 'no step'}. Steps are ${STEPS.map((k) => `"${k}"`).join(', ')}`
        )
      }
      const [kind] = kinds
      for (const key of Object.keys(step)) if (key !== kind && !EXTRA[kind].includes(key)) errors.push(`${here}: "${kind}" takes no "${key}"`)
      const value = step[kind]
      const ms = (required) => {
        if (step.ms === undefined) return required ? errors.push(`${here}: "${kind}" needs "ms", how long to keep it down`) : null
        if (!(typeof step.ms === 'number' && step.ms > 0 && step.ms <= LONGEST_MS)) errors.push(`${here}: "ms" is a time in ms, more than 0 and up to ${LONGEST_MS}`)
      }
      if (kind === 'press' || kind === 'hold') {
        if (!PAD_BUTTONS.includes(value)) errors.push(`${here}: "${value}" isn't a controller button. Buttons are ${PAD_BUTTONS.join(', ')}`)
        if (kind === 'hold') ms(true)
      } else if (kind === 'stick') {
        if (!['left', 'right'].includes(value)) errors.push(`${here}: "stick" is "left" or "right"`)
        for (const axis of ['x', 'y']) if (step[axis] !== undefined && !(typeof step[axis] === 'number' && step[axis] >= -1 && step[axis] <= 1)) errors.push(`${here}: "${axis}" is from -1 to 1`)
        ms(true)
      } else if (kind === 'key') {
        if (typeof value !== 'string' || !value) errors.push(`${here}: "key" names a key, such as "Space", "Enter" or "ArrowLeft"`)
        ms(false)
      } else if (kind === 'wait') {
        if (!(typeof value === 'number' && value >= 0 && value <= LONGEST_MS)) errors.push(`${here}: "wait" is a time in ms, up to ${LONGEST_MS}`)
      } else if (value !== true) {
        errors.push(`${here}: write it as { "${kind}": true }`)
      } else if (kind === 'snap') {
        if (record !== undefined) errors.push(`${here}: a "record" entry makes the clip, not a screenshot: take screenshots in entries of their own`)
        else if (marks++) errors.push(`${here}: one "snap" a shot (each shot is one screenshot)`)
        else if (j < steps.length - 1) errors.push(`${here}: the steps after "snap" would never be seen: remove them, or move "snap" to the end`)
      } else if (kind === 'roll') {
        if (record === undefined) errors.push(`${here}: "roll" starts the recording, so it goes in the entry with "record"`)
        else if (marks++) errors.push(`${here}: one "roll" in the clip's entry`)
      }
    })
    if (typeof record === 'number') {
      const from = steps.findIndex((s) => s?.roll === true)
      const rolling = from < 0 ? 0 : steps.slice(from + 1).reduce((sum, s) => sum + (s && typeof s === 'object' ? stepMs(s) : 0), 0)
      if (rolling > record) errors.push(`${where}: the steps after "roll" take ${rolling} ms, longer than the ${record} ms it records: shorten them or record longer (up to ${CLIP.maxSeconds * 1000})`)
    }
  })
  const valid = list.filter((e) => e && typeof e === 'object' && !Array.isArray(e))
  const shots = valid.filter((e) => e.record === undefined)
  const clips = valid.filter((e) => e.record !== undefined)
  if (shots.length > MAX_SHOTS) errors.push(`${file} has ${shots.length} screenshots, and the game's page shows up to ${MAX_SHOTS}: keep your best ${MAX_SHOTS}`)
  if (clips.length > 1) errors.push(`${file} has ${clips.length} entries with "record": a game has one clip, so keep one`)
  return { shots, clip: clips[0] ?? null, errors }
}
