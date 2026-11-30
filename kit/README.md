# Build kit

The tools that build, check and publish games: `check.mjs` (validate, build, play headlessly, render art), `ci.mjs` (the same on GitHub Actions, then publish), `new-game.mjs`, `dev.mjs`, `promote.mjs`, `update-runtime.mjs` and the art tools, plus the runtime files a JavaScript game imports (`src/templates/shared/`: `input.js`, `menu.js`, `fit.js`, `audio.js`, `save.js`, `settings.js`, `prompts.js`, `touch.js`; `src/templates/online/`: `net.js`, `lobby.js`; `src/templates/party/`, including the shared phone layouts and `phone-pads.js`), and `controllers.mjs`, the gallery of phone layouts. This folder is its source.

**The kit is never copied into a game repo.** A game repo keeps one small workflow file (`src/workflow.yml`) that calls the shared build (`src/build.yml`), and the kit runs against the repo from outside it: `KIT_REPO_ROOT` (or the working directory) is the repo, and its scratch files go to `KIT_WORK_DIR` (by default a folder under the system's temp folder), so nothing it does leaves a file in the repo.

## Working on it

```
npm install && npm run kit:install     # once: the test runner, and the kit's own packages
npx playwright install chromium        # the browser the tests play games in (or set KIT_BROWSER)
npm run test:kit                       # the kit's tests
npm run kit:build                      # after any change: repack kit.zip and the published files
npm run kit:lock                       # after bumping KIT_VERSION
```

`KIT_VERSION` in `src/config.mjs` counts every change to what ships; `kit-lock.json` pins a hash of it and a test fails until the version is bumped and the lock refreshed (`UPDATE_KIT_LOCK=force npm run kit:lock` for more changes to a version that hasn't shipped). A second test fails while the published files (`kit.zip`, `.github/workflows/build.yml`, `docs/workflow.yml`, `schema/manifest.schema.json`) are behind the source. When a push to `main` passes the tests, the `v1` tag moves to it, and that is what every game repo builds with.

The runtime files start with `// <slug> runtime vN — shared runtime file, replaced by update-runtime; don't edit`, where N is the kit version that shipped them.

**Copies of the launcher's files.** `src/manifest.schema.json` and `src/kit-index.schema.json` are the launcher's published schemas (it is what reads manifests and indexes, so it defines them); `src/relay-rooms.mjs`, `src/relay-shell.mjs` and `src/relay-public/` are the hosted relay's room logic and join page, used by the local relay in `dev` and the check. They come from the launcher's repo (`packages/shared/schema/`, `apps/relay/`). Copy them again when they change there, bump `KIT_VERSION` and rebuild.

## How games get it

| Who | How |
|---|---|
| GitHub Actions, for every game repo | The repo's workflow file calls `build.yml` in this repo at the tag `brand.buildRef`. That job checks out this repo, unpacks `kit.zip` and runs `ci.mjs` against the game's checkout. |
| A person or an agent, locally | The command line unpacks the same `kit.zip` into a cache and runs a command against the current folder: `npx github:<pluginRepo> check` (or `new-game`, `dev`, `promote`, `update-runtime`, `art`). |
| A repo with no builds yet | The launcher's **Set up auto-builds** opens a pull request with the workflow file and a starter manifest. |

`npm run kit:build` packs `kit.zip` (`kit/` and `kit.json` with `{ kit, hash }`) next to the command line and writes the shared build, the workflow file and the schema to where this repo publishes them.

## Any kind of game

The kit builds a JavaScript project itself (`npm run build`, or the folder as it is). For anything else the game's own build makes the files and the manifest says where they are:

```json
"entry": { "web": "index.html", "linux-x64": "game.x86_64" },
"build": { "command": "godot --headless --export-release Web export/web/index.html", "outputs": { "web": "export/web", "linux-x64": "export/linux" } }
```

- `build.outputs`: a finished folder per platform. Each becomes `<id>-<platform>.zip` in the release, and the index lists them under `platforms`. The folders can be committed, made by `build.command`, or uploaded by an earlier job of the repo's own workflow and passed to the shared build as its `artifact` input.
- `build.command` runs in place of `npm run build`, with `<SLUG>_BUILD=1` set, so a game can build differently for the launcher than for its normal release.
- Only web builds are play-tested. A native build is checked to be a program for its platform.
- A game that isn't on the kit's runtime files isn't held to their conventions: it gets up to 30 s to show its first picture, nothing in an exported folder is read, and an F10 binding is pointed out, not refused.
- The check runs the game with the launcher's object present (`window.<slug>`), so what a game does only outside the launcher (analytics, a dialog) is not judged.

## Headless browser

The play passes need Playwright's Chromium (`npm run setup` in a game repo installs it). Where that download is blocked, set `KIT_BROWSER=/path/to/chrome` to use an installed Chrome or Chromium; with no browser at all, `check.mjs` runs the static checks and says what it skipped.

## v27: art in four shapes

- Every build renders the art in four shapes (sizes in `src/brand.json` `art`, the launcher's are the source of truth; `ART_SHAPES` and `ART` in `config.mjs`): `cover` 720×500, `hero` 3840×900 (was 1920×450), and new `banner` 3840×640 and `landscape` 1920×1080. Each is `__art/<shape>.png` in the build, `<id>-<shape>.png` in the release and an `assets` key in the index; the shipped manifest's `art` points at all four, and native zips carry them in `__art`.
- `art.banner` and `art.landscape` (optional, in `manifest.schema.json`, checked like `cover` and `hero`): without them the hero's file is rendered again at their sizes, and with no art at all every shape comes from the screenshot (only the cover gets the title, which now sits at the bottom left).
- `renderArt` (`pipeline.mjs`, also used by `art-shots`): SVG and HTML open at the shape's own viewport. An SVG's root is sized to the viewport and, unless it sets `preserveAspectRatio`, its viewBox is cropped to cover the shape anchored at 50% 30%, the same as pictures (`object-fit: cover; object-position: center 30%`, was centred). So an old 1920×450 hero still fills the new 3840×900 one.
- The build warns (⚠) about any art PNG over 6 MB: phones skip art over 8 MB.
- `art-shots` renders every shape as the build does, and no longer throws on a manifest with `art.screenshots`.
- The starter's `art/hero.svg` is 3840×900 with its key visual in the middle 40% of the width and the top 55% of the height.

## v26: lighter rendering on a slow device

- **The device hint.** The launcher and the mobile app set `window.<slug>.device = { kind, performance }` before a game's scripts run. `kind` is `'tv'`, `'tablet'`, `'phone'`, `'handheld'` or `'desktop'`. `performance` is `'low'` on every TV (a streaming stick has a phone's GPU) and on a device where this game was measured slow, otherwise `'normal'`. Outside them, and in versions from before the hint, there is no `device`: that means `normal`. It is written down in `docs/pushplay-build.md` under *Inside the launcher*.
- `fit.js`: on a low-performance device `fitCanvas` renders at most one device pixel per CSS pixel, whatever `maxDpr` says. The Android app shows a 1080p TV as 960×540 CSS pixels at 2×, so the canvas is 960×540 instead of 1920×1080 and the screen scales it up. A game needs no change for this. Without the hint nothing changes.
- `save.js`: `createSettings` gains `settings.data.quality`, the graphics quality: `'low'`, `'medium'` or `'high'`. It starts on `low` on a low-performance device and on `high` everywhere else (or on the game's own default: `createSettings(id, { quality: 'medium' })`). A default is never written to storage, so it follows the hint if the hint changes. Once the player picks a quality it is saved, and their choice always wins.
- `settings.js`: the Settings screen shows it as **Graphics** (Low / Medium / High), after Text size. The screen is one row (70 game px) taller: a game with two or more `extra` items should look at its Settings screen after `update-runtime` and move it up (`y`, or `place()`) if Back no longer fits. A game that already has its own graphics option gives that item the id `quality` and values from `low` / `medium` / `high`; it then takes the place of the built-in row.
- The starters leave room for the new row. What `quality` should change in a three.js game is in the `pushplay-runtime` skill's `3d.md`.
- A game picks all of this up with `update-runtime`. One that never reads `quality` still gets the lighter canvas.

## v25: phones join in `dev` for any game that takes them

- `dev.mjs`: a game with `phone-pads.js` (phones as controllers, not a party game) now gets the local relay too, listening on the Wi-Fi like a party game's, so its "Connect a phone" card opens a room and a real phone can join. Before, `dev` only started the relay for `online` and `party` games, and the card said it couldn't reach the game server. Which relay `dev` starts is `devRelay(manifest, { phonePads })` in `local-relay.mjs`, tested in `dev-relay.test.mjs`.

## v24: the launcher's remote phones follow the player in

- `party.js`: tells the launcher the room code when the room opens and `null` when it closes (`window.<slug>.phoneRoom`), so phones that are the launcher's remote join by themselves, on the same page, and go back to the remote afterwards. (Launchers from the release after v24 also hear the room from the relay connection, so older games get this too.) A game picks up these runtime files with `update-runtime`, not by being rebuilt. `party.phonesWaiting`: how many there were at start. Nothing changes outside the launcher. The header now says plainly that `party.on('msg')` data and `party.inputs` come from strangers.
- `phone-pads.js`: opens the room at start when the launcher has remote phones connected. New phones get in only while the card shows and for 30 seconds after; then the room locks (phones already in can still come back).
- The join page (`relay-public/shell.js`) keeps a home room and a game room, and the relay copy (`relay-rooms.mjs`) closes a socket after 3 wrong room codes and refuses an address for 10 minutes after 10 in 10 minutes. Tested in `phone-handoff.test.mjs`.

## v23: shared phone controllers, and phones in any game

- `templates/party/controller-layouts.js` (new runtime file): ten shared phone layouts (`classic`, `pad`, `twin`, `dpad`, `tap`, `swipe`, `slider`, `trackpad`, `choices`, `motion`), with labels, hidden buttons and a theme set from the TV. A party game that passes `controls` to `createParty` sends phones this page instead of its own `controller.html`; it is the same in every game, so phones cache it once.
- Layouts: on sideways layouts the pause button floats in a spot each keeps clear instead of taking a bar, so the controls get the whole height. `knocks: true` turns a knock on the phone's edge into a press (LT/RT on `twin`, LB/RB elsewhere), from the motion sensors, ignoring the jolt of screen taps.
- `party.js`: `party.controls(settings, id?)` picks and adjusts the layout; `party.pad(id)` reads any player (a phone on a layout or a local controller) as one gamepad, with presses counted on the phone so none is lost or doubled. Local controllers now report every button in `party.inputs`. Games with their own `controller.html` are unchanged.
- `templates/party/phone-pads.js` (new runtime file): `connectPhones(input, …)` lets any game take phones as controllers; each phone is a pad in `input.pads`. `input.js` gains `addPad(read)`, `removePad`, `onUpdate` and `padLost()`.
- `motion.js` is now a runtime file, refreshed by `update-runtime` where a game has the kit's copy. `party-controllers/pad.html` and `motion.html` are gone: they are the `pad` and `motion` layouts.
- `new-game`: `--controller <layout>|custom` (default `classic`; only `custom` writes a `controller.html`), and `--phones` for a plain game with a "Connect a phone" screen. `update-runtime` adds the phone files to a game that imports `./phone-pads.js`.
- `controllers.mjs` (`pushplay controllers`): a gallery of every layout, running the real phone page, with what the game reads.
- `party.js` and the join page (`relay-public/shell.js`, copied from the launcher repo's relay): the **direct link**. A phone's input also takes a WebRTC data channel to the game where both can open one, numbered so the first copy wins and the relay copy is a free fallback. `createParty({ direct, stun })`, `party.players[i].link`. Tested with two real browsers in `direct-link.test.mjs`.
- `check.mjs`: a party game on a layout must get a phone's button press into `party.pad(id)`; a `phone-pads.js` game must let a headless phone join and move `input.pads`. Such games get a relay pass like party games.

## v20: every game fills a TV

- New games (`new-game`, plain, `--online`, `--party` and `--phone`) call `fitCanvas(…, { fill: true })`: the space grows from 1280×800 (or the phone space) to the screen's shape, so a 16:9 TV, a 4:3 iPad or an ultrawide shows no bars. Each starter keeps `MIN_W` × `MIN_H` for what decides the game (where orbs appear, the online world in shared units, the party room) and re-lays out its menus in `layout()` on `fit.onResize`. Existing games change only if they opt in.
- `menu.js`: `menu.place({ x, y })` moves a menu (keeping the Quit to library offset), for menus that follow `fit.w` / `fit.h`.
- `settings.js`: `settingsScreen.place({ x, y })` moves the Settings screen, title included.
- `check.mjs`: the 16:9 pass notes (⚠, never fails) a game whose canvas leaves bars on that screen, with how to fill it.

## v18: a touch screen can host a party

- `party-lobby.js`: with a mouse or touch, the lobby draws real Start and Back buttons (64 game px tall) and a tap or click on them works, also Try again and Back after an error and Back while the party opens. Start is dimmed and ignored until `minPlayers` are in. `lobby.buttons` gives their rects. Before, only A, Space/Enter, B, right-click and the first phone could start or leave, so a tablet with no controller was stuck in the lobby. Controllers and keyboards see the same prompts as before.

## v14: the kit left the game repos

- One workflow file per repo; the build is shared (`build.yml`, `workflow_call`). `update-kit`, `export` and `migrate` are gone; `update-runtime` refreshes a game's runtime files.
- Any engine: `build.outputs`, `build.command`, native zips, `launch` options, `web.isolated`.
- `new-game` writes the workflow file and a schema URL; `promote` needs no template; the art and promote tools are part of the kit.

## v11: full-screen phones, and a way out from the title

- `fit.js`: `fitCanvas(canvas, { w: 720, h: 1280, fill: true })` makes w×h the smallest space instead of a fixed box. The canvas covers the window with no bars and `fit.w` / `fit.h` grow to the screen's shape in game units (720×1604 on a 412×918 phone, 960×1280 on a 768×1024 tablet), never stretched. `fit.minW` / `fit.minH` keep what was asked for: lay out from the edges, and keep anything that decides difficulty inside the minimum so a bigger screen sees more, never an easier game. Without `fill` nothing changes.
- `input.js`: `input.space` is live, and pointers map into the fit's current size when the canvas fills.
- `touch.js`: re-reads the space every `update()`, so the stick and buttons stay in the corners of a growing space (unless the game passed `w` / `h`).
- `menu.js`: a title menu (any menu with a `play` item) also gets "Quit to library" inside the launcher or the app, so a game's first screen has a way out; `{ quitToLibrary: false }` opts out.

## v10: phones

- `manifest.schema.json`: `"phone": { "orientation": "portrait" | "landscape" | "any" }` marks a game laid out for a phone (with `touch` in `inputs`).
- `fit.js`: `fitCanvas(canvas, { w: 720, h: 1280 })` / `{ w: 1280, h: 720 }` are the phone spaces (1280×800 stays the default); `fit.safe` → `{ top, right, bottom, left }` safe-area insets in game units, live; `{ orientation }` asks for a screen lock without ever throwing; `fit.orientation`.
- `input.js`: `pagehide` / `freeze` pause like `visibilitychange` already did; `input.inject({ x, y, buttons })` feeds a frame from on-screen controls; `input.space` and `input.canvas` from `attach`.
- `touch.js` (new, in every game): `createTouchControls(input, { stick, buttons, labels })` → `{ update(), draw(ctx), enabled, active, visible, owns(id), held(id), buttonAt(id), stick }`; draws only in touch mode; lays itself out from `input.attach`'s space and `fit.safe`.
- `net.js`: a socket dropped mid-match reconnects with backoff and takes the same room and slot back (the relay holds it for a minute); `net.status` is `'reconnecting'` meanwhile, `net.connection` is `'connected' | 'reconnecting' | 'offline'`, `net.away` lists players who dropped (events `away`, `back`, `reconnected`). `update-kit` now refreshes `net.js` and `lobby.js` too.
- `new-game <id> --phone portrait|landscape`: the phone space, the manifest field, touch controls, a layout inside `fit.safe`, text at the phone minimum. Works with `--online`.
- `check.mjs`: a mouse-only pass for every game (title by click, the on-screen pause button by click; an error when `inputs` promises `mouse`), and for phone games a touch-only phone pass at 390×844 / 844×390 and DPR 3 (menus by tap, `visibilitychange` → paused, the pause button, no `fillText` under 32 game px of a 720-wide space, a `screenshot-phone-<orientation>.png`). Games expose `window.__game.pauseButton = { x, y, w, h }` and `window.__game.pauseMenu` so the passes know where to click; without them the usual corners are tried.
