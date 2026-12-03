// The phone as a camera for a game on the TV. Loaded by the join page (shell.js) only when a
// game's phone screen asks for the camera, so the join page stays small for every other game.
//
// The join page owns the camera, as it owns the motion sensors: the game's phone screen runs in a
// sandboxed frame that can't touch it. This file asks the player (a card in plain words, then the
// browser's own prompt), turns the camera on, runs body tracking (MediaPipe Pose Landmarker, lite)
// on the phone, shows a small preview with the skeleton, and sends only the body points to the
// TV: never a picture. The model and its WebAssembly come from this server (/pose/…, see the
// relay's pose-files.mjs), never another host.
//
// Messages, on top of shell.js's:
//   phone screen → join page   {type:'camera', on:true, game?}   turn it on (the card first, once a page)
//                              {type:'camera', on:false}         turn it off
//                              {type:'camera', flip:true}        the other camera (front ↔ back)
//                              {type:'camera', preview:bool}     show or hide the preview
//   join page → phone screen   {type:'camera', state, facing, seen, rate, box, parts}
//     state: 'ask' (the card is up) | 'declined' (Not now) | 'starting' (the browser's prompt) |
//            'loading' (body tracking starting) | 'on' | 'off' | 'denied' | 'busy' | 'none' |
//            'insecure' (not https) | 'error'
//     seen: a person is in the picture; rate: readings a second; box: [x0, y0, x1, y1] around the
//     body, 0–1, mirrored; parts: { head, shoulders, elbows, hands, hips, knees, feet } in view
//   join page → TV (in the relay's send, or on the direct link when it's open)
//     {k:'cam', q, pt, a, l}   one reading: q numbers it, pt is when the frame was taken (ms on the
//                              join page's clock), a the picture's width / height, l the 33 body
//                              points packed by pose-wire.js ('' when nobody is in the picture)
//     {k:'cam', st, f, q}      the camera's state changed (as above), f 'user' | 'environment',
//                              q the number of the last reading sent before it
//     {k:'cam', pong, pt}      answers the TV's {k:'cam', ping} (shell.js), for clock sync
import { packPose } from './pose-wire.js'

const POSE = '/pose/v1'
const RATE = 30 // readings a second at most
const STATUS_MS = 500
const PARTS = {
  head: [0],
  shoulders: [11, 12],
  elbows: [13, 14],
  hands: [15, 16],
  hips: [23, 24],
  knees: [25, 26],
  feet: [27, 28]
}
const BONES = [[11, 12], [11, 13], [13, 15], [12, 14], [14, 16], [11, 23], [12, 24], [23, 24], [23, 25], [25, 27], [24, 26], [26, 28]]
const MIN_V = 0.5

/**
 * One camera for the join page. `post(d)` reaches the phone screen that asked, `send(d)` the TV
 * (the latest reading: the direct link when open, else the relay), `tell(d)` the TV reliably.
 */
export function createPhoneCamera({ stage }) {
  let owner = null // { post, send, tell }
  let state = 'off'
  let facing = 'user'
  let consented = false
  let stream = null
  let tracker = null
  let loading = null
  let seq = 0
  let lastStamp = 0
  let lastSent = 0
  let statusTimer = null
  let seen = false
  let last = null // the latest landmarks, for the preview and the status
  let showPreview = true
  const times = []

  // ---- the page's pieces: the card, the preview ----
  const panel = document.createElement('div')
  panel.id = 'cam'
  panel.hidden = true
  panel.innerHTML = '<video muted playsinline autoplay aria-hidden="true"></video><canvas aria-hidden="true"></canvas><button type="button" id="cam-flip" aria-label="Switch camera">⇄</button><p id="cam-hint"></p>'
  const video = panel.querySelector('video')
  const canvas = panel.querySelector('canvas')
  const hint = panel.querySelector('#cam-hint')
  panel.querySelector('#cam-flip').onclick = () => flip()
  stage.prepend(panel)
  // The picture's shape, for the preview's size (shell.css): a phone held sideways sends a wide one.
  const shape = () => video.videoWidth && video.videoHeight && stage.style.setProperty('--cam-aspect', String(video.videoWidth / video.videoHeight))
  video.addEventListener('loadedmetadata', shape)
  video.addEventListener('resize', shape)

  const card = document.createElement('div')
  card.id = 'cam-ask'
  card.hidden = true
  card.setAttribute('role', 'dialog')
  card.setAttribute('aria-labelledby', 'cam-ask-title')
  card.innerHTML = `<div class="card">
    <h2 id="cam-ask-title">Play with this phone's camera</h2>
    <p id="cam-ask-lede"></p>
    <ul>
      <li><b>The video stays on this phone.</b> Only the positions of your head, arms and legs go to the TV.</li>
      <li><b>Stand the phone up facing you,</b> about two big steps away, so it sees you from head to hands.</li>
      <li><b>Clear some room</b> around you before you move.</li>
    </ul>
    <button type="button" id="cam-yes">Turn on camera</button>
    <button type="button" id="cam-no" class="quiet">Not now</button>
  </div>`
  document.body.append(card)
  card.querySelector('#cam-yes').onclick = () => {
    consented = true
    card.hidden = true
    start()
  }
  card.querySelector('#cam-no').onclick = () => {
    card.hidden = true
    setState('declined')
  }

  function setState(s) {
    if (state === s) return
    state = s
    stage.classList.toggle('cam', ['starting', 'loading', 'on'].includes(s) && showPreview)
    panel.hidden = !stage.classList.contains('cam')
    // q: the last reading's number, so the TV drops any reading sent before this change that
    // arrives after it (readings take the direct link, which doesn't keep order with the relay).
    owner?.tell({ k: 'cam', st: s, f: facing, q: seq })
    status()
  }

  function status() {
    const parts = {}
    for (const [name, ids] of Object.entries(PARTS)) parts[name] = Boolean(last && ids.every((i) => last[i].v >= MIN_V))
    let box = null
    if (last) {
      const vis = last.filter((p) => p.v >= MIN_V)
      if (vis.length) box = [Math.min(...vis.map((p) => p.x)), Math.min(...vis.map((p) => p.y)), Math.max(...vis.map((p) => p.x)), Math.max(...vis.map((p) => p.y))].map((n) => Math.round(n * 1000) / 1000)
    }
    const now = performance.now()
    while (times.length && now - times[0] > 1000) times.shift()
    owner?.post({ type: 'camera', state, facing, seen, rate: times.length, box, parts })
    hint.textContent = state === 'loading' ? 'Starting body tracking…' : state === 'on' && !seen ? 'Step into the picture' : ''
  }

  // ---- turning it on and off ----

  /** A phone screen asks for the camera. */
  function want(next, { game = '' } = {}) {
    owner = next
    clearInterval(statusTimer)
    statusTimer = setInterval(status, STATUS_MS)
    if (['starting', 'loading', 'on'].includes(state)) return status()
    if (!window.isSecureContext) return setState('insecure')
    if (!navigator.mediaDevices?.getUserMedia) return setState('none')
    if (consented) return start()
    card.querySelector('#cam-ask-lede').textContent = `${game || 'This game'} watches you move with this phone's camera.`
    card.hidden = false
    state = ''
    setState('ask')
  }

  async function start() {
    setState('starting')
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { facingMode: facing, width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: RATE } }
      })
    } catch (e) {
      stream = null
      const name = e?.name || ''
      return setState(name === 'NotAllowedError' || name === 'SecurityError' ? 'denied' : name === 'NotFoundError' || name === 'OverconstrainedError' ? 'none' : name === 'NotReadableError' || name === 'AbortError' ? 'busy' : 'error')
    }
    if (state !== 'starting') return stopStream() // turned off while the prompt was up
    stream.getVideoTracks()[0]?.addEventListener('ended', () => {
      if (stream) {
        stopStream()
        setState('error')
      }
    })
    video.srcObject = stream
    video.classList.toggle('mirror', facing === 'user')
    try {
      await video.play()
    } catch {}
    setState('loading')
    try {
      tracker ??= await (loading ??= loadTracker())
    } catch {
      loading = null
      stopStream()
      return setState('error')
    }
    if (state !== 'loading') return
    setState('on')
    watch()
  }

  function off() {
    card.hidden = true
    stopStream()
    clearInterval(statusTimer)
    if (!['denied', 'none', 'insecure'].includes(state)) setState('off')
    owner = null
  }

  async function flip() {
    if (!['starting', 'loading', 'on'].includes(state)) return
    facing = facing === 'user' ? 'environment' : 'user'
    stopStream()
    state = 'off'
    await start()
  }

  function preview(on) {
    showPreview = on !== false
    stage.classList.toggle('cam', ['starting', 'loading', 'on'].includes(state) && showPreview)
    panel.hidden = !stage.classList.contains('cam')
  }

  function stopStream() {
    for (const t of stream?.getTracks() ?? []) t.stop()
    stream = null
    video.srcObject = null
    seen = false
    last = null
  }

  async function loadTracker() {
    const { FilesetResolver, PoseLandmarker } = await import(`${POSE}/vision_bundle.mjs`)
    const fileset = await FilesetResolver.forVisionTasks(new URL(`${POSE}/wasm`, location.href).href)
    const make = (delegate) =>
      PoseLandmarker.createFromOptions(fileset, {
        baseOptions: { modelAssetPath: new URL(`${POSE}/pose_landmarker_lite.task`, location.href).href, delegate },
        runningMode: 'VIDEO',
        numPoses: 1,
        minPoseDetectionConfidence: 0.5,
        minPosePresenceConfidence: 0.5,
        minTrackingConfidence: 0.5
      })
    try {
      return await make('GPU')
    } catch {
      return await make('CPU')
    }
  }

  // ---- tracking ----

  function watch() {
    const onFrame = (_now, meta) => {
      if (state !== 'on' || !stream) return
      detect(meta?.captureTime || meta?.presentationTime || 0)
      if (video.requestVideoFrameCallback) video.requestVideoFrameCallback(onFrame)
      else requestAnimationFrame(() => onFrame(0, null))
    }
    if (video.requestVideoFrameCallback) video.requestVideoFrameCallback(onFrame)
    else requestAnimationFrame(() => onFrame(0, null))
  }

  function detect(captured) {
    const now = performance.now()
    if (now - lastSent < 1000 / RATE - 4 || video.readyState < 2 || !tracker) return
    lastSent = now
    const stamp = Math.max(now, lastStamp + 1)
    lastStamp = stamp
    let result
    try {
      result = tracker.detectForVideo(video, stamp)
    } catch {
      stopStream()
      return setState('error')
    }
    const taken = captured > 0 && now - captured >= 0 && now - captured < 1000 ? captured : now
    const raw = result?.landmarks?.[0]
    // Mirrored, as in a mirror: the player's left hand on the left. The same for either camera,
    // since both see the player from the front.
    last = raw ? raw.map((p) => ({ x: 1 - p.x, y: p.y, v: p.visibility ?? 1 })) : null
    seen = Boolean(last)
    times.push(now)
    const aspect = video.videoWidth && video.videoHeight ? video.videoWidth / video.videoHeight : 4 / 3
    owner?.send({ k: 'cam', q: ++seq, pt: Math.round(taken * 10) / 10, a: Math.round(aspect * 1000) / 1000, l: last ? packPose(last) : '' })
    draw(aspect)
  }

  /** The skeleton over the preview. */
  function draw(aspect) {
    if (panel.hidden) return
    const w = (canvas.width = canvas.clientWidth * devicePixelRatio)
    const h = (canvas.height = canvas.clientHeight * devicePixelRatio)
    const ctx = canvas.getContext('2d')
    ctx.clearRect(0, 0, w, h)
    if (!last) return
    // The video is drawn to cover the panel (object-fit: cover): put the points where it shows them.
    let vw = w
    let vh = w / aspect
    if (vh < h) {
      vh = h
      vw = h * aspect
    }
    const ox = (w - vw) / 2
    const oy = (h - vh) / 2
    const at = (p) => [ox + (facing === 'user' ? p.x : 1 - p.x) * vw, oy + p.y * vh]
    ctx.lineWidth = 4 * devicePixelRatio
    ctx.lineCap = 'round'
    ctx.strokeStyle = 'rgba(120, 220, 255, 0.9)'
    for (const [a, b] of BONES) {
      if (last[a].v < MIN_V || last[b].v < MIN_V) continue
      ctx.beginPath()
      ctx.moveTo(...at(last[a]))
      ctx.lineTo(...at(last[b]))
      ctx.stroke()
    }
  }

  document.addEventListener('visibilitychange', () => {
    // A phone that was locked or switched apps loses its camera: start it again on the way back.
    if (document.visibilityState === 'visible' && owner && consented && ['on', 'error'].includes(state) && !stream?.active) {
      stopStream()
      state = 'off'
      start()
    }
  })

  return {
    want,
    off,
    flip,
    preview,
    get state() {
      return state
    },
    get owner() {
      return owner
    }
  }
}
