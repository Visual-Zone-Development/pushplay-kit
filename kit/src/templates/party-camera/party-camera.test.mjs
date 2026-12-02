// party-camera.js: the TV side of phones as cameras, fed the way the join page (relay-public/
// phone-camera.js) sends: body points packed by pose-wire.js, timed on each phone's own clock.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { packPose, unpackPose as joinPageUnpack } from '../../relay-public/pose-wire.js'
import { cameraMessage, createPartyCamera, unpackPose } from './party-camera.js'

/** A simulated player: a body standing in the middle of the picture, arms at the given screen angles. */
function body({ cx = 0.5, left = 180, right = 0 } = {}) {
  const lm = Array.from({ length: 33 }, () => ({ x: cx, y: 0.5, v: 0.2 }))
  const set = (i, x, y, v = 0.98) => (lm[i] = { x, y, v })
  const arm = (shoulder, elbow, wrist, pinky, index, deg) => {
    const a = (deg * Math.PI) / 180
    set(elbow, lm[shoulder].x + Math.cos(a) * 0.12, lm[shoulder].y + Math.sin(a) * 0.12)
    set(wrist, lm[elbow].x + Math.cos(a) * 0.11, lm[elbow].y + Math.sin(a) * 0.11)
    set(pinky, lm[wrist].x + Math.cos(a) * 0.03, lm[wrist].y + Math.sin(a) * 0.03)
    set(index, lm[wrist].x + Math.cos(a) * 0.03, lm[wrist].y + Math.sin(a) * 0.03)
  }
  set(0, cx, 0.22)
  set(11, cx - 0.08, 0.36)
  set(12, cx + 0.08, 0.36)
  arm(11, 13, 15, 17, 19, left)
  arm(12, 14, 16, 18, 20, right)
  set(23, cx - 0.06, 0.62)
  set(24, cx + 0.06, 0.62)
  return lm
}

/** A TV with phones on a fake clock; each phone's clock is `skew` seconds ahead and 40 ms away. */
function setup(ids = ['p1'], { skew = { p1: 123.456, p2: -50.5 }, predictMs = 0 } = {}) {
  let tv = 1000
  vi.spyOn(performance, 'now').mockImplementation(() => tv * 1000)
  const handlers = []
  const toPage = []
  const party = {
    players: ids.map((id) => ({ id, name: id === 'p1' ? 'Ana' : 'Ben', kind: 'phone', connected: true })),
    player: (id) => party.players.find((p) => p.id === id),
    toCamera: (to, d) => toPage.push({ to, d }),
    on: (e, f) => e === 'cam' && handlers.push(f)
  }
  const cams = createPartyCamera(party, { predictMs })
  const flying = []
  const deliver = (from, data, at = tv + 0.04) => flying.push({ at, from, data })
  const step = (n = 1, dt = 1 / 60) => {
    for (let i = 0; i < n; i++) {
      tv += dt
      cams.update(dt)
      // The join page answers the clock check with its own clock.
      for (const { to, d } of toPage.splice(0)) if (d.ping) deliver(to, { k: 'cam', pong: d.ping, pt: (tv + 0.04 + skew[to]) * 1000 }, tv + 0.08)
      for (const f of flying.filter((f) => f.at <= tv)) {
        flying.splice(flying.indexOf(f), 1)
        handlers.forEach((h) => h({ from: f.from, data: f.data }))
      }
    }
  }
  /** One camera reading from `id`'s phone, its frame taken at TV time `taken`, arriving at `at`. */
  let q = 0
  const reading = (id, lm, taken = tv, at = taken + 0.06, aspect = 0.75) => deliver(id, { k: 'cam', q: ++q, pt: (taken + skew[id]) * 1000, a: aspect, l: lm ? packPose(lm) : '' }, at)
  return { party, cams, step, reading, deliver, clock: () => tv }
}

afterEach(() => vi.restoreAllMocks())

describe('body points on the wire', () => {
  it('unpacks exactly what the join page packs (its copy of pose-wire.js)', () => {
    for (const lm of [body(), body({ cx: 0.2, left: -60, right: 70 }), body({ cx: 1.1 })]) {
      const s = packPose(lm)
      expect(unpackPose(s)).toEqual(joinPageUnpack(s))
    }
    expect(unpackPose('nope')).toBeNull()
  })
})

describe('createPartyCamera', () => {
  it('syncs each phone’s clock and puts its readings on the TV clock', () => {
    const { cams, step, reading, deliver, clock } = setup(['p1', 'p2'])
    deliver('p1', { k: 'cam', st: 'on', f: 'user' })
    deliver('p2', { k: 'cam', st: 'on', f: 'environment' })
    step(120)
    expect(cams.of('p1').clockOff).toBeCloseTo(123.456, 2)
    expect(cams.of('p2').clockOff).toBeCloseTo(-50.5, 2)
    expect(cams.of('p2').facing).toBe('environment')
    const taken = clock() - 0.05
    reading('p1', body(), taken, clock() + 0.01)
    step(2)
    expect(cams.of('p1').t).toBeCloseTo(taken, 2)
    expect(cams.of('p1').stats.age.avg).toBeGreaterThan(40)
  })

  it('tracks two players on two phones separately, in Camera Lab’s shapes', () => {
    const { cams, step, reading, clock } = setup(['p1', 'p2'])
    step(60)
    for (let i = 0; i < 45; i++) {
      reading('p1', body({ left: 180, right: -60 }))
      reading('p2', body({ cx: 0.3, left: 120, right: 30 }))
      step(2)
    }
    const a = cams.of('p1')
    const b = cams.of('p2')
    expect(a.ready && b.ready).toBe(true)
    expect(a.person.seen && b.person.seen).toBe(true)
    expect(a.person.landmarks).toHaveLength(33)
    expect(a.hands.map((h) => h.side)).toEqual(['left', 'right'])
    // Ana's left hand is out to the left of her body; Ben stands further left in his picture.
    expect(a.hands[0].x).toBeLessThan(0.3)
    expect(b.person.landmarks[0].x).toBeCloseTo(0.3, 2)
    expect(a.hands[1].y).toBeLessThan(0.3) // right arm up
    expect(cams.players).toEqual(['p1', 'p2'])
    expect(a.stats.rate).toBeGreaterThan(20)
    expect(a.aspect).toBe(0.75)
    expect(clock()).toBeGreaterThan(1000)
  })

  it('takes hand speed from when the phone took each frame, so bunched arrivals don’t shake it', () => {
    const { cams, step, reading, clock } = setup(['p1'])
    step(60)
    // The player sweeps their right hand across at a steady speed; readings arrive in bursts of three.
    const t0 = clock()
    for (let i = 0; i < 30; i++) {
      const taken = t0 + i / 30
      const arrives = t0 + Math.floor(i / 3) * 0.1 + 0.15
      reading('p1', body({ cx: 0.3 + i * 0.01, right: 0 }), taken, arrives)
    }
    const speeds = []
    for (let i = 0; i < 90; i++) {
      step(1)
      const h = cams.of('p1')?.hands[1]
      if (h?.seen && h.speed) speeds.push(h.speed)
    }
    const late = speeds.slice(-10)
    // 0.01 of the picture's width per frame at 30 a second, in picture heights (aspect 0.75).
    for (const s of late) expect(s).toBeCloseTo(0.3 * 0.75, 1)
  })

  it('keeps only the newest reading when copies come by the direct link and the relay', () => {
    const { cams, step, deliver } = setup(['p1'])
    step(30)
    deliver('p1', { k: 'cam', q: 5, pt: 1, a: 0.75, l: packPose(body({ cx: 0.6 })) })
    deliver('p1', { k: 'cam', q: 4, pt: 0, a: 0.75, l: packPose(body({ cx: 0.2 })) })
    deliver('p1', { k: 'cam', q: 5, pt: 1, a: 0.75, l: packPose(body({ cx: 0.2 })) })
    step(5)
    expect(cams.of('p1').person.landmarks[0].x).toBeCloseTo(0.6, 2)
  })

  it('says what each phone’s camera is doing, in plain words, and drops a body nobody sends any more', () => {
    const { cams, step, deliver, reading, party } = setup(['p1'])
    deliver('p1', { k: 'cam', st: 'ask' })
    step(5)
    expect(cams.of('p1').status).toBe('asking')
    expect(cams.of('p1').message).toBe('Ana: allow the camera on your phone')
    deliver('p1', { k: 'cam', st: 'declined' })
    step(5)
    expect(cams.of('p1').message).toBe('Ana turned the camera off')
    deliver('p1', { k: 'cam', st: 'on' })
    step(5)
    expect(cams.of('p1').message).toBe("Ana: step into your phone's picture")
    reading('p1', body())
    step(10)
    expect(cams.of('p1').person.seen).toBe(true)
    expect(cams.of('p1').message).toBe('')
    // Readings stop (the phone locked): the body goes rather than freezing on screen.
    step(60)
    expect(cams.of('p1').person.seen).toBe(false)
    expect(cams.of('p1').person.landmarks).toBeNull()
    // The phone drops out.
    party.players[0].connected = false
    step(2)
    expect(cams.of('p1').status).toBe('away')
    expect(cameraMessage({ status: 'insecure' }, 'Ben')).toBe('Ben: the camera needs the https join page')
  })

  it('stays off when a reading sent before the camera went off arrives after it (direct link vs relay)', () => {
    const { cams, step, deliver, clock } = setup(['p1'])
    const pt = () => (clock() + 123.456) * 1000 // now, on the phone's clock
    step(30)
    deliver('p1', { k: 'cam', st: 'on', q: 0 })
    deliver('p1', { k: 'cam', q: 1, pt: pt(), a: 0.75, l: packPose(body()) })
    step(5)
    expect(cams.of('p1').ready).toBe(true)
    // The phone sends reading 2 on the direct link, then turns off (through the relay, after reading 2)…
    deliver('p1', { k: 'cam', st: 'off', q: 2 })
    step(5)
    // …and reading 2 lands late.
    deliver('p1', { k: 'cam', q: 2, pt: pt(), a: 0.75, l: packPose(body()) })
    step(5)
    expect(cams.of('p1').status).toBe('off')
    expect(cams.of('p1').person.seen).toBe(false)
    // A reading after the next "on" counts again.
    deliver('p1', { k: 'cam', st: 'on', q: 2 })
    deliver('p1', { k: 'cam', q: 3, pt: pt(), a: 0.75, l: packPose(body()) })
    step(5)
    expect(cams.of('p1').ready).toBe(true)
    expect(cams.of('p1').person.seen).toBe(true)
  })

  it('counts nobody in the picture as not seen, and ignores anything that isn’t a reading', () => {
    const { cams, step, reading, deliver } = setup(['p1'])
    step(30)
    reading('p1', body())
    step(10)
    reading('p1', null)
    step(10)
    expect(cams.of('p1').person.seen).toBe(false)
    expect(cams.of('p1').hands.every((h) => !h.seen)).toBe(true)
    deliver('p1', { k: 'cam', q: 999, l: 'garbage' })
    deliver('p1', 'nonsense')
    deliver('p1', { k: 'cam', q: 'x', l: 5 })
    step(5)
    expect(cams.of('p1').person.seen).toBe(false)
  })

  it('moves hands ahead along their speed when asked (predictMs)', () => {
    const { cams, step, reading, clock } = setup(['p1'], { predictMs: 100 })
    step(30)
    const t0 = clock()
    for (let i = 0; i < 10; i++) reading('p1', body({ cx: 0.3 + i * 0.01 }), t0 + i / 30, t0 + i / 30 + 0.05)
    step(40)
    const h = cams.of('p1').hands[1]
    expect(h.px - h.x).toBeCloseTo(h.vx * 0.1, 5)
    expect(h.px).toBeGreaterThan(h.x)
  })
})
