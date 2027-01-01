---
name: new-game
description: Create a JavaScript game in this repo (the repo's one game at its root, or one more in a workshop of many) that plays on a Steam Deck or Legion Go through the PushPlay launcher, on PCs with keyboard, mouse or touch, and, when asked for, on a phone or tablet (--phone). It interviews the user about the idea, writes a design brief, scaffolds the game on PushPlay's runtime files with pushplay new-game (in an empty folder or any repo), then builds the game and its cover and hero art. Use whenever the user asks to make, prototype or add a game, or to start a PushPlay game project. For a game made in an engine (Godot, Unity, GameMaker, a native binary) or any existing project, use port-game.
---

# New game

Follow the `pushplay-rules` skill; this is the step-by-step version. `pushplay` is the command the `pushplay-rules` skill gives you. Design material lives in the skills' `references/` folders: read framework.md (in the `game-design` skill's `references/`) and [complete-game.md](references/complete-game.md) before designing, and the others as needed.

**This skill scaffolds a JavaScript game on the runtime files** (`input.js`, `menu.js`, `fit.js`, `audio.js`, `save.js`, …). For a game made in an engine (Godot, Unity, GameMaker, a native binary, any existing project), build or export it with that engine, then use the `port-game` skill to set it up for PushPlay.

The aim is a **complete, fun game**, not a tech demo: design first, then build in milestones.

The specialist skills named below (`game-feel`, `level-design`, `game-audio`, …) are written for any web game. When one says "the game's menu system", "its save data" or "the project's checks", the `pushplay-runtime` skill gives the PushPlay calls, with a page per craft skill.

**One game, or a workshop.** Look before scaffolding:
- `pushplay.json` at the root: this repo already is one game. Improve it (`improve-game`), or, for a different idea, tell the user to start it in a new, empty repo (or a workshop).
- A `games/` folder: a workshop. The new game goes in `games/<id>/`; paths below are relative to it, and commands take the id (`pushplay check <id>`).
- Neither (an empty folder, or a repo that has never held a PushPlay game): ask once, in the first question round, whether this repo is for **this one game** (recommended when they mean to publish it on Discover) or a **workshop** for many (recommended when they'll keep asking for new games, e.g. from a phone; finished ones move out with the `promote-game` skill). For a workshop, add `--workshop` to `new-game`. `pushplay new-game` works in an empty folder or any repo: it adds the game's files and one workflow file (`.github/workflows/pushplay.yml`), nothing else. If the folder already holds other things (an app, a website), say what will be added and get a yes first.

## 1. Understand the request
List what the request already settles (genre, theme, 2D/3D, art style, players, feel, view, reference games). Don't ask about those again, but **recap them** at the top of the first question round ("Got it: a 2D frog platformer…") so the user can correct a wrong guess.
- **"Surprise me" / "just make something" / "you decide":** skip the interview. Pick a strong concept yourself (genre + twist + theme, see the `genres` skill), decide every *required* topic in [kickoff.md](references/kickoff.md) and the menu template (by the rule), and record each one as an assumption in DESIGN.md, then go to step 3.

## 2. Kickoff interview (required for every new game)
Follow [kickoff.md](references/kickoff.md). Ask with a question tool if you have one, otherwise in chat. Tailor every option to this idea and put your recommendation first, marked "(Recommended)". Give 2–4 options per question and at most 4 questions per call; the user can always type their own. **Use plain language** and, where your question tool can show a preview, use it to show what a choice means (palette and mood for a style, camera and controls for a view, the loop for a concept).

**Never start building until every required topic has an answer.** The required topics are:

| Round | Topics |
|---|---|
| 1. Shape | **Concept / genre** (for a vague request: pitch 3 concepts instead), **2D or 3D**, **art style**, **players** (solo / local 2–4 / online / party with phones), **where will it be played?** (Deck and PC, the default / phone portrait / phone landscape / TV party; see [phone.md](../pushplay-runtime/references/phone.md)) |
| 2. Play | **Feel** (multiSelect, up to 2), **camera / view**, **session and structure**, **like which game?**; swap in the online, party, local-multiplayer or phone follow-ups (player count, co-op or versus, phone controller; one thumb or two, stick and buttons or tap and swipe) when round 1 picked them |
| 3. Details | Only what's still open: audience and difficulty, assets (none / "I have files" → ask for the folder / CC0 / generate with the user's image API key if one is set, see [generated-art.md](../pushplay-runtime/references/generated-art.md)), sound and music, theme and name, progression, mouse/touch gameplay. Always **menus**: recommend the template the rule picks from the answers so far, offer one or two others that suit, and always offer **draw our own** |

Round 1 and round 2 answers often settle each other's topics; skip any question that's already answered. Three rounds maximum. Fill any remaining gaps with sensible defaults and list them as assumptions. If the user can't choose between two or three strong directions, offer the `prototype-sprint` skill: tiny playable versions of each, then grow the winner.

## 3. Research inspiration
Follow inspiration.md (in the `game-design` skill's `references/`): 2–3 reference games (any the user named first). Use a few web searches if available, otherwise the offline canon. Record borrow / change / avoid for each, and state the twist that makes this game its own. Keep it quick.

## 4. Write the brief and get approval
Pick a short, catchy name and a `kebab-case` id. Then:
1. `pushplay new-game <id> --name "<Name>"`, adding `--vite` for 3D or npm packages, `--online --players <min>-<max>` for online multiplayer, `--party [--controller <layout>|custom] --players <min>-<max>` for a party game on a TV with phones (a shared phone layout: `classic`, `pad`, `twin`, `gamepad`, `dpad`, `tap`, `swipe`, `slider`, `trackpad`, `choices`, `motion`; see [controllers.md](../pushplay-runtime/references/controllers.md)), `--phones` for any other game that should also take phones as controllers, and `--phone portrait` or `--phone landscape` for a phone game (the starter is then laid out in the 720×1280 or 1280×720 space, with `phone` set in the manifest; a game for the Deck and PC takes no flag and stays at 1280×800), and `--menus <template>` for the menu template the user chose (with **draw our own**, the template they'll start from). The starter already has title, pause and settings screens that work on every input; keep them and build the game around them. For **draw our own**, once the game's look is settled run `pushplay eject-menus <template>` and restyle its `menus.js` (or draw them from scratch), keeping *Menus of your own* in the `pushplay-rules` skill's [menus-and-exit.md](../pushplay-rules/references/menus-and-exit.md). Remove the row of button prompts the starter draws along the bottom of its title, settings and play screens (see *Input hints* in the `pushplay-rules` skill's [controls.md](../pushplay-rules/references/controls.md)). The runtime files it copies (`input.js`, `menu.js`, `fit.js`, `audio.js`, `save.js`, `settings.js`, `prompts.js`, `touch.js`, plus `net.js` and `lobby.js` for `--online`, `net.js`, `party.js`, `party-lobby.js`, `qr.js`, `controller.js`, `controller-layouts.js` and `phone-menus.js` for `--party`, and `phone-pads.js` with its party files for `--phones`) are never edited. It also adds the workflow file (`.github/workflows/pushplay.yml`) if the repo has none. If the folder isn't a git repo, `git init` it; the games build and reach PushPlay once it is pushed to GitHub.
2. The first `pushplay check` installs the headless browser it plays games in; run `pushplay setup` if it asks (if the download is blocked, carry on: GitHub Actions runs the same check after a push).
3. Copy [DESIGN.template.md](references/DESIGN.template.md) to `DESIGN.md` and fill it in:
   - The **Kickoff** table holds every interview answer (or assumption), including the *Devices* row (the space and the Plays on and Plays with labels it should earn).
   - Every one of the 8 formal elements is decided.
   - Each fun target maps to concrete mechanics and juice.
   - The **choice the player keeps making** is named (or the brief says why this game needs none), and each main mechanic has what to build first, its trap and a test question.
   - Scope is split into v1 and stretch (v1 = one sitting; cut to ≤ 3 core systems).
   - The **Definition of done** is tailored from complete-game.md.

Show a compact summary (pitch, feel, loop, view, controls, look, players, v1 scope, assumptions) and ask **Build it / Change something**. This is the only gate: after approval, work autonomously to the end.

## 5. Build in milestones
Run `pushplay check` after each milestone and fix every ✗.

1. **Core loop.**
   - Put all gameplay numbers in a `TUNING` object at the top of `game.js` (`src/game.js` for `--vite`).
   - Keep the starter's skeleton: `fitCanvas(...)`, `input.attach(canvas, W, H)` with the same size (1280×800, or the phone space), `input.update()` first in the frame, `state.screen` with the names `title | playing | paused | settings | gameover`, `window.__game = { state, TUNING }`, and `input.onPause(...)` switching to `paused`.
   - Add the `?debug` overlay ([debugging.md](../pushplay-runtime/references/debugging.md)). For a 3D game, have it show the graphics tier from the start, so the software-renderer check shows which look it is judging at every milestone.
   - Map gameplay to buttons from the table in the `pushplay-rules` skill's [controls.md](../pushplay-rules/references/controls.md): `b` is a normal action button; `menu` is only pause. Game-specific key aliases via `input.extendKeys`.
   - Get the core verb feeling good: pass the **30-second fun test** in framework.md before adding content. Use `camera` for anything that scrolls or is 3D, `physics-feel` for collisions, bouncing or vehicles, and `enemy-ai` for enemies and CPU opponents.
   - **Local multiplayer:** use the `local-multiplayer` skill (join screen, `input.pads[i]`, shared camera).
   - **Phone game (`--phone`):** read [phone.md](../pushplay-runtime/references/phone.md) first. Lay out from `W`/`H` and `fit.safe`, HUD at the top and read-only, text ≥ 32 px, controls in the thumb zones; use the `touch-controls` skill for the touch scheme (`touch.js` for a stick and buttons, hidden by itself when a controller is used) and keep every verb playable with a controller and a keyboard where they suit the game (list only what works in `inputs`). `input.onPause` must pause from every playable screen (the phone's screen lock fires it).
   - **Online:** read [multiplayer.md](../pushplay-runtime/references/multiplayer.md) first. The host runs the rules in `hostUpdate()` and writes `net.state`; everyone draws `net.view`. Keep the template's title → lobby → playing flow with `state.screen` exposed; `menu` still opens the `menu.js` pause menu (Resume, Settings, Leave game) but it only stops your controls, since the host keeps the world running. Never edit `net.js` or `lobby.js`. Secrets go in `net.privateView(id)`, never `net.state`. Use the `online-netcode` skill to make it feel good despite the delay.
   - **Party:** read [party.md](../pushplay-runtime/references/party.md) and [controllers.md](../pushplay-runtime/references/controllers.md) first. The TV runs everything: read each player through `party.pad(id)` and `party.on('msg')`, write `party.public` for every phone and `party.view(id)` for one phone (never secrets in `public`). Phones show a shared layout, switched per phase with `party.controls(...)`; build a custom `controller.html` only for what no layout does. Look at it on a real phone with `pushplay dev`. Never edit the party runtime files. Use the `party-phone-screen` skill for the phone side.
   - **Phones as controllers (`--phones`):** read [controllers.md](../pushplay-runtime/references/controllers.md). Keep the "Connect a phone" screen from the title and pause menus, pick the layout that fits the game (`phones.controls(...)`), and read input as usual: each phone is a pad in `input.pads`.
   - If the user supplied assets, import them per [assets.md](../pushplay-runtime/references/assets.md). For 3D, follow [3d.md](../pushplay-runtime/references/3d.md).
2. **Complete game.** Use the `level-design` skill for levels, waves and the difficulty ramp, `game-audio` for SFX and music, `game-ui` for the HUD, onboarding and results screens, `boss-design` for a boss or finale, `progression` for the meta loop (unlocks, upgrades, daily seed), and `dialogue` when Narrative or Fantasy is a fun target. With several of one kind (levels, areas, characters, vehicles), finish **one** first and build the rest from it; for models and areas, have a critic that didn't build them score each one (the critic brief in the `model-asset` skill), and record every mistake it catches in STYLE.md's *Mistakes to avoid*. Work through the Definition of done: onboarding by doing, difficulty ramp with something new every 30–60s, retry in one press, best score, progression or variety; title / pause (Resume, Restart, Settings, Quit to title) / game-over / settings screens on `menu.js` and `settings.js`; SFX + music through `audio.js` obeying the sliders; `save.js` under `<id>-save-v1`, saved on pause and in `input.onPause`; reduced shake and text size honoured.
3. **Polish.** Use the `game-feel` skill. Add juice aimed at the fun targets: the biggest effects on the biggest moments, with capped particles, all skipped when `reducedShake` is on. For a 3D game, run the `lighting-pass` skill before the art: bake the static world and set the tiers, so the look is judged on its real light (for Babylon.js, the `babylonjs-scenes` skill too).

**Self-review** before moving on to art: run the `playtest` skill to check the difficulty curve and pacing, `accessibility-audit` for the Accessibility items, and `performance-pass` on the heaviest moment, then re-read DESIGN.md and tick off every Definition of done item. Build anything missing, or list it as a known gap.

## 6. Controls, manifest, art
[manifest.md](../pushplay-rules/references/manifest.md) has the field-by-field rules for `pushplay.json`, and `cover-art` the art.

- **Verification matrix.** Run `pushplay dev` and do each pass with only that input; every one must pass:

  | Pass | How | Must be true |
  |---|---|---|
  | Controller | pad plugged in, or on the Deck / Legion Go | every screen works; Start pauses; B never quits anything without a menu; any in-place hint shows button names |
  | Keyboard only | no pad, hands off the mouse | Enter starts, Esc pauses, Backspace backs, every action reachable; any in-place hint shows key names |
  | Mouse only | hands off the keyboard | every menu by click; the on-screen pause button pauses; gameplay too if `inputs` includes `"mouse"`; cursor visible in every menu |
  | Touch | Chrome DevTools → device toolbar with touch emulation | every menu by tap; pause button; no button prompts shown; gameplay too if `inputs` includes `"touch"` |
  | Phone (if `--phone`) | device mode at 390×844 or 844×390, DPR 3, touch only | menus by tap; thumbs don't cover the action; nothing under the notch or home bar; on-screen controls vanish with a pad; a hidden page pauses |
  | Scaling | resize the window to 1920×1080 and 1024×768, then device mode at DPR 2 (or the `screen-shapes` skill's script) | fills the screen with no bars, HUD on the real edges, menus centred, text crisp, nothing clipped or blurry |
  | `pushplay check` | | passes: gamepad, keyboard-only, mouse-only, touch, Start → `__game.state.screen === 'paused'`, a 16:9 window at DPR 2, and the phone pass for a phone game |

  Also confirm: menus use `menu.js`; pause menu is Resume / Restart / Settings / Quit to title; Settings is reachable from title and pause; no `F10`, Start+Select or held-Esc binding; no hard-coded button names (`input.label`, `drawPrompts`); nothing needs hover, a double-click, a scroll wheel or text entry; `window.__game.state.screen` is exposed.
- **Manifest:**
  - `description`: what you do and why it's fun, 1–3 sentences.
  - `players`, `version`.
  - `genres` (the check notes their absence; never ship without them): 1–3 from the list in the build guide's *Genres, modes and tags*; `modes` for every way it's played together (`online-coop`, `local-versus`, `phones`…); and optionally `tags` from the curated list only (the check names any word that will be dropped).
  - `inputs` (required): the inputs the whole game is playable with; drop `"mouse"` or `"touch"` only when gameplay genuinely can't, and say so on the title screen.
  - `online` if the game is networked (the `--online` scaffold sets it), or `party` for a party game (`--party` sets it), or `phone: { orientation }` for a phone game (`--phone` sets it; it needs `"touch"` in `inputs`, or `"gamepad"` for a controller game that plays on a phone with a controller paired: *Phones with a controller* in the `pushplay-runtime` skill's phone.md).
- **Art** (use the `cover-art` skill):
  - `art/cover.svg`: 1232×706, big title.
  - `art/hero.svg`: 3840×1240, no text, key visual in the middle 40% of the width and the area 20–60% down, lower left dark. The build draws the banner (3840×640) and the landscape (1920×1080) from it.
  - Both use DESIGN.md's palette, font and hero object; see the style's sheet in the `art-styles` skill.
- **Check and review:** run `pushplay check`, then **open the PNGs it lists** (the four art shapes and the screenshot; if the screenshot doesn't show real gameplay, see *The library screenshot* in the `cover-art` skill):
  - Does the cover read at thumbnail size?
  - Is the title legible?
  - Do the banner and the landscape still show the hero's key visual whole?
  - Does the screenshot show real gameplay or the title?

  Refine and re-run until all of them look good.

## 7. Ship
Update DESIGN.md if the design drifted (set Status to shipped, add a Changelog entry). Use the `release-notes` skill for the player-facing notes, and put the first one in `whatsNew` for the game's `version` (the game page's What's new). Commit (`Add <Name>`).

The game reaches PushPlay through GitHub, so it has to be in a repo there. Don't assume the user knows GitHub or has an account: if `git` has no GitHub sign-in on this computer (a push is refused, or `gh auth status` fails), explain in one sentence that GitHub is a free website that stores the game's files and that PushPlay gets the game from it, send them to https://github.com/signup to make an account (no card), and walk them through signing in on this computer one step at a time before going on. If the folder has no GitHub remote, say so in plain words and ask the user (with a question tool if you have one) whether to create a repo for it on their account (private is fine) or whether they will; never assume one exists. Then push.

Tell the user:
- the name, the pitch and the controls
- what feel the game aims for, and any known gaps
- how to see it, step by step, the first time: open PushPlay (on a Steam Deck, a Legion Go or a PC; in the phone app it is **Library → Add game**), choose **Add game → Connect GitHub**, sign in with the code it shows, and pick the game's repo in **My repositories**. It is in the **Library** from then on, once GitHub has finished building it (a couple of minutes), and every later push updates it by itself
- which Plays on and Plays with labels it earns (a phone game: Phone as well)

Then suggest they play it and come back with feedback, or with "improve <name>". Give 2–3 specific things to notice while playing, e.g. "does minute two get boring?" or "is the dash satisfying?".
