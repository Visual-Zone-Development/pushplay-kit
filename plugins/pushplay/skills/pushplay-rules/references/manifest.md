# The manifest (`pushplay.json`)

`pushplay` is the command the `pushplay-rules` skill gives you. `pushplay.json` sits at the root of the game: the repo root (next to `index.html`, `project.godot`, `Cargo.toml`, …), or `games/<id>/` in a workshop. The launcher reads it first for every repo. `pushplay new-game` writes a starter for a JavaScript game; for an existing game in any engine you write it by hand (the `port-game` skill sets the rest up). It is validated against the schema at the `$schema` URL, which rejects fields it doesn't know.

```json
{
  "$schema": "https://raw.githubusercontent.com/Visual-Zone-Development/pushplay-kit/v1/schema/manifest.schema.json",
  "id": "star-courier",
  "name": "Star Courier",
  "description": "Pilot a tiny courier ship through an asteroid field, grabbing parcels before the clock runs out.",
  "version": "1.0.0",
  "entry": { "web": "index.html" },
  "art": { "cover": "art/cover.svg", "hero": "art/hero.svg" },
  "controls": "gamepad",
  "inputs": ["gamepad", "keyboard", "mouse", "touch"],
  "players": "1",
  "genres": ["arcade"],
  "tags": ["space", "neon"],
  "online": false,
  "phone": { "orientation": "landscape" }
}
```

A game with its own build adds where its finished files are (any engine; here a web export and a Linux build):

```json
  "entry": { "web": "index.html", "linux-x64": "game.x86_64" },
  "build": { "outputs": { "web": "export/web", "linux-x64": "export/linux" } },
  "launch": { "linux-x64": { "args": ["--fullscreen"], "env": { "NAME": "value" } } },
  "web": { "isolated": true }
```

**Read the game before writing about it.** Read `DESIGN.md` if the game has one and play the game (`pushplay dev` for a JavaScript game) or look at the check's screenshot. Every field describes what the game really does today: an input in `inputs` that gameplay doesn't support, or a tag for a mode that isn't built, is a bug a player will hit.

## Fields

| Field | Rule |
|---|---|
| `id` | **Required.** Lowercase letters, digits and dashes, up to 64 characters, starting with a letter or digit; in a workshop the same as the folder name. **Never change it**: players' saves and the game's listing follow it. |
| `name` | **Required.** The title as players see it, up to 80 characters. |
| `entry` | **Required** (optional with `release`). The file that starts the game, per platform: `web`, `linux-x64`, `linux-arm64`, `windows-x64`, `darwin-arm64`, `darwin-x64`, no other keys. `{ "web": "index.html" }` for every game on the runtime files. With `build.outputs`, each is a path **inside that platform's output folder**, not from the repo root. A native entry must be a real program: an ELF binary, an AppImage or a `#!` script on Linux, an `.exe` on Windows, the binary inside `Game.app/Contents/MacOS/` on Mac. |
| `release` | In place of a build: play the zips on the repo's normal GitHub releases, with nothing built for PushPlay and no workflow file. `true` finds each platform's zip by its name; `{ "linux-x64": "Game-*-linux.zip" }` names them (`*` for the part that changes). Never together with `build`. Then only `id`, `name` and `release` are required: `entry` is for a zip that holds more than one program, and the check only advises on the rest. Art must be PNG, JPG or WebP unless the workflow file is added. |
| `inputs` | **Required by the check**, which plays the game by them. What the whole game, gameplay included, can be played with: any of `"gamepad"`, `"keyboard"`, `"mouse"`, `"touch"`, `"phones"` (a party game, or phones as controllers), `"motion"` (the kit's `motion.js`, with `"phones"`) and `"camera"` (the camera watches the player; PushPlay asks the player first, see *Camera games* in the build guide), each once, at least one. List only what the game really plays with, and pick what suits it: most games have `"gamepad"` and `"keyboard"`, and `"mouse"` and `"touch"` where gameplay works with them. Leave one out only when the game genuinely doesn't make sense with it, and then say so on the title screen ("Needs a controller or keyboard"). A game played with phones (`"party": true`, or phones as controllers) lists `"phones"`, and a motion game `"motion"` too; one played with phones alone lists just those, `["phones", "motion"]` for a motion game where you swing your phone. The check fails a listed input that doesn't work (and `"phones"` or `"motion"` the game doesn't take), only notes (⚠) one that isn't listed, asks a game that takes phones to list `"phones"`, and nudges a game without phones to add `"gamepad"`. |
| `description` | Asked for with a ⚠ (at least 20 characters); a finished game has one. See *Writing the description, genres and tags*. |
| `genres` | Asked for with a ⚠; a finished game has them. 1–3 from the build guide's list, the main one first. See below. |
| `modes` | How it's played together: `single`, `local-coop`, `online-coop`, `local-versus`, `online-versus`, `phones`. List every one that applies. |
| `tags` | Optional: up to 8 words from the curated list (mood, look, setting, play). A word on no list is dropped and the check names it. See below. |
| `version` | Bump it on every notable change (`1.0.0` → `1.1.0` for something a player would notice, `1.0.1` for a fix or a change to the description, tags or art), with a line in DESIGN.md's Changelog. Online games: only builds with the same version play together, so bump it whenever the netcode changes. Each bump a player would notice also gets its line in `whatsNew`. |
| `art` | `cover` (720×500, with the title) and `hero` (3840×900, no text), and optionally `banner` (3840×640) and `landscape` (1920×1080), both without text: `.svg`, `.html`, `.png`, `.jpg` or `.webp` paths inside the game folder, made with the `cover-art` skill. Without their own, the banner and the landscape are drawn from the hero's file at their sizes, so its key visual goes in the middle 40% of the width and the top 55% of the height, with the lower left dark and free of text. Placeholder art is a ⚠, and so is a rendered shape over 6 MB (phones skip art over 8 MB). A game with a web build and no art gets every shape generated from a screenshot (⚠); **a game with no web build needs `cover` and `hero`**. `screenshots`: the game page's pictures, up to 8 `.png`, `.jpg` or `.webp` files in the order shown, taken at 1920×1200 (the build fits each to exactly that, cropping another shape with a ⚠); `clip`: one `.webm` of up to 15 s and 8 MB. `pushplay screenshots` takes both from `art/shots.json` and lists them here (the `cover-art` skill, section 4). A web game without screenshots is a ⚠ before sharing. |
| `whatsNew` | What's new on the game page, one line per version: `{ "1.4.0": "A shooting range to warm up in, and faster menus" }`. Whenever you raise `version` for something a player would notice, add its line, in a player's words: what they will see or feel, never file names, code, issue numbers, "WIP" or the commit message. Up to 500 characters; keep the older lines (up to 20 versions). The build publishes the current version's line and never reads git. |
| `channels` | Other versions players can add beside the main one, up to 8: `[{ "id": "beta", "name": "Beta", "about": "New changes first. May break.", "branch": "beta" }]`. Each follows a `branch` (pushes to it publish to their own release, `pushplay-<branch>`) or releases (`prerelease`, `tag`, `release`), not both. See [Other versions](#other-versions-a-beta-before-the-default-branch). |
| `howToPlay` | The game page's How to play card, up to 12 lines: `{ "action": "Jump", "gamepad": "A", "keyboard": "Space", "touch": "Tap" }`. `action` is required (up to 40 characters); `gamepad` names a button by its place on the pad (`A` `B` `X` `Y` `L1` `R1` `L2` `R2` `LS` `RS` `L3` `R3` `DPAD` `START` `SELECT`; `A` is the bottom face button), `keyboard` and `touch` are words (up to 40 characters). Write the actions a new player needs, in the game's own words, and only inputs the game lists. |
| `controls` | `"gamepad"` once the game works with a controller (every game on the runtime files); `"keyboard-mapped"` only for an existing game with no controller support yet. |
| `players` | `"1"`, or a range like `"1-4"` or `"2-4"`. |
| `online`, `party` | `true` only for a game scaffolded with `--online` (it may then connect to the relay) or `--party`. |
| `phone` | Only for a game laid out in a phone space: `{ "orientation": "portrait" \| "landscape" \| "any" }`, matching the size passed to `fitCanvas` (720×1280, 1280×720, or both). `inputs` must then include `"touch"`. Leave it out of a 1280×800 game, unless the game plays on a phone with a controller: then `{ "orientation": "landscape" }` with `"gamepad"` and no `"touch"` in `inputs`, and `device-gate.js` in front of its screens (*Phones with a controller* in [phone.md](../../pushplay-runtime/references/phone.md)). |
| `build.outputs` | For a game whose own build makes the files: the finished folder per platform, same keys as `entry`, as paths from the game's root. **Every platform in `entry` needs a folder here and every folder here needs an `entry`.** The folders are committed, made by `build.command`, or unpacked from an artifact the repo's own workflow uploaded (the `port-game` skill has the workflow). |
| `build.command` | A command run in the game's folder before packaging, in place of the npm `build` script (up to 1000 characters), with `PUSHPLAY_BUILD=1` in its environment. |
| `build.preset`, `build.output` | `"vite"` or `"static"`, nothing else (there is no engine preset). `{ "preset": "vite", "output": "dist" }` is what `--vite` scaffolds; `"static"` ships the folder as it is even when `package.json` has a `build` script. With no preset, a game with an npm `build` script is built with it, and `output` names its folder when that isn't `dist`. |
| `launch` | Per native platform: `{ "args": [...], "env": { ... } }`, the arguments (up to 32) and environment the launcher starts that build with. Use it instead of changing the game's own defaults. |
| `web` | `{ "isolated": true }` serves the web build cross-origin isolated, for engine exports that use threads (SharedArrayBuffer). Everything the page loads must then be the game's own files. |
| `movedFrom` | Written by `pushplay promote`. Never add or edit it by hand. |

## Writing the description, genres and tags

- **Description:** 1–3 plain sentences, written for a player reading the library: what you do, and what makes it fun. Not a feature list, no "A game where you…", no engine or tech words. 20 characters is the floor, not the goal.
- **Genres:** 1–3 from the list in the build guide's *Genres, modes and tags* (also `schema/categories.json`), the main one first. Players browse by them.
- **Modes:** every way it's played together (`local-coop`, `online-versus`, `phones`…). Never put `co-op`, `multiplayer` or `party` in `tags`.
- **Tags:** only words from the curated list: mood (`cozy`, `funny`), look (`pixel-art`, `neon`), setting (`space`, `fantasy`) and play (`roguelike`, `physics`). Anything else, like `3d` or `score attack`, is dropped; controls go in `inputs`.

## Other versions: a beta before the default branch

The default branch is what everyone plays. To try a change in the launcher first, without publishing it to everyone:

1. Push the change to a branch named `beta`. With the workflow file it publishes to its own release, `pushplay-beta`; no manifest change is needed for that.
2. List it in `channels` **on the default branch too** (the row above), so it is offered by name with its `about` line. A change that only adds the entry is a patch version with its own `whatsNew` line.
3. In the launcher the player adds it from **Version** on the game's page. It is its own game in their library, with its own saves, and updates on its own.
4. When the change is approved, merge the branch into the default branch. Leave `beta` where it is between rounds: players who chose it keep it.

- **Online games:** only builds with the same `version` play together, so a beta at a newer version never meets the main one. That is usually what you want while testing.
- **No build started for a new branch?** A branch created at a commit that was already built can start none. Start the workflow once by hand (Actions → PushPlay → Run workflow, on that branch); later pushes build by themselves.
- **A failed build that passes on a re-run** publishes with kit 46 and later. With an older workflow tag, start a fresh run instead of re-running the failed one.

The build guide's "Other versions: channels" has every field.

## Which fields for which kind of game

On top of `id`, `name`, `description`, `version`, `art`, `controls`, `inputs`, `players` and `genres`, which every finished game has:

| Kind of game | `entry` | `build` | Also |
|---|---|---|---|
| JavaScript on the runtime files | `{ "web": "index.html" }` | none (`{ "preset": "vite", "output": "dist" }` in a `--vite` game) | `phone`, `online`, `party` when they apply |
| JavaScript with its own build | `{ "web": "index.html" }` | none if the npm `build` script writes `dist`; else `output`, or `command` for a different command | guard normal-release-only code with `if (!window.pushplay)` |
| An engine's web export | `{ "web": "index.html" }` | `{ "outputs": { "web": "<export folder>" } }` | `"web": { "isolated": true }` if the export uses threads |
| Web and native | `web` plus one key per native build | `outputs` with the same keys | `launch` for native arguments; `web.isolated` if needed |
| Native only | one key per build (`linux-x64` for a Steam Deck) | `outputs` with the same keys | `art.cover` and `art.hero` are required; `launch` if needed |
| Plays from its normal releases | optional | none: `release` instead | only `id`, `name` and `release` are required; PNG, JPG or WebP art |

Where each plays, so the user isn't surprised: a web build plays everywhere, and the phone app and Discover take web builds only. A native build plays only on the system it was built for; a Windows-only game does not run on a Steam Deck in PushPlay.

## Plays on and Plays with: labels are earned, not typed

PushPlay derives two lists from the manifest and the check's passes: **Plays on** (which screens the game plays on) and **Plays with** (how it is controlled). If a label is missing, the fix is in the game (or in `inputs`), never a field you add.

A game plays on a device when the screen matches and the device has one of its controls. A phone has touch; a tablet touch and phones; a TV phones; a handheld its controller and phones; a desktop a keyboard and mouse, and phones; each also a controller once one is paired. So a game with only `"gamepad"` is listed on a tablet or a TV with "Pair a controller to play", and a keyboard-and-mouse game isn't shown as playable on a Steam Deck.

| Plays on | What earns it |
|---|---|
| **PC & handheld** | A green controller pass, or green keyboard-only and mouse-only passes: every game on the runtime files. |
| **Tablet** | `"touch"` or `"gamepad"` in `inputs`. |
| **Phone** | `phone` set, `"touch"` or `"gamepad"` in `inputs`, and a green phone pass at 390×844 or 844×390, DPR 3: touch only, or with a controller paired for a game that leaves out `"touch"` (*Phones with a controller* in [phone.md](../../pushplay-runtime/references/phone.md)). The `mobile-port` skill gets a touch game there. A party game doesn't earn it: phones join one as controllers. |
| **TV** | A green TV pass, the one part of the check that is earned and can't fail a build: at a TV's 960×540 the game plays with a controller or phones, the remote's OK gets it going, Back opens its pause menu, it shows no bars and no tiny text, its runtime files are v26 or later, and it isn't grossly slow with the CPU slowed (a 3D game's frame rate is measured there but not judged). The check prints why when it isn't earned: see *The TV pass* in [verification.md](verification.md). |

| Plays with | What earns it |
|---|---|
| **Controller** | `"gamepad"` in `inputs` and a green controller pass. |
| **Keyboard & mouse** | `"keyboard"` and `"mouse"` in `inputs`, with the check's keyboard-only and mouse-only passes green. |
| **Touch** | `"touch"` in `inputs` and a green touch pass. |
| **Phones as controllers** | `"party": true`, or a game with `phone-pads.js` whose phone check is green. |
| **Motion** | A game that takes phones and has the kit's `motion.js` (swings, tilt). |

## What the check says, and the fix

Run `pushplay check` (with the game id in a workshop) and read what it prints about the manifest. A ⚠ is a note ("Before you share it…"): the game passes, but isn't finished until it is done.

| Message | Fix |
|---|---|
| ⚠ `add a "description" of 1–3 sentences` / ⚠ `add "genres"` | Write them as above. |
| ⚠ `… isn’t on PushPlay's lists` / ⚠ `… goes in "modes"` | Move the word where the message says, swap it for a listed tag, or delete it. |
| `add "inputs"` | Add the inputs the game really plays with. |
| ⚠ `art.cover … is still the placeholder` | The `cover-art` skill. |
| `"id" must match the folder name` | Someone renamed the folder or the id. Put the id back; rename the folder to match it, not the other way round. |
| `a phone game … "inputs" must include "touch" or "gamepad"` | Make touch gameplay work (the `touch-controls` skill) and list it, or list `"gamepad"` for a game played on a phone with a controller (*Phones with a controller* in [phone.md](../../pushplay-runtime/references/phone.md)); or remove `phone`. |
| `entry.web "…" doesn't exist` | Point it at the real page, usually `index.html`. With a build command, the command didn't write it. |
| `build.outputs.<platform>: the folder "…" doesn't exist` | The game's own build hasn't made it here. Commit the folder, make it with `build.command`, or have the repo's own workflow upload it before the PushPlay job (then it exists on GitHub Actions, not on your machine, unless you export locally first). |
| `entry.<platform> "…" isn't in <folder>` | `entry` is a path inside the output folder: drop the folder prefix, or fix the file name to what the build really writes. |
| `entry.<platform> has no folder in build.outputs` / `build.outputs.<platform> has no entry.<platform>` | Every platform needs both: add the missing one, or remove the other. |
| `entry.<platform> needs "build": { "outputs": { … } }` | A native entry without `build.outputs`: add the folder the build writes. |
| `entry.<platform> "…" isn't a Linux program` / `a Windows program (.exe)` / `a Mac program` | The entry points at something that can't be started: a `.pck`, a `.love`, a data file, the `.app` folder itself. Point it at the executable. |
| `a game with no web build needs art.cover and art.hero` | Make both (`cover-art`): there is no screenshot to generate them from. |
| ⚠ `add screenshots for the game's page …` | The `cover-art` skill, section 4: write `art/shots.json` and run `pushplay screenshots`. |
| `art.screenshots …` / `art.clip …` (too many, missing, wrong type, a clip over 8 MB) | Fix the list, or take them again with `pushplay screenshots`. A ⚠ that one is cropped or scaled up: take it at 1920×1200. |
| `the build command … failed` | Run the command yourself in the game's folder with `PUSHPLAY_BUILD=1` set and fix what it prints. |
| ⚠ `<platform> not played: only web builds are play-tested` | Nothing to fix: a native build was only checked to be a real program. Try it on the device. |
| `(root) must NOT have additional properties "…"` | Remove the field: the schema doesn't know it. |
| `build preset "vite" needs a package.json with a "build" script` | Add the script, re-scaffold with `--vite`, or remove the preset if the game has its own build (`build.command` or `build.outputs`). |
