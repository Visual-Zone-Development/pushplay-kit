# Phones as cameras: each player's phone tracks their body

A party game can use each player's phone as their camera. Everyone stands their phone up facing
them, two big steps away; the phone tracks its player's body, and the game on the TV plays with all
of them at once. The TV, PC or tablet running the game needs no camera. The build guide's *Phones as
cameras* is the requirement; this page is how to build one.

Scaffold with `pushplay new-game <id> --party --controller camera`. That gives you:

| File | Side | What it does |
|---|---|---|
| the shared `camera` layout | phone | Asks the join page for the camera, then shows a status chip, where the player stands in the picture, which body parts are in view ("Step back: get your hands in the picture"), an optional big button, Switch camera and Hide preview |
| `party-camera.js` | TV | `createPartyCamera(party)`: one camera per phone, in the same shapes as a webcam tracker |

`party-camera.js` is a runtime file (`pushplay update-runtime` keeps it in step with the join page);
tune it with options, never by editing it. The manifest lists `"phones"` and `"camera"`, and
`"party": true`. If the game also plays with the screen's own webcam (a player without a phone),
add `"camera": "both"`: without it PushPlay takes the camera to be on the phones only and quietly
refuses the game's own `getUserMedia`, so the webcam never starts and the player is never asked.

## Who does what

```
phone: join page (the relay's)            phone: your phone screen (sandboxed frame)
  card: "The video stays on this phone"     camera layout / controller.camera.on()
  browser camera prompt                     status, framing guide, buttons
  MediaPipe Pose (lite) on the phone   ←──  {type:'camera', on:true}
  preview + skeleton                   ──→  {type:'camera', state, seen, box, parts}
        │
        │ {k:'cam', q, pt, a, l}  33 points packed in 176 characters, ≤ 30/s
        │ (direct link on the same Wi-Fi, else the relay)
        ▼
TV: party.js → party.on('cam') → party-camera.js → cams.of(id)
```

- **The join page owns the camera**, as it owns the motion sensors. Your phone screen runs in a
  sandboxed frame with no camera and never sees the picture: it only asks, and hears how it's going.
- **Only body points cross the network.** No frame, no recording, no thumbnail. Don't try to send
  pictures some other way: the phone screen can't reach the camera, and the requirement forbids it.
- **The model comes from the relay** (`/pose/v1/…`, about 9 MB gzipped, cached by the phone for a
  year), loaded only when a game asks for the camera. `pushplay dev`'s local relay fetches it once
  into `~/.cache/pushplay/pose` (`PUSHPLAY_POSE_DIR` moves it).

## On the TV

```js
import { createPartyCamera } from './party-camera.js'
const cams = createPartyCamera(party, { predictMs: 0 })   // options: DEFAULTS in party-camera.js
// each frame, after party.update():
cams.update(dt)
for (const p of party.players) {
  const cam = cams.of(p.id)          // null until that phone says anything about its camera
  if (!cam?.ready || !cam.person.seen) { hud(cam ? cam.message : `${p.name}: waiting for the phone`); continue }
  const [left, right] = cam.hands     // x, y (0–1, mirrored), px, py, vx, vy, speed, seen, trail
  const lm = cam.person.landmarks     // 33 points { x, y, v }, MediaPipe's order (11/12 shoulders, 15/16 wrists…)
}
```

- **Same shapes as a webcam tracker** (Camera Lab's `camera.js`): `person`, `hands`, `aspect`,
  `motion`, `stats`, `status`, `ready`, `message`. Station code written for one webcam works per
  player: pass `cams.of(id)` where it took `camera`.
- **Each phone has its own picture.** Points are 0–1 of *that phone's* picture, mirrored (the
  player's left hand on the left, as in a mirror). `aspect` is width / height: about 0.75 for an
  upright phone, 1.33 sideways. Measure angles with `x * aspect`, as Camera Lab's `armAngles` does.
- **Draw each player in their own lane** (split the screen in columns, one per player), or on one
  shared stage with each body scaled into its lane: their positions in their pictures don't relate.
- **Timing.** Each reading carries when the phone took its frame; the TV keeps the fastest of the
  last 8 clock checks (as `motion.js` does), so `hand.speed` and `trail` use the phones' own frame
  times. A reading is 60–150 ms old when it lands (tracking on the phone plus the network): judge
  fast moments generously, or lead hands with `predictMs` (40–80 ms) and watch for overshoot.
- **Statuses:** `off`, `asking` (the card or the browser prompt is up), `declined` (Not now),
  `loading` (the first time takes a while: the model is downloading), `ready`, `denied`, `busy`,
  `none`, `insecure` (plain http), `error`, `away` (the phone dropped). `cam.message` words each for
  the TV.

## A round

1. Lobby: phones join; the camera layout asks for the camera as soon as it's on screen.
2. Before the round: show each player's status (`cam.message`) and wait until every player who is
   playing is `ready` and `person.seen`, or let the host start without someone (they sit out, or play
   with buttons).
3. Set `party.controls({ layout: 'camera', prompt: 'Strike the pose!', need: ['head', 'shoulders', 'hands'] })`;
   add `'hips', 'knees', 'feet'` to `need` for a whole-body game, so the phone tells players to step back.
4. Turn the cameras off when they aren't needed for a while (a long results screen): change the
   layout, and each phone's camera stops; back on the camera layout, it starts again without the
   card.

## Feedback

- On the phone, the preview (with the skeleton) is for setting up; players look at the TV while
  playing. Hide preview saves a little battery.
- On the TV, show each player's skeleton small in their lane, and say plainly what's wrong:
  "Ana: step into your phone's picture".
- Room to move: the join page's card says to clear some room. Word a round's instructions for the
  movement ("Reach high", "Step to the side") and keep the moves where a player stays in their spot.

## Testing

- **Headless, the TV side:** `party-camera.test.mjs` in the kit feeds `createPartyCamera` readings
  packed exactly as the join page packs them, from a simulated body, on skewed phone clocks.
- **End to end:** the kit's `phone-camera.test.mjs` runs two headless phones with Chromium's fake
  webcam (`--use-fake-device-for-media-stream --use-file-for-fake-video-capture=<video>.y4m`, a
  video made from a photo of a person) through the local relay and the real join page.
- **Your game:** drive it the same way, or feed `cams.feed(id, landmarks)` from a simulated body to
  test stations without a camera.
- **Real phones:** the published (https) build, an iPhone (Safari: scan the QR code) and an Android
  phone (the app or Chrome), propped up two big steps away.
