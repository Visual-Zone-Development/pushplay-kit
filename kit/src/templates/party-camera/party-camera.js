// {{SLUG}} runtime v37 — shared runtime file, replaced by update-runtime; don't edit
// Phones as cameras, on the TV: each player stands their phone up facing them, the phone tracks
// their body (on the phone: the join page runs the pose model) and sends only body points here,
// never a picture. This turns them into one camera per player, in the same shapes as a webcam
// tracker (Camera Lab's camera.js), so a game's code works with either.
//
//   const cams = createPartyCamera(party)          // options: see DEFAULTS
//   each frame, after party.update():  cams.update(dt)
//   const cam = cams.of(id)     null until that phone says anything about its camera
//     cam.status            'off' | 'asking' (its card or the browser's prompt is up) | 'declined'
//                           (Not now) | 'loading' | 'ready' | 'denied' | 'busy' | 'none' |
//                           'insecure' (not https) | 'error' | 'away' (the phone dropped)
//     cam.ready             status === 'ready'
//     cam.message           the status in plain words, for the TV
//     cam.person            { seen, landmarks, seq }: 33 smoothed points { x, y, v }, mirrored
//                           (the player's left hand on the left), 0–1 of the phone's picture
//     cam.hands[0|1]        left / right hand: x, y, px, py (moved ahead by predictMs), vx, vy,
//                           speed (picture heights a second), seen, seq, trail (last 0.3 s, t on
//                           the TV clock)
//     cam.aspect            the phone's picture, width / height (an upright phone: about 0.75)
//     cam.motion            { cols, rows, cells, energy }: where the hands moved (no pictures here)
//     cam.stats             { rate (readings a second), age (rolling: ms from the phone's frame to
//                           here), infer, width, height, label }
//     cam.facing            'user' (front camera) | 'environment' (back)
//     cam.rtt, cam.clockOff, cam.t   the round trip, the phone's clock offset, the last reading's time
//   cams.players               ids that have a camera, in join order
//   cams.now()                 the TV clock reading times are on (seconds)
//
// Why it works this way (the build guide's *Camera games*):
//   - Each reading is timed on the phone when its frame was taken; the TV keeps the fastest of the
//     last few clock checks to know the phone's clock (as motion.js does), so hand speeds come
//     from the phones' own frame times and network jitter doesn't shake them.
//   - Points are smoothed here with a One Euro filter: steady while still, little lag while fast.
//   - Readings come at up to 30 a second, on the direct link when the phone has one (same Wi-Fi),
//     else through the relay: about 6 KB/s a phone.

export const DEFAULTS = {
  smooth: { minCutoff: 1.5, beta: 8, dCutoff: 1 }, // One Euro: lower minCutoff = steadier, laggier
  minVisibility: 0.5, // a hand counts as seen above this
  predictMs: 0, // move hands ahead along their speed (40–80 ms hides some delay, overshoots on stops)
  lostAfter: 0.3, // s without a person before the points are dropped
  staleAfter: 1, // s without any reading (a locked phone, a broken link) before the body is dropped
  motionDecay: 0.6,
  pingEvery: 1, // s between clock checks (four quick ones when a phone arrives)
  clockSamples: 8
}

const MOTION_COLS = 32
const MOTION_ROWS = 18
const STATUS = { on: 'ready', ask: 'asking', starting: 'asking', loading: 'loading', declined: 'declined', off: 'off', denied: 'denied', busy: 'busy', none: 'none', insecure: 'insecure', error: 'error' }
const LM = { lWrist: 15, rWrist: 16, lPinky: 17, rPinky: 18, lIndex: 19, rIndex: 20 }

/** Plain words for a phone camera's status, for the TV. `name`: the player's. */
export function cameraMessage(cam, name = 'This player') {
  switch (cam?.status) {
    case 'ready':
      return cam.person.seen ? '' : `${name}: step into your phone's picture`
    case 'asking':
      return `${name}: allow the camera on your phone`
    case 'declined':
      return `${name} turned the camera off`
    case 'loading':
      return `${name}: starting body tracking (the first time takes a little while)`
    case 'denied':
      return `${name}: the camera is blocked. Allow it in your phone's browser settings`
    case 'busy':
      return `${name}: another app is using the camera`
    case 'none':
      return `${name}'s phone has no camera we can use`
    case 'insecure':
      return `${name}: the camera needs the https join page`
    case 'away':
      return `${name}'s phone dropped out`
    case 'error':
      return `${name}: the camera stopped. Turn it on again from the phone`
    default:
      return `${name}: camera off`
  }
}

/** One Euro filter (Casiez et al.), time in seconds; `p` is read on each call. */
function oneEuro(p) {
  let x = null
  let dx = 0
  let tPrev = 0
  const alpha = (cutoff, dt) => {
    const r = 2 * Math.PI * cutoff * dt
    return r / (r + 1)
  }
  return {
    reset() {
      x = null
      dx = 0
    },
    filter(v, t) {
      if (x === null) {
        x = v
        dx = 0
        tPrev = t
        return x
      }
      const dt = Math.max(1e-3, t - tPrev)
      tPrev = t
      dx += alpha(p.dCutoff, dt) * ((v - x) / dt - dx)
      x += alpha(p.minCutoff + p.beta * Math.abs(dx), dt) * (v - x)
      return x
    }
  }
}

// The body points' wire format: a copy of the join page's pose-wire.js (unpackPose), tested against it.
const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'
const B64_INDEX = Object.fromEntries([...B64].map((c, i) => [c, i]))
/** 176 characters → 33 points { x, y, v }, or null if it isn't a packed body. */
export function unpackPose(s) {
  if (typeof s !== 'string' || s.length !== 176) return null
  const bytes = new Uint8Array(132)
  for (let i = 0, o = 0; i < s.length; i += 4) {
    let n = 0
    for (let k = 0; k < 4; k++) {
      const v = B64_INDEX[s[i + k]]
      if (v === undefined) return null
      n = (n << 6) | v
    }
    bytes[o++] = (n >> 16) & 255
    bytes[o++] = (n >> 8) & 255
    bytes[o++] = n & 255
  }
  const out = new Array(33)
  for (let i = 0; i < 33; i++) {
    const x = (bytes[i * 4] << 4) | (bytes[i * 4 + 1] >> 4)
    const y = ((bytes[i * 4 + 1] & 15) << 8) | bytes[i * 4 + 2]
    out[i] = { x: -0.5 + (x / 4095) * 2, y: -0.5 + (y / 4095) * 2, v: bytes[i * 4 + 3] / 255 }
  }
  return out
}

function rolling(n = 90) {
  const values = []
  return {
    push(v) {
      values.push(v)
      if (values.length > n) values.shift()
    },
    get avg() {
      return values.length ? values.reduce((a, b) => a + b, 0) / values.length : 0
    },
    get p95() {
      if (!values.length) return 0
      const sorted = [...values].sort((a, b) => a - b)
      return sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95))]
    },
    get count() {
      return values.length
    },
    clear() {
      values.length = 0
    }
  }
}

export function createPartyCamera(party, options = {}) {
  const T = { ...DEFAULTS, ...options, smooth: { ...DEFAULTS.smooth, ...options.smooth } }
  const now = () => performance.now() / 1000
  const cams = new Map()
  let pingId = 0

  function cam(id) {
    let c = cams.get(id)
    if (c) return c
    const hand = (side) => ({ side, x: 0.5, y: 0.5, px: 0.5, py: 0.5, vx: 0, vy: 0, speed: 0, seen: false, seq: 0, trail: [], t: null })
    c = {
      id,
      source: 'phone',
      status: 'off',
      facing: 'user',
      aspect: 3 / 4,
      simulated: null,
      video: null,
      person: { seen: false, landmarks: null, seq: 0 },
      hands: [hand('left'), hand('right')],
      motion: { cols: MOTION_COLS, rows: MOTION_ROWS, cells: new Float32Array(MOTION_COLS * MOTION_ROWS), energy: 0 },
      stats: { infer: rolling(90), age: rolling(90), rate: 0, brightness: 0, width: 0, height: 0, fps: 0, label: "Player's phone" },
      rtt: 0,
      clockOff: null,
      jitter: 0,
      t: 0,
      get ready() {
        return c.status === 'ready'
      },
      get message() {
        return cameraMessage(c, party.player?.(id)?.name)
      },
      // internal
      _q: -1,
      _lostAt: 0,
      _times: [],
      _clock: [],
      _pings: new Map(),
      _pingAt: -1e9,
      _fast: 4,
      _f: Array.from({ length: 33 }, () => [oneEuro(T.smooth), oneEuro(T.smooth)])
    }
    cams.set(id, c)
    return c
  }

  function clearPerson(c) {
    c.person.seen = false
    c.person.landmarks = null
    for (const f of c._f) f[0].reset(), f[1].reset()
    for (const h of c.hands) Object.assign(h, { seen: false, vx: 0, vy: 0, speed: 0, trail: [], t: null })
  }

  /** One reading, `raw` mirrored 0–1 points (or null: nobody), taken at `t` on the TV clock. */
  function ingest(c, raw, t) {
    c.t = t
    c._times.push(now())
    if (!raw) {
      if (c.person.seen) c._lostAt = t
      c.person.seen = false
      for (const h of c.hands) h.seen = false
      if (t - c._lostAt > T.lostAfter) clearPerson(c)
      return
    }
    const lm = raw.map((p, i) => ({ x: c._f[i][0].filter(p.x, t), y: c._f[i][1].filter(p.y, t), v: p.v }))
    c.person.landmarks = lm
    c.person.seen = true
    c.person.seq++
    const palm = (w, a, b) => ({ x: (lm[w].x * 2 + lm[a].x + lm[b].x) / 4, y: (lm[w].y * 2 + lm[a].y + lm[b].y) / 4, v: lm[w].v })
    const sides = [palm(LM.lWrist, LM.lPinky, LM.lIndex), palm(LM.rWrist, LM.rPinky, LM.rIndex)]
    sides.forEach((p, i) => {
      const h = c.hands[i]
      const wasSeen = h.seen && h.t != null
      h.seen = p.v >= T.minVisibility
      if (!h.seen) {
        h.vx = h.vy = h.speed = 0
        return
      }
      if (wasSeen) {
        const dt = Math.max(1e-3, t - h.t)
        h.vx = (p.x - h.x) / dt
        h.vy = (p.y - h.y) / dt
        h.speed = Math.hypot(h.vx * c.aspect, h.vy)
      } else h.vx = h.vy = h.speed = 0
      h.x = p.x
      h.y = p.y
      h.t = t
      h.seq++
      h.trail.push({ x: p.x, y: p.y, t })
      while (h.trail.length && t - h.trail[0].t > 0.3) h.trail.shift()
    })
    // No pictures here: the moving hands stand in for changed pixels.
    const cells = c.motion.cells
    for (let i = 0; i < cells.length; i++) cells[i] *= T.motionDecay
    for (const h of c.hands) {
      if (!h.seen) continue
      const col = Math.floor(h.x * MOTION_COLS)
      const row = Math.floor(h.y * MOTION_ROWS)
      if (col >= 0 && col < MOTION_COLS && row >= 0 && row < MOTION_ROWS) cells[row * MOTION_COLS + col] = Math.max(cells[row * MOTION_COLS + col], Math.min(1, h.speed / 4))
    }
    let energy = 0
    for (const v of cells) energy += v
    c.motion.energy = energy / cells.length
  }

  party.on('cam', ({ from, data: d }) => {
    if (!d || typeof d !== 'object') return
    const c = cam(from)
    const back = now()
    if (typeof d.pong === 'number' && c._pings.has(d.pong)) {
      const sent = c._pings.get(d.pong)
      c._pings.delete(d.pong)
      c._clock.push({ rtt: back - sent, off: typeof d.pt === 'number' ? d.pt / 1000 - (sent + back) / 2 : null })
      if (c._clock.length > T.clockSamples) c._clock.shift()
      const best = c._clock.reduce((a, x) => (x.rtt < a.rtt ? x : a))
      c.rtt = best.rtt
      c.clockOff = best.off
      c.jitter = Math.max(...c._clock.map((x) => x.rtt)) - best.rtt
      return
    }
    if (typeof d.st === 'string') {
      // Readings take the direct link, which doesn't keep order with this message (it comes
      // through the relay): drop any reading sent before the change that arrives after it.
      if (typeof d.q === 'number') c._q = Math.max(c._q, d.q)
      c.status = STATUS[d.st] ?? 'error'
      if (d.f === 'user' || d.f === 'environment') c.facing = d.f
      if (c.status !== 'ready') clearPerson(c)
      return
    }
    if (typeof d.q !== 'number' || typeof d.l !== 'string') return
    // Readings can come on two paths (the direct link and the relay) and out of order: newest only.
    if (d.q <= c._q) return
    c._q = d.q
    if (c.status !== 'ready') c.status = 'ready' // a reading means the camera is on (its state message may be late)
    if (typeof d.a === 'number' && d.a > 0.2 && d.a < 5) c.aspect = d.a
    const pt = typeof d.pt === 'number' ? d.pt / 1000 : null
    // On the phone's clock when the clock check is in, else from the delay estimate.
    const t = pt !== null && c.clockOff !== null ? Math.min(back, pt - c.clockOff) : back - (c.rtt || 0.1) / 2
    c.stats.age.push((back - t) * 1000)
    ingest(c, d.l ? unpackPose(d.l) : null, t)
  })

  const cameras = {
    of(id) {
      return cams.get(id) ?? null
    },
    get players() {
      return party.players.filter((p) => cams.has(p.id)).map((p) => p.id)
    },
    now,
    /** Feed one reading by hand (tests and tools): mirrored 0–1 points or null, at t (TV seconds). */
    feed(id, landmarks, t = now()) {
      const c = cam(id)
      c.status = 'ready'
      ingest(c, landmarks, t)
    },
    update() {
      const t = now()
      const ahead = (T.predictMs || 0) / 1000
      for (const p of party.players) {
        if (p.kind !== 'phone') continue
        const c = cams.get(p.id)
        if (!c) continue
        if (!p.connected) {
          if (c.status !== 'away') clearPerson(c)
          c.status = c.status === 'off' ? 'off' : 'away'
          continue
        }
        if (c.status === 'away') c.status = 'off' // back: its join page says what its camera is doing
        if (t - c._pingAt > (c._fast > 0 ? 0.25 : T.pingEvery)) {
          c._pingAt = t
          c._fast--
          c._pings.set(++pingId, t)
          for (const k of c._pings.keys()) if (k < pingId - 8) c._pings.delete(k)
          party.toCamera(p.id, { ping: pingId })
        }
        while (c._times.length && t - c._times[0] > 1) c._times.shift()
        c.stats.rate = c._times.length
        if (c.person.seen && c.t && t - c.t > T.staleAfter) {
          // Readings stopped arriving (the phone locked, the link broke): stop showing a frozen body.
          clearPerson(c)
        }
        for (const h of c.hands) {
          h.px = h.x + h.vx * ahead
          h.py = h.y + h.vy * ahead
        }
      }
      for (const id of cams.keys()) if (!party.player?.(id)) cams.delete(id)
    }
  }
  return cameras
}
