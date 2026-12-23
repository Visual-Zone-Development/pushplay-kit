# Build kit

The tools that build, check and publish games: `check.mjs` (validate, build, play headlessly, render art), `ci.mjs` (the same on GitHub Actions, then publish), `new-game.mjs`, `dev.mjs`, `promote.mjs`, `update-runtime.mjs` and the art tools (`art/`: `art`, `art-shots`, and `screenshots`, which plays a game from its shot list), plus the runtime files a JavaScript game imports (`src/templates/shared/`: `input.js`, `menu.js`, `fit.js`, `audio.js`, `save.js`, `settings.js`, `prompts.js`, `touch.js`; `src/templates/online/`: `net.js`, `lobby.js`; `src/templates/party/`, including the shared phone layouts and `phone-pads.js`), and `controllers.mjs`, the gallery of phone layouts. This folder is its source.

**The kit is never copied into a game repo.** A game repo keeps one small workflow file (`src/workflow.yml`) that calls the shared build (`src/build.yml`), and the kit runs against the repo from outside it: `KIT_REPO_ROOT` (or the working directory) is the repo, and its scratch files go to `KIT_WORK_DIR` (by default a folder under the system's temp folder), so nothing it does leaves a file in the repo.

## Working on it

```
npm install && npm run kit:install     # once: the test runner, and the kit's own packages
npx playwright install chromium        # the browser the tests play games in (or set KIT_BROWSER)
npm run test:kit                       # the kit's tests
npm run kit:build                      # after any change: repack kit.zip and the published files
npm run kit:lock                       # after bumping KIT_VERSION
```

The end-to-end tests in `kit.test.mjs` leave the TV pass out (`KIT_SKIP_TV`), except the ones about it at the end of that file, which measure frame rates and are last so that nothing else is running beside them.

`KIT_VERSION` in `src/config.mjs` counts every change to what ships; `kit-lock.json` pins a hash of it and a test fails until the version is bumped and the lock refreshed (`UPDATE_KIT_LOCK=force npm run kit:lock` for more changes to a version that hasn't shipped). A second test fails while the published files (`kit.zip`, `.github/workflows/build.yml`, `docs/workflow.yml`, `schema/manifest.schema.json`) are behind the source. When a push to `main` passes the tests, the `v1` tag moves to it, and that is what every game repo builds with.

The runtime files start with `// <slug> runtime vN — shared runtime file, replaced by update-runtime; don't edit`, where N is the kit version that shipped them.

**Copies of the launcher's files.** `src/manifest.schema.json`, `src/kit-index.schema.json` and `src/categories.json` are the launcher's published schemas and lists (it is what reads manifests and indexes, so it defines them; the check names dropped tags by `categories.json`); `src/relay-rooms.mjs`, `src/relay-shell.mjs`, `src/relay-pose.mjs` and `src/relay-public/` are the hosted relay's room logic, join page and the join page's body-tracking files (`relay-pose.mjs` fetches the pose model and WebAssembly once into `~/.cache/pushplay/pose`, checked against pinned SHA-256s), used by the local relay in `dev` and the check. They come from the launcher's repo (`packages/shared/schema/`, `apps/relay/`). Copy them again when they change there, bump `KIT_VERSION` and rebuild.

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

The play passes and the TV pass need Playwright's Chromium (`npm run setup` in a game repo installs it). Where that download is blocked, set `KIT_BROWSER=/path/to/chrome` to use an installed Chrome or Chromium; with no browser at all, `check.mjs` runs the static checks and says what it skipped.

## v62: online rooms that stay up, and a room leader

- `net.js`: a guest sends its input at most once every 12 ms. It used to send one a frame, so a guest moving on a 120 or 144 Hz screen went over the relay's 90 messages a second and was cut off within seconds. 60 and 75 Hz screens still send every frame, and the last input always goes out.
- `relay-rooms.mjs`: a room's host may send a player's allowance once per guest, up to four times (`roomHostFactor`), as on the hosted relay. A busy match for more than about four players was cut off before.
- `relay-rooms.mjs`: hooks (`onOpen`, `onRefuse`) that let the hosted relay count its use. The local relay doesn't set them, so nothing changes in `dev` or the check.
- `net.js`: `net.isLeader` and `net.leaderId` say who starts the match and picks its settings, and `leader` fires when that changes. On the relay that is the host, as before. On a dedicated game server (`apps/game-server` in the launcher's repo) the server is the host, `net.hostedByServer` is true and the leader is the room's longest-standing player. `net.start()` and `lobby.js` go by the leader.
- Games: run `update-runtime` and rebuild to get the input fix. `net.isHost` means what it did.

## v60: the TV pass measures text on every screen the title menu opens

- The TV pass's text check (*reads from the sofa*, no `fillText` under 15 px) now opens each item of the title menu in turn with the remote (arrows, then Enter), and Settings from the pause menu when the title has none. It never chooses Quit to library or a value item, and the focused item, which starts play, stays last. B, then Esc, must come back to the title; from a screen neither leaves, the game is opened again.
- The reason names the screen (`state.screen`) the small text was on.
- It reads `window.__game.titleMenu` and `pauseMenu` (`items` and `selected`, as `createMenu` has them). A game that doesn't show them is measured on the title, in play and when paused, as before.
- Games: no runtime file changed. A game with small text on Settings or another menu screen stops earning the TV label on its next build, and is told where.

## v60: HTML art draws its canvas again once the fonts are in

- The build's art render and `art-shots` send an HTML or SVG art page an `art:ready` event on `window`, and a `resize`, once its fonts have loaded, then wait two frames before the picture. A page that draws canvas text at load and again on either event gets it in the bundled font it named; before, it was drawn in a fallback font and nothing said so.
- A page that draws its canvas once and listens for neither is drawn as before. `docs/pushplay-build.md` (*What the check does*) says what a page should do.
- Games: nothing to update. The next build of a game whose art already redraws on `resize` may show its canvas text in the right font for the first time.

## v60: a settings screen in the game's own look

- `settings.js`: `createSettingsScreen` takes a `look`, the same shape `menu.place({ look })` takes. The settings then sit on one `menu.js` menu that the look places and draws (`screen.menu`), in section order with Back last; each row carries its `section` and `description`, and `screen.sections` lists them as `[{ name, items }]` for headings. Everything a change does is unchanged: the steps and words of each setting, `audio.setVolume`, and `settings.save()` on leaving. A runtime test drives every setting through the built-in look and through a look of its own and compares the values, the volume calls and the saves.
- Without `look`, the classic and console screens are as they were.
- Games: a game with menus of its own (ejected, or drawn from scratch) that rebuilt Settings by hand over `settings.data` can pass its look instead.

## v57: each build's zip has its own name

- A build's zip is `<id>-<platform>-<first 12 characters of its sha256>.zip` in the rolling release and the index (`old-builds.mjs`), instead of `<id>-<platform>.zip` overwritten by every build. The launchers and Studio read the name from the index, so nothing else changes for them. Before, a launcher that hadn't heard of a new build yet downloaded it from the old link against the old build's size and checksum, and refused it ("Download is larger than 27 MB" for a growing Livefire beta). A beta promoted in Studio pointed at the beta's file in the same way, so the next beta push changed it.
- Publish deletes the build zips the index no longer lists once they were last uploaded more than 30 days ago (`KEEP_OLD_BUILDS_DAYS`), the old-style names included. A failure there is a line in the log, never a failed build.
- Publish then asks PushPlay's API to read the release now (`POST <apiUrl>/v1/repos/<owner>/<repo>/sync`; `apiUrl` is new in `brand.json`, from the launcher's), so a new build reaches players in seconds instead of at Studio's next check, at most 10 minutes later. No answer only means the usual wait.
- Games: nothing to change. The next push publishes the new names.
## v56: the game asks which button is A on a controller that could have it either way

- `input.js`: some controllers can have A at the bottom or on the right and give the same name either way. An 8BitDo in its Switch mode is a "Pro Controller" whether it is printed with Xbox letters or Nintendo ones, so its A came in as B on one and as A on the other, and nothing could tell which from the name. The first time a controller like that is used (its name says Nintendo, Pro Controller, Joy-Con, Switch or 8BitDo), a "Press A on your controller" card goes over the game, in plain DOM, so no game has to draw it. Whichever face button the player presses becomes `a` (X and Y follow), and the answer is kept in localStorage under that controller's name, so it is asked once per game. Meanwhile `input.asking` is true, onPause fires and that controller reaches the game as nothing; a tap on the card skips it for the session. `input.pads[i].swapped` says what was decided. `input.setFaceButtons('auto' | 'on' | 'off')` is the player's say: 'auto' asks (and, chosen again, forgets every answer), 'on' swaps every controller, 'off' none.
- `settings.js`: given `input` (`createSettingsScreen({ settings, audio, input })`), the screen has a **Swap A/B and X/Y** row (Auto, Off, On, saved as `settings.data.faceButtons`), in a new Controller section of the console look, and applies the saved choice when it is made. The templates pass `input`.
- Games: `update-runtime` brings both; then pass `input` to `createSettingsScreen`, or, with a settings screen of your own, offer the row and call `input.setFaceButtons` with the saved choice at startup.
- Each game remembers its own answers: the launcher and the app give every game its own storage. Asking once for every game would need them to keep the answers.

## v55: phones with a controller

- New runtime file, `device-gate.js` (`createDeviceGate(input, fit, { inputs })`), added to every game by `new-game` and `update-runtime`. On a phone or tablet with only its touch screen, a game that doesn't play by touch shows a card in front of its screens until it has one of its inputs: a phone held upright is asked to turn sideways, then the player is asked to pair a controller and press any button (a keyboard or mouse lets it in too, for a game that lists them). It reads `window.pushplay.device.kind` where the launcher or the app gives it, and the browser's pointer and screen size elsewhere, so it never shows on a Deck, a PC or a TV. A tap on it in a phone's own browser goes full screen and locks the screen sideways.
- Manifest: `phone` no longer needs `"touch"` in `inputs` when `"gamepad"` is there. Such a game plays on a phone with a controller paired; the PushPlay app already lists a Phone + Controller game with "Pair a controller to play". A `phone` game with neither is still a ✗; one without touch that isn't `landscape` gets a ⚠.
- New check pass for those games, the **phone pass with a controller** (in place of the touch-only phone pass): at 390×844 or 844×390 at 3×, a tap on the title with no controller must not start play (⚠, pointing at `device-gate.js`), then with a controller paired A must start play, the page being hidden must pause and Start must pause. Text under 32 px in the phone space is a ⚠ for them, not a ✗. A static ⚠ asks such a game to import `device-gate.js`.
- `fit.js`: pins the page's body (`position: fixed; inset: 0`). On a phone, a canvas wider than the screen before it is fitted (a 3D engine sizes its canvas to 1280×800 first) widened the page, so `innerWidth` read too large and the page stayed zoomed out after the phone turned (lesson issue #100).
- Games: nothing changes until `update-runtime`. The Phone label for a controller game also needs PushPlay's site to count `"gamepad"` where it now counts only `"touch"` (pushplay-studio).

## v54: menu looks with lanes and a part that scrolls

- `menu.js`: a look given with `menu.place({ look })` may have `lane(i, box)`. With `nav: 'row'` or `'grid'`, up and down then stay in the focused item's lane and wrap inside it; left and right still go to the nearest item of any lane. For a side rail beside a page of cards: down from the last card no longer jumps into the rail.
- A look may have `clip(i, box)`: the area a scrolling item shows in (nothing for an item that doesn't scroll). A click, tap or hover counts only inside it, and when the focus moves to an item that isn't wholly inside (arrows, stick, `menu.select`), the menu calls the look's `scrollBy(dx, dy, i)` with how far to scroll. The look keeps the scroll position.
- A look with neither behaves as before; the kit's own templates use neither.
- Games: nothing changes until `update-runtime`, and then only for a look that adds `lane` or `clip`.

## v53: button prompts that read on a light screen

- `prompts.js`: `drawPrompts` takes `ground`, the `#rrggbb` colour the prompts are drawn over. Where that colour is light, the chips are drawn in dark shades (the outline at 3:1 or more against the ground) and `color` defaults to a dark ink, so a light theme needs no dark plate under its legends. With no `ground`, or a dark one, every colour is as before. The coloured A/B/X/Y circles are the same on both.
- `party-lobby.js`: passes its backdrop (or, with none, the theme's ground) as `ground`, so the lobby's Join, Try again and Start prompts show on a light theme.

## v52: more fonts for covers, a game's own font, and an error for a font that isn't there

- `ART_FONTS` (`src/config.mjs`) goes from 5 families to 23, grouped by the kind of game they suit (cartoon, sci-fi, military, horror, fantasy, retro, serif, brush, condensed). Each is a pinned `@fontsource` package under the SIL Open Font License; `src/art/FONT-LICENSES.md` lists every copyright, and a test fails for a font added without a line there or under another licence. Only the Latin woff2 files of the listed weights are served (about 0.6 MB in all).
- Art may bring its own font: an `@font-face` in the SVG or HTML file that points at a font file in the game's repo. It always loaded; it is now documented and checked.
- New check, `src/art/fonts.mjs`: after the art's fonts load, each piece of text is judged by the first family it names. One that is neither bundled nor loaded from the file's own `@font-face` fails the build (✗) with the art file, the font and the bundled list; before, it was silently drawn in a fallback font. Text that names no font or a generic one is left alone. `art-shots` prints the same lines.
- `pipeline.mjs` and `art/shots.mjs` share one `fontFaces()`, so the build and `art-shots` can't drift.
- Games: a cover or hero that names a font the kit never had (`Impact`, `Arial`) now fails its next build. Switch to a bundled font or add the font file.

## v51: pause and resume in order, and sound that comes back

- `input.js`: a window pause (blur, hidden, `pagehide`, `freeze`) fires at once instead of on a `setTimeout(0)`, still once for events that arrive together. A resume could come before that timer ran (a quick alt-tab, a notification, a hidden tab whose timers are throttled, a page restored from the back/forward cache), so the game got resume then pause and stayed paused, with `audio.js` muted, until the next focus. Pause and resume now always come in the order they happen. A page restored from the back/forward cache (`pageshow` with `persisted`) or unfrozen (`resume`) resumes too.
- `input.js`: a key, tap or controller press that reaches the game ends a launcher pause (`input.paused`) whose resume never arrived, and fires `onResume`. While their menu is open, the launcher and the mobile app swallow keys and taps and hide the controllers from the game, so a press that gets through means the menu has gone. A phone's press (`addPad`) doesn't count: phones reach the game past the menu.
- `audio.js`: unlocks on `touchend` and `click` too (iOS). Once the sound has played, a context the browser suspends or interrupts (iOS for a call or Siri, headphones, the output device changing) is started again when its state changes, and when the page is shown, focused or restored, so a controller player gets sound back without a gesture. Before the first unlock only gestures try, as before.
- Games that update their runtime files: nothing to change. A game that worked around a muted master bus (unmuting while the page is visible and focused) can drop that.

## v50: a phone-camera game that asks for the device's camera

- The check finds `getUserMedia` in a game's own scripts and pages and, when the game's camera is on the phones, warns to add `"camera": "both"`. No runtime file changed.

## v49: the TV pass counts drawn frames

- The TV pass's frame time (condition 5) counts the frames a game draws, not the animation frames the page is offered. An animation frame counts when the game drew on a canvas in it (a 2D draw call, a WebGL `clear` or draw, an ImageBitmap transfer), so a game that caps itself at 30 by returning early from every other callback reads 30, and a page that asks for frames but never draws reads as slow. A page with no canvas (drawn with the DOM) is still counted by the frames it is offered. The frame-time line says "drawn frames a second".

## v48: `update-runtime` takes game ids and `--help`

- `update-runtime [id ...]` refreshes only the named games, as `check` and `dev` take ids; with none it updates every game, as before, and its last line names the games it updated. An id that isn't a game is an error that lists the games (the same helper as `check`, `gamesNamed` in `repo.mjs`).
- `--help` / `-h` prints the usage and the games it would touch, and changes nothing; any other option is an error that changes nothing. Before, it ignored every argument and updated every game, `--help` included.

## v47: menu templates

- New runtime file `ui-templates.js` (in `RUNTIME_FILES`, so `update-runtime` brings it to every game). `createUI({ template })` takes `'console'` (the standard look, still the default), `'marquee'`, `'storybook'`, `'party'`, `'cinematic'` or `'zen'`, or a template object of the game's own (`{ title, pause, results }`, each `(ctx, opts, ui)`; any it leaves out are the console's). Each template lays out the title, the pause screen and the results, wide and tall, from the game's theme. The design: https://claude.ai/artifact/BoeXbYtJqYfnt44fiuTrKQ
- `ui.js` (v47): the theme takes `logo` (an image or a function, drawn in place of the game's name), `radius`, `panel` (`flat` | `paper` | `glass`), `texture` (`grain` | `paper` | `scanline` | `none`) and `focus`, how a list marks its focused entry (`bar` | `soft` | `ring` | `line`; a `bar` on a rounded look is drawn `soft`, so an accent bar never bends round a corner); left out, each template uses its own. New helpers for templates: `ui.look`, `ui.radius()`, `ui.tall()`, `ui.safe()`, `ui.texture()`, `ui.panel()`, `ui.focusMark()`, `ui.name()`, `ui.usesLogo()`, `ui.defaultArt()`, `ui.readable()`, `ui.family()`, and `ui.status()` takes colours. The console's screens are unchanged.
- `menu.js` (v47): `menu.place({ ..., look })` gives a menu a template's look: the look says where each item sits and draws it, the menu still does every input. Its `nav` is `'list'` (as before), or `'row'` / `'grid'`, which move to the nearest item in each of the four directions (the Party tiles). New `menu.hovered`, `menu.row`, `menu.contentWidth`. A row of buttons (`direction: 'row'`) keeps its width whichever button is focused: the focused one no longer pushes the others along.
- `settings.js` (v47): the settings screen wears the ui's template and theme: its panel, corner radius, texture and focus mark, and words on the ground that stay readable (a theme of dark text for light cards). The console's is unchanged.
- `lobby.js` and `party-lobby.js` (v47) take `ui` (the game's `createUI`) or `theme`: the theme's colours and logo, the template's fonts. Their old options (`accent`, `ink`, `quiet`, `panel`, `font`) still work and win; with none of them, they look as before. `drawJoinBadge` takes `{ ui }` too. The online and party starters pass `ui`.
- `new-game --menus <template>` picks the starter's template; without it, `pickTemplate` (`menu-templates.mjs`) suggests one from what the game is (everyone on one screen: party; then its look and mood tags; then its genre; else the console). `pushplay menus [id]` says which template a game uses and which its `pushplay.json` suggests, and why. `pushplay eject-menus <template> [id]` writes the template's drawing code into the game's own `menus.js` and points `createUI` at it, for a game that wants to change its menus freely; `update-runtime` leaves that file alone.

## v46: a re-run publishes, and a slow 3D game gets time to start its online match

- **A re-run of a failed build now publishes.** The build job uploads its results with `overwrite: true`. Before, a run whose first attempt failed kept that attempt's results beside the re-run's, and the publish job downloaded the failed ones: the re-run's build was green and its publish said "✗ failed", every time, until a fresh run was started.
- **The two-copy online check asks before it calls the game state missing** (`stateArrived` in `pipeline.mjs`, `NET_ANSWER_MS`): the wait looks at the page once a frame, and a copy that takes a second or more over each frame could run it out with the state already there. Traced on GitHub's runners with a 3D game: 2 of 9 checks failed that way. The page is now asked directly first and gets 20 s to answer. A copy with no state fails as before, and one that never answers says so.
- **The two-copy online check waits longer where it has to** (`NET_START_MS`, `NET_STATE_MS` in `config.mjs`): once both copies are in a room, the host gets 30 s to start the match (was 10), and the second copy 10 s more for the first game state (was none, after the 3 s of play). A 3D game on a CI runner's software renderer draws a few frames a second with two copies open, and failed one build in three on builds that then passed unchanged. The waits end as soon as the copies meet, so a game that works is checked as fast as before, and one that never meets fails as before.

## v45: What's new is written in pushplay.json

- What's new comes from the manifest's new `whatsNew`, one line per version (`{ "1.4.0": "…" }`, ADR 0028): the index entry's `notes` is the line for the manifest's `version` (`whatsNewLine` in `whats-new.mjs`), and a game without one gets no `notes`. Git isn't read any more (kit 43 took the commit subject and kit 44 a merge's pull request title; `release-note.mjs` is gone): commit messages are written for developers, and every push made one.
- The check (`whatsNewAdvice`): a game with a `version` but no line for it gets a ⚠ and "What's new" on its list before sharing; a line that names a file, says WIP, TODO or FIXME, names an issue (`#12`), is a merge message, is only a version number or is under 12 characters gets a ⚠ saying so. `manifest.schema.json` is copied again from the launcher (`whatsNew`: up to 500 characters a line, 20 versions). `howToPlay` and `whatsNew` join the fields a misspelt one is matched to.
- `new-game` writes a starter line for its `0.1.0` ("The first playable version"), so a fresh game passes untouched and shows the format to follow with the next version.

## v43: screenshots and a clip for the game page

- The manifest's `art.screenshots` is the maker's now: up to 8 PNG, JPG or WebP pictures (`MAX_SHOTS`), and a new `art.clip`, one WebM of up to 15 s and 8 MB (`CLIP`, from `brand.json` `media`, a copy of the launcher's). New `howToPlay`: the game page's How to play lines. `manifest.schema.json`, `kit-index.schema.json` and `brand.json` are copied again from the launcher (`packages/shared`).
- The check (`mediaProblems` in `repo.mjs`): more than 8 screenshots, one that isn't a picture or isn't there, a clip that isn't `.webm`, isn't there or is over 8 MB are ✗. A web game with no screenshots gets a ⚠ and "screenshots" on its list before sharing.
- The build (`renderShot` in `pipeline.mjs`) fits each screenshot to exactly 1920×1200 (`SHOT`) as a JPEG (cover, centred), with a ⚠ when its shape is more than 2% off 16:10 (it is cropped) or it is smaller (it is scaled up), and copies the clip as it is. They are `__art/shot-N.jpg` and `__art/clip.webm` in the build, which the shipped manifest's `art.screenshots` and `art.clip` point at, and `<id>-shot-N.jpg` and `<id>-clip.webm` in the release, under the index keys `shot-1` … `shot-8` and `clip`. A static game's build leaves out their sources and `art/shots.json`. A game without screenshots of its own ships the controller pass's `__art/screenshot.png` as before, and every game still publishes `<id>-screenshot.png`.
- The index entry gains `notes` (What's new: from v45 the manifest's `whatsNew` line for the version; before, a line from git) and `howToPlay` (the manifest's lines).
- New command `screenshots` (`art/screenshots.mjs`, the shot list's format in `art/shot-list.mjs`): builds the game as the check does, plays each entry of `art/shots.json` in a fresh window at 1280×800 and 1.5× (so the PNG is 1920×1200) with the launcher's object and a controller the steps drive (`press`, `hold`, `stick`, `key`, `wait`, `snap`, `roll`), and saves `art/screenshots/<name>.png`; the entry with `record` is recorded with Playwright's screencast as `art/clip.webm` at 1280×800. Then it lists them in the manifest with `--yes` or when asked in a terminal, and otherwise prints what to add. The command line fetches the browser on its first run, as for `check`.
- `buildFiles` (step 1 of `buildGame`) and `asInLauncher` (the launcher's object and the frame clock every played page gets) are exported for it. No runtime file changed.

## v42: `update-runtime` for a TypeScript game

- `update-runtime` finds a game whose code is in `src/` by the runtime files there, not only by `src/game.js`, so a game with a TypeScript entry (`src/main.ts`) gets its files refreshed where they are. A game with runtime files in its own folder is treated as before.
- It gives a game phones when any source file under the code folder imports `phone-pads.js` (`.js`, `.mjs`, `.jsx`, `.ts` or `.tsx`, at any depth, as `./phone-pads.js` or `../phone-pads.js`), not only `game.js`.
- No runtime file changed.

## v41: a phone layout shaped like a whole controller

- `controller-layouts.js` (v41), a new shared layout, `gamepad`: two sticks (the right reads as `aimX`, `aimY`), A B X Y at the right edge beside the right stick, LT LB and RB RT along the top, Back (`select`) in the middle beside the pause button, which is its Start (`pressed('menu')`, as everywhere). For a game that needs both sticks and the face buttons, where `twin` has no face buttons and `classic` one stick. Hidden buttons leave no gap: the ones left in a group grow, two face buttons become the large pair, and with none the right stick has the side. Knocks press LT and RT, as on `twin`. Laid out for the smallest sideways phone and tested there in a real browser (`controller-fit.test.mjs`: no two controls touch, each at least 44px, the face buttons within a thumb of the right edge).
- `party.js` (v41) knows the name, so `party.controls('gamepad')` doesn't warn. It reads nothing new: `party.pad(id)` already had every button.
- In the gallery (`pushplay controllers`) and `new-game --party --controller gamepad`.
- Games that update their runtime files: nothing to change; `gamepad` is there to switch to.

## v40: the phone camera, held sideways, fits and shows the whole picture

- The join page (`relay-public/phone-camera.js` and `shell.css`, copies from pushplay): on a phone held sideways, the camera preview is as wide as the whole picture at the screen's height (about 57% of a phone's width, from 38%), so it no longer crops the sides of the picture, and the game's phone screen beside it keeps at least 260px. Held upright it is unchanged.
- `controller-layouts.js` (v40), the shared `camera` layout: it fits on every phone, sideways or upright, where its Start button and camera buttons used to run off the bottom. While the join page shows the preview, the layout leaves the picture to it: no dashed frame and no second Switch camera (the preview has one), with the advice ("Step back: …", in amber, or "All set" in green) under the prompt and the buttons at the bottom. The body-part chips show only while something is missing, and not at all on a very narrow screen, since the advice names what's missing. On a short screen the big button is a wide bar rather than a circle. With the preview hidden on a phone held sideways, the dashed frame sits beside the words and buttons. A last resort, the layout scrolls rather than cut anything off. Tested at phone sizes in a real browser (`camera-layout.test.mjs`).
- Games that update their runtime files: nothing to change.

## v39: a title menu that fits

- `ui.js` (v39): `ui.title` lifts the menu (never into the tagline) when its rows and the place for the focused row's description (v38's `menu.height`) would reach the status line or the screen's bottom edge. Since v38 a title menu with descriptions, chips and a `status` could run under the status line.
- Games that update their runtime files: nothing to change.

## v38: menu rows that keep still

- `menu.js` (v38): in `style: 'console'`, a row keeps its height and label size whether it is focused or not, so nothing moves as the focus does. The focused item's `description` (up to two lines) and `chips` show in a fixed place under the rows, reserved whenever any item has them, so the menu's height doesn't change either. New `menu.detailRect()` (that place) and `menu.height`. Row menus (`direction: 'row'`) and the classic look are unchanged.
- Games that update their runtime files: a menu with descriptions is now taller by that reserved place and its focused row shorter; nothing else needs changing.

## v37: a camera that's turned off stays off

- `party-camera.js` (v37): a phone's camera readings take the direct link, which doesn't keep order with the relay, so a reading sent just before the player turned the camera off could land after the "off" and show the camera as on again. The join page (`relay-public/phone-camera.js`, from pushplay) now numbers its state messages in the same sequence as its readings, and the TV drops any reading older than the latest state change.
- `phone-camera.test.mjs` waits for a reading that has the body rather than reading once: a slow build box misses the body for a moment, and the TV drops it after 0.3 s.

## v36: what the phone app would block

- The check serves a web build's pages with the phone app's content security policy (`phonePolicy` in `config.mjs`, a copy of `gameCsp()` in the launcher repo's `apps/mobile/src/game-host/serve.ts`) as **report-only**, so nothing breaks in the check or the launcher. Each kind of thing a phone would block (an inline `<script>` or `onclick`-style attribute, `eval()` or `new Function()`, an iframe, a connection elsewhere) is one ⚠ (`phoneBlocks` in `pipeline.mjs`), from the page's `securitypolicyviolation` events. `serve()` takes the policy as `policy`, sent on the `/` mount's HTML only.
- The starter's README (`template.mjs`) asks for genres and lists the runtime files from `RUNTIME_FILES`; `new-game` asks for a description and genres before sharing.

## v35: phones as cameras

- New runtime file `party-camera.js` (optional, like `motion.js`: `update-runtime` refreshes it where a game has the kit's copy). `createPartyCamera(party)` turns what each phone's join page sends (33 body points a reading, never a picture) into one camera per player, in the same shapes as a webcam tracker, timed on each phone's clock and smoothed.
- `party.js`, `controller.js`, `controller-layouts.js` (v35): readings arrive as `party.on('cam')` (relay and direct link); `party.toCamera()` for the clock check; `controller.camera`; the shared `camera` layout (status, where the player stands in the picture, which parts are in view; no knocks).
- The join page and the local relay (copies of pushplay#124): `relay-public/phone-camera.js`, `pose-wire.js`, `relay-pose.mjs` serving `/pose/v1/` from `~/.cache/pushplay/pose`. The phone screen under the camera preview is sized outright.
- The check: a game whose camera is on the phones (`"camera"` and `"phones"`, or the manifest's `camera`) must be a party game with `party-camera.js`. `new-game --party --controller camera`. `update-runtime` gives every party game `net.js`.

## v34: one pause button

- `ui.js`: `ui.pauseButton()` calls the launcher's `ownPauseButton()` the first time it draws, and the launcher stops showing its ≡ over that game: inside PushPlay a kit game had both its own pause button and the launcher's in the top-right corner. Launchers before pushplay's `ownPauseButton` ignore the call.

## v33: the standard screens

- New runtime files `ui.js` and `fonts.js` (added to `RUNTIME_FILES`, so `update-runtime` brings them to existing games, which keep their look until they use them). `ui.js` draws a game's title, pause panel and results in PushPlay's own look, themed per game (`createTheme`, the title's key-art callback, pause and results stats); `fonts.js` embeds Chakra Petch and IBM Plex (Latin, OFL 1.1) as data URLs, so nothing is fetched.
- `menu.js` (v33): `style: 'console'` rows (description, chips, verb, secondary items under a rule) and `direction: 'row'` buttons with the launcher's focus ring, stacking when they don't fit. `rect(i)` follows the layout, so the check still finds the first item. The classic look is unchanged and still the default for `createMenu`.
- `settings.js` (v33): `style: 'console'`, settings in sections (Sound, Display, Accessibility, the game's own) with every choice shown and the focused one explained; tall screens get tabs. Nothing runs off the screen any more: rows scroll inside the panel.
- The three starters (`static`, `online`, `party`) use them, with no prompt row along the bottom. Every size respects the TV pass's 15 px and a phone game's 32 px.

## v31: camera games

- `inputs` may hold `"camera"` (the device's camera watches the player), copied from the launcher's schema. PushPlay lets only such a game use the camera, after asking the player once per game.
- The check warns (⚠) about a game that lists only `"camera"`: it can't be played without a camera, and the check plays every game without one. Nothing else about a camera game is checked yet.
- `ci.mjs` still writes only the classic four into the index's `inputs`.

## v29–v30: a game lists the ways to play that suit it

- `inputs` may hold `"phones"` (a party game, or phones as controllers) and `"motion"` (the kit's `motion.js`, with `"phones"`) beside the classic four, and must hold at least one. The check errors on `"phones"` or `"motion"` the game doesn't take, and notes (⚠) a game that takes phones without listing `"phones"`.
- The controller and keyboard passes fail a game only when it lists that input, as the mouse pass already did; otherwise they note it. The "add a controller" nudge skips games that take phones.
- `ci.mjs` writes only the classic four into the index's `inputs` (`INDEX_INPUTS` in `config.mjs`): launchers before v30 read any other value as a broken index. Phones and motion reach it as `party`, `phonePads` and `motion`.
- `new-game --party` lists `"phones"`, and `--controller motion` adds `"motion"`; `--phones` lists `"phones"`.

## v28: art in four shapes

- Every build renders the art in four shapes (sizes in `src/brand.json` `art`, the launcher's are the source of truth; `ART_SHAPES` and `ART` in `config.mjs`): `cover` 720×500, `hero` 3840×900 (was 1920×450), and new `banner` 3840×640 and `landscape` 1920×1080. Each is `__art/<shape>.png` in the build, `<id>-<shape>.png` in the release and an `assets` key in the index; the shipped manifest's `art` points at all four, and native zips carry them in `__art`.
- `art.banner` and `art.landscape` (optional, in `manifest.schema.json`, checked like `cover` and `hero`): without them the hero's file is rendered again at their sizes, and with no art at all every shape comes from the screenshot (only the cover gets the title, which now sits at the bottom left).
- `renderArt` (`pipeline.mjs`, also used by `art-shots`): SVG and HTML open at the shape's own viewport. An SVG's root is sized to the viewport and, unless it sets `preserveAspectRatio`, its viewBox is cropped to cover the shape anchored at 50% 30%, the same as pictures (`object-fit: cover; object-position: center 30%`, was centred). So an old 1920×450 hero still fills the new 3840×900 one.
- The build warns (⚠) about any art PNG over 6 MB: phones skip art over 8 MB.
- `art-shots` renders every shape as the build does, and no longer throws on a manifest with `art.screenshots`.
- The starter's `art/hero.svg` is 3840×900 with its key visual in the middle 40% of the width and the top 55% of the height.

## v27: the TV pass, and what the labels are worked out from

- **The TV pass** (`tv-pass.mjs`, run from `pipeline.mjs` for every web build that has passed everything else). It decides whether a game earns the TV label, and it is the one pass that is **earned, not required**: its result never fails `buildGame`, the check's exit code or a build. It is `pass`, `fail` or `skipped`, and the check and the build print it (`tvLines`) as `TV label: earned`, `not earned` with one line per reason, or `not checked`, never with a ✗ or a ⚠. What a maker needs to know is in `docs/pushplay-build.md` under *TVs*; the decision is ADR 0023 in the pushplay.gg repo.
- It opens the game at `VIEWPORT_TV` (960×540 CSS px, DPR 2) with a launcher object whose `device` is `TV_DEVICE` (`{ kind: 'tv', performance: 'low' }`) and whose `onPause` really fires, and checks five things: (1) `gamepad` in `inputs`, or a party or `phone-pads.js` game, and Enter (the remote's OK) leaves the title for play, a lobby, or a screen that a paired virtual pad's A then leaves for play; (2) the app's pause (the `onPause` callbacks and `<slug>:pause`, which is what Back does on a TV) gives `state.screen === 'paused'`; (3) the largest canvas covers the window and no `fillText` is under `TV_MIN_TEXT_PX`; (4) `TV_RUNTIME_FILES` carry a header of `TV_RUNTIME_KIT` (26) or later, and a game with no runtime files doesn't draw the full 2× picture; (5) on a second visit, `TV_PLAY_MS` of play with `Emulation.setCPUThrottlingRate` at `TV_CPU_THROTTLE` doesn't trip the slow-session rule (`slowSession`: under `TV_SLOW_FPS` on average after `TV_SETTLE_MS`). The median and 95th-percentile frame time are reported either way.
- **The constants are first guesses.** `TV_CPU_THROTTLE`, `TV_PLAY_MS`, `TV_SETTLE_MS`, `TV_SLOW_FPS` and `TV_MIN_TEXT_PX` in `config.mjs` have not been measured against a real TV: they are tuned in Visual-Zone-Development/pushplay#70. `TV_SLOW_FPS` is the app's `SLOW_DEFAULTS.fps` (`apps/mobile/src/game-host/pad-shell.ts` in the launcher repo); `slowSession` says how the pass's window differs from the app's. The step runs on a build server, so it only catches a game that is far too heavy.
- **Condition 5 is report-only for a 3D game** (the owner's decision). The check draws WebGL with SwiftShader on the build server's CPU, far slower than a TV's graphics chip, so a three.js or Babylon.js game would be denied the label unfairly. When a canvas on the page has a WebGL context, the frame times are still measured and printed, but a slow result is not a reason and can't change the result; `frames.judged` is `false`, and the printed line ends "Measured, not judged: …". Conditions 1 to 4 apply as to any game, and a 2D canvas game is judged as before. Detection is in the page: the pass's init script wraps `getContext` on `HTMLCanvasElement` and `OffscreenCanvas` before the game's scripts run and notes every canvas that got a `webgl`, `webgl2` or `experimental-webgl` context (a canvas can't be asked later: `getContext` with another type returns null). Only a canvas that is on the page when asked counts, so a 2D game that probes for WebGL on a throwaway canvas is still judged. It is asked before the CPU is slowed and again after. Not seen: WebGL drawn in a worker on a transferred canvas (such a game is judged), and WebGPU.
- `build-results.json` keeps each game's TV pass as `tv: { result, frames, lines }`, where `frames` has `medianMs`, `p95Ms`, `fps`, `seconds`, `throttle`, `on` and `judged`; the `lines` go on the workflow run's summary.
- A game that plays with neither a controller nor phones fails at once and isn't played. A game that doesn't expose `window.__game.state.screen` can't show conditions 1 and 2, so it doesn't earn the label.
- `partyCheck` now ends by sending the party game the app's pause while its phones are playing and reports whether the pause menu opened (`back`). Only the TV pass reads it; it is never an error of the party check.
- **The release index** gains, per game, `passes: { tv: 'pass' | 'fail' | 'skipped' }`, `phonePads` (the game takes phones through `phone-pads.js`, whose own check fails the build when it is broken) and `motion` (it has the kit's `motion.js`, told by the runtime header: `usesMotion` in `repo.mjs`). Studio works the Plays on and Plays with labels out from them at ingest, so the names are fixed. An index from an older kit has none of them; no `passes.tv` reads as skipped (`tvPassOf`). `kit-index.schema.json` has the three fields, all optional. **That file is a copy of the launcher's**, and the launcher's `packages/shared/src/kit-index.ts` doesn't have them yet: add them there (`passes: z.looseObject({ tv: z.enum(['pass', 'fail', 'skipped']).optional() }).optional()`, `phonePads` and `motion` as optional booleans) before the schema is next copied from it, or the copy drops them.
- Nothing writes a `check-report.json`: the per-pass results are in the index, and in `build-results.json` between the build and publish stages.
- `KIT_SKIP_TV=1` leaves the pass out (`skipped`, which never earns the label). The kit's own end-to-end tests set it, because the pass adds about 25 seconds to every web game; the tests about the pass turn it back on. The frame-rate tests don't depend on the machine's speed: their fixture does work worth a set number of milliseconds of the machine it runs on, and the pass slows the CPU a set number of times.
- No runtime file changed, so `update-runtime` has nothing new for a game already on v26.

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
- `party-camera.js` (`templates/party-camera/`), the `camera` layout and the join page's `phone-camera.js`: **phones as cameras**. Each phone's join page tracks its player's body and sends only body points; the TV reads one camera per phone. Unit-tested in `party-camera.test.mjs` with a simulated body; end to end in `phone-camera.test.mjs` with two headless phones on Chromium's fake webcam (it fetches the pose files and MediaPipe's sample photo once, and skips offline).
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
