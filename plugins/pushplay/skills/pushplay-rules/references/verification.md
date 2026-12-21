# Verification

`pushplay` is the command the `pushplay-rules` skill gives you. `pushplay check` (with the game id in a workshop: `pushplay check <id>`) must pass before pushing. GitHub Actions runs the same check on every push.

## What `pushplay check` runs, by kind of game

It validates `pushplay.json`, builds the game, plays any web build headlessly and renders the art to PNG. It prints ✗ problems (the build fails; fix every one), ⚠ notes (read them; fix what applies) and the **absolute paths** of the rendered cover, hero and screenshot PNGs, which are in a scratch folder outside the repo. Open them.

The check runs the game with the launcher's object present (`window.pushplay`), so it judges what the game does **inside the launcher**. Code kept for the normal release behind `if (!window.pushplay) { … }` is not judged.

| Kind of game | How the check knows | What it does |
|---|---|---|
| **JavaScript on the runtime files** | `input.js` etc. with the runtime header sit next to `game.js` | Every pass (each fails the game only for an input `inputs` lists; for one it leaves out it is a ⚠ note): virtual gamepad at 1280×800; keyboard only (Enter, then Esc must pause); mouse only (menus by click, the on-screen pause button); touch (taps the title menu through `window.__game.titleMenu`); Start must give `window.__game.state.screen === 'paused'`; a 16:9 window at 2× pixels (1280×720 at DPR 2). The runtime's conventions are reported as ✗ or ⚠. |
| …with `phone` in the manifest | | Also the **phone pass**: touch only at 390×844 (portrait) or 844×390 (landscape) at DPR 3, menus by tap, the pause button, `visibilitychange` must pause, no text under 32 px in the phone space. `"orientation": "any"` runs both sizes. A phone game without `"touch"` in `inputs` gets the **phone pass with a controller** instead: at the same sizes, a tap on the title with no controller must not start play (⚠), then with a controller paired A must start play and `visibilitychange` and Start must pause; small text is a ⚠ there. |
| …with `"online": true` | | Also plays two copies together through a local relay. |
| …with `"party": true` | | Also brings headless phones that join by code, send input, must each see exactly their own `party.view(id)`, and one reloads to check it gets its seat back. |
| **Any other web build** (the game's own engine, or an engine's web export through `build.outputs`) | no runtime files | Must not crash, must not request the internet, must not open `alert` / `confirm` dialogs, must have no missing files, and must show a picture within 30 s (a loading screen counts). Pause and menu passes only report (⚠), never fail. Nothing in an exported folder is scanned. An `F10` binding in the game's own JavaScript is only pointed out. |
| **A native build** | `entry.<platform>` other than `web` | The entry must exist in its folder and be a real program for that platform (ELF, AppImage or `#!` script on Linux; `.exe` on Windows; the binary inside `.app/Contents/MacOS/` on Mac). It is not play-tested. |
| **No web build at all** | | `art.cover` and `art.hero` are required: there is no screenshot to generate them from. |

| **Any web build that passed** | | Last, the **TV pass**, which is earned and never fails the check: see below. |

For every game it fails on: missing `inputs`, an entry that doesn't exist, a `build.outputs` folder that doesn't exist. A missing or too-short `description`, missing `genres` and placeholder art are ⚠ notes, listed again at the end as what is left "before you share it": the game passes, but it isn't finished until they are done. Each tag on none of the lists is a ⚠ too (players never see it), and so is a mode or control word left in `tags`. For a web build, whatever the phone app's content policy would block (an inline `<script>`, `eval()` or `new Function()`, an iframe) is a ⚠: the game plays in the launcher but not on a phone. For a runtime-file game it also fails on an F10 binding, a pause that doesn't happen and a blank screen after 3 s; it warns on console errors, `localStorage` keys that don't start with the game id, `menu.js` not being imported, `input.attach` never being called and a missing `window.__game`.

If the headless browser can't be installed (some cloud sandboxes block the download; `pushplay setup` is the command that installs it), still do every other step, then push: the Actions run does the same check and its summary page lists the problems.

## The TV pass

Once a web build has passed everything above, the check plays it once more as a TV shows it, to decide whether it earns the **TV** label (what a TV lists). This pass is **earned, not required**: it never fails the check, never changes the exit code and prints no ✗ or ⚠. Its result is one of:

```
TV label: earned. Frame time with the CPU slowed 4×: median 16.7 ms, 95th percentile 16.7 ms (60 drawn frames a second over 18 s of play).
TV label: not earned. The game still passes and is published; it just isn't listed for TVs. Why:
  - <one line per reason>
TV label: not checked (<why>).
```

Don't treat "not earned" as a failed check. Tell the user what it says and ask whether the game is meant for a TV before changing anything: a phone-portrait game or a keyboard-and-mouse game is right not to earn it.

It runs at 960×540 CSS px and DPR 2 with `window.pushplay.device = { kind: 'tv', performance: 'low' }`. All five conditions must hold:

| # | Condition | How the pass checks it | The usual fix |
|---|---|---|---|
| 1 | Plays with what a TV has | `"gamepad"` in `inputs`, or `"party": true`, or `phone-pads.js` in the game. Then, with no controller connected, Enter (the remote's OK) on the title up to three times: `state.screen` must leave `title` for `playing` (or `lobby` in a party or online game). If it lands on another screen (one that asks for a controller), a virtual pad is paired and A must reach `playing`. | Build the title with `createMenu` and make its first item start play. List `"gamepad"` only if it really plays with one. |
| 2 | Back opens its menu | In `playing`, the pass does what the app does on Back: it calls the `onPause` callbacks of `window.pushplay` and dispatches `pushplay:pause`. `state.screen` must become `paused`. A party game can't reach play without phones, so the party check sends the same event while its headless phones are playing. | `input.onPause(() => { if (state.screen === 'playing') pause() })`, as the starters have. |
| 3 | Reads from the sofa | The largest canvas covers the 960×540 window (4 px of slack), and no `fillText` on a canvas in the page is under 15 px in game units of an 800-tall space, on any screen the pass reaches: the title, every screen the title menu opens (it reads `window.__game.titleMenu.items`, moves with the arrows and chooses each item with Enter, except Quit to library, value items and the focused item, which starts play and goes last; B, then Esc, must come back to the title, or the game is opened again), Settings from `window.__game.pauseMenu` when the title has none, play and the pause menu. The reason names the screen (`state.screen`) the small text was on. | `fitCanvas(…, { fill: true })` and the `screen-shapes` skill for bars; raise the font size for text (24 px is the rule for menus and HUD in [screens.md](screens.md); 15 is the floor). A screen only play leads to (results, a collection opened from them) isn't reached: check its sizes yourself. Text that pops in from a small scale counts while it is small, so draw it only once it would come out at 15 or more. |
| 4 | Follows the device hint | `fit.js`, `save.js` and `settings.js` (next to `game.js`, or in `src/`) carry `runtime v26` or later in their header. A game with no runtime files instead must not have a canvas of 1920×1080 pixels or more. | `pushplay update-runtime`, then look at the Settings screen (it gained a Graphics row in v26), check and push. |
| 5 | Isn't grossly slow | A second visit: started the same way, then the CPU is slowed 4× (CDP `Emulation.setCPUThrottlingRate`) for 20 s while a virtual pad moves the stick in a circle and presses A every 2.5 s (a lobby is left to wait). After the first 2 s, the frames the game draws must average 24 a second or more: an animation frame counts only if the game drew on a canvas in it (a 2D draw call, or a WebGL clear or draw), so a game capped at 30 by skipping every other callback reads 30. A page with no canvas is counted by the animation frames it is given. **Report-only for a game that draws with WebGL:** measured and printed, never a reason. | Do less on `settings.data.quality === 'low'` (the default on a TV): see *Performance* in [screens.md](screens.md), and the `performance-pass` skill. |

Read the frame-time line for what it is. The pass runs in headless Chromium on a build server, so it only catches a game that is far too heavy: it promises no frame rate on a streaming stick, and a game that passes can still be slow on a weak one. The 4×, the 24 frames a second and the 15 px are first guesses, to be tuned against real TVs.

**A 3D game's frame rate is measured, not judged.** The build server draws WebGL with a software renderer on its CPU, far slower than a TV's graphics chip, so a slow result there isn't held against the game. When a canvas on the page has a WebGL context (`webgl` or `webgl2`: three.js, Babylon.js, an engine's export), condition 5 is never a reason and never changes the result, and the frame-time line ends `Measured, not judged: this is a 3D (WebGL) game, drawn here by the build server's software renderer, not a TV's graphics chip. Real TVs decide: the app notes a game that ran slowly on one.` Conditions 1 to 4 apply as to any game. Don't tell the user a 3D game "passed on performance": say it earned the label, that its frame rate wasn't judged, and that it still needs to be light where `settings.data.quality` is `'low'` (*Quality* in [3d.md](../../pushplay-runtime/references/3d.md)), because the app on a real TV does measure it. A 2D canvas game is judged; so is one that only asks for a WebGL context on a canvas it never puts on the page.

`KIT_SKIP_TV=1 pushplay check` leaves the pass out (about 25 seconds per web game) while working on something unrelated. Run the check without it before pushing a change that could affect the TV label; the GitHub build always runs it.

## The matrix (a JavaScript game on the runtime files)

The check covers these headlessly; cover them for real too. Run the `input-walkthrough` skill first: it plays every screen and the gameplay with each input alone and reports what's broken where. It doesn't replace trying the game on a real device.

| Pass | How | Must be true |
|---|---|---|
| Controller (if `inputs` includes `"gamepad"`) | pad plugged into `pushplay dev`, or on the Deck / Legion Go | every screen; Start pauses; B never quits anything without a menu |
| Keyboard only (if `inputs` includes `"keyboard"`) | hands off the mouse, no pad | Enter starts, Esc pauses, Backspace backs, every action reachable, prompts show key names |
| Mouse only | hands off the keyboard | every menu by click; pause button works; gameplay if `inputs` includes `"mouse"` (the check's mouse-only pass backs the Keyboard & mouse label) |
| Touch | DevTools device mode (touch emulation) | every menu by tap; pause button; prompts say "Tap"; gameplay if `inputs` includes `"touch"` |
| Phone (games with `phone`) | DevTools device mode at 390×844 or 844×390, DPR 3, touch only; or `pushplay dev --host` and a real phone on the same Wi-Fi | menus by tap; on-screen controls where needed and hidden with a controller; text ≥ 32px; nothing under the notch or home bar; `visibilitychange` pauses and saves |
| TV (to earn the TV label) | `pushplay check` prints the TV pass; on a real TV, the PushPlay app with only its remote, then with a controller paired | OK on the remote starts the game from the title; Back opens the app's menu and the game is paused behind it; no bars; text readable from across the room; it doesn't crawl |
| Scaling | resize the window to 1920×1080 (a TV) and 1024×768 (an iPad), then DevTools device mode at DPR 2; the `screen-shapes` skill's script does every shape | fills the screen with no bars (`fill: true`), HUD on the real edges, menus centred, crisp text, no blur or clipping; a phone-portrait game draws a designed backdrop beside its play area |
| `pushplay check` | | passes; the screenshot shows real content; `window.__game.state.screen` exposed |
| Every screen, every input it lists | the `input-walkthrough` skill | every screen works with each input `inputs` lists, alone, or the report explains why not |

## Any other game

The check can't play it the way a player does, so do it yourself: start it with only a controller and reach every screen, pause it, and get back out to the library (a web game: its own menu calling `window.pushplay?.quit()`, or the launcher's menu; a native game: its own quit). List in `inputs` only what you saw work.

When a check fails and the cause isn't obvious, see [debugging.md](../../pushplay-runtime/references/debugging.md) and *When something is broken* in the `improve-game` skill.

## Running the check without a browser download

The check plays the game in a headless Chromium. Where one is already installed (a cloud session often has one), set `KIT_BROWSER` to its executable, for example `KIT_BROWSER=/path/to/chrome pushplay check`. Without a browser the check runs its static checks only and says so. A pass with that warning hasn't played the game.
