# Getting a game into PushPlay

PushPlay is a launcher for a Steam Deck, a Legion Go, a PC and a phone. It follows a game's GitHub repo and plays its builds. This page is everything PushPlay needs from a game, whatever the game is made with: Godot, Unity, GameMaker, Rust, Love2D, Ren'Py, plain JavaScript or anything else that produces a web page or a program.

The same rules, laid out as developer docs with the field, genre, tag and art tables generated from this repo's schema files, are at [pushplay.gg/docs](https://pushplay.gg/docs). This page stays the complete reference.

## Start here: what do you have?

PushPlay needs a build it can use. Nothing else: no particular engine, no library, and no files of ours in your repo beyond a manifest, two pictures and (only if you want checked builds) one small workflow file. Your normal release stays exactly as it is.

Every way in ends the same way, in the launcher: **Add game → Connect GitHub**, pick the repo, and the game is in your **Library**. You need a GitHub account and the game pushed to a repo on it. Nothing else has to be installed to play.

| You have | Do this | You get |
|---|---|---|
| **Nothing yet, and you don't code** | Ask a coding agent that has the [PushPlay skills](../README.md#with-a-coding-agent): "Make me a game about a frog delivering mail." It writes the game, checks it and pushes it. | A checked game in your library, updated on every push. |
| **Nothing yet, and you code** | Press **Use this template** on the [starter repo](https://github.com/Visual-Zone-Development/pushplay-games), or run `pushplay new-game my-game` in an empty folder. Push. | The same. The starter has working title, pause and settings screens. |
| **A game, in any engine, that already publishes releases** | Nothing: the launcher plays the zips on your normal releases. Add a [`pushplay.json` with `release`](#play-from-your-normal-releases) to give it a name, tags and art. | Your normal build, in the library. No workflow, no second export. |
| **A plain HTML game in a repo** | Nothing: the launcher plays it from the latest commit. | The game, with a made-up cover. |
| **Any game, and you want every version checked and listed** | Add `pushplay.json`, two pictures and [the workflow file](#the-workflow-file). In the launcher, **Set up auto-builds** on the game's page (or in Settings, under the repo) opens a pull request that adds the workflow file and a starter manifest. | Every push (or every release you publish) is checked and published to a `pushplay-latest` release. The game gets rendered art and its Plays on and Plays with labels, and can be listed on Discover and played in the phone app. |

What each level adds:

| | As it is | `pushplay.json` in the repo | Plus the workflow file |
|---|---|---|---|
| Plays in the launcher on a Steam Deck, a Legion Go and a PC | ✓ | ✓ | ✓ |
| Its own name, description, tags, launch options | | ✓ | ✓ |
| Cover and banner | made up | PNG, JPG or WebP from the repo | any format, rendered and checked |
| Played headlessly on every version to catch problems | | | ✓ |
| Plays in the phone app, when it has a web build (Library → Add game) | ✓ | ✓ | ✓ |
| Can be listed on Discover for everyone | | | ✓ |

**One rule:** the launcher reads `pushplay.json` on the repo's default branch first. It says what the game is called and how it is described, whichever of these the files come from, and an edit to it shows up in the library within minutes, with no new build. The files themselves come from a checked build in `pushplay-latest` if there is one, else from your normal releases, else (a plain HTML game) from the repo itself. With no `pushplay.json` the launcher guesses from the repo's name, description and file names.

To check on your own machine before pushing, run `pushplay check` in the repo (needs Node.js). It is the same check that runs on GitHub.

Below, `pushplay` stands for `npx github:Visual-Zone-Development/pushplay-kit`: `pushplay check` means `npx github:Visual-Zone-Development/pushplay-kit check`. It unpacks its tools into a cache in your home folder, never into your repo.

| Command | What it does |
|---|---|
| `pushplay check [id ...]` | Build and play the games headlessly; prints ✗ problems, ⚠ notes, and the full paths of the rendered cover, banner and screenshot PNGs (in a scratch folder outside the repo) |
| `pushplay setup` | Install the headless browser the check uses (the first `check` tries by itself) |
| `pushplay dev [id] [--host]` | Play a web game in a browser with live reload, at http://localhost:5173 |
| `pushplay controllers [--host]` | Try every shared phone layout and see what a game reads from it (see [Party games](#party-games)) |
| `pushplay art-shots [id]` | Render the game's art to PNG and print the paths |
| `pushplay screenshots [id] [--yes]` | Play a web game from `art/shots.json` and take its page's screenshots and clip (see [Screenshots and clip](#screenshots-and-clip)) |
| `pushplay art [id] [--dry] [--approve <$>]` | Optional painted art from your own image API key (see [Generated art](#generated-art)) |
| `pushplay new-game <id> …` | Start a new JavaScript game (see [The runtime files](#the-runtime-files-optional-javascript-only)) |
| `pushplay update-runtime [id ...] [--help]` | Refresh the runtime files of JavaScript and TypeScript games: the named ones, or every game with no id. `--help` lists the games it would touch and changes nothing |
| `pushplay promote <id> [--repo owner/name] [--private] [--keep]` | Move one game out of a repo of many (`games/<id>/`) into its own repo |
| `pushplay where`, `pushplay version` | Where the tools are unpacked; their version |

## The manifest

`pushplay.json` sits at the root of the repo, next to the game. (A repo can also hold several games, each in `games/<id>/` with its own `pushplay.json` and art; the folder name is then the id.) The [schema](../schema/manifest.schema.json) rejects fields it doesn't know.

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
  "tags": ["space", "neon"]
}
```

`id`, `name` and `entry` are required by the schema, and the check requires `inputs` (it plays the game by them). It asks for a `description`, `genres` and your own art with a ⚠, and tells you what is left before you share the game: a brand-new game plays, and is published, without them. A game that [plays from its normal releases](#play-from-your-normal-releases) needs only `id`, `name` and `release`; the rest is then advice.

| Field | Meaning |
|---|---|
| `id` | **Required.** Lowercase letters, digits and dashes, up to 64 characters. Permanent: players' saves and the game's listing follow it, so never change it. |
| `name` | **Required.** The title players see, up to 80 characters. |
| `bestOn` | Optional device recommendations, e.g. `["desktop", "handheld"]` or `["phone"]`. Choose from `desktop`, `handheld` (including Steam Deck), `phone`, `tablet`, and `tv`. This only adds a “Best on” line to game details. It never limits who can play. |
| `entry` | **Required.** What starts the game, per platform: `web` (an HTML page), `linux-x64`, `linux-arm64`, `windows-x64`, `darwin-arm64`, `darwin-x64` (a program). With `build.outputs`, each is a path inside that platform's folder. |
| `description` | **Asked for by the check**, at least 20 characters. 1–3 plain sentences: what you do and what makes it fun. Shown in the library. |
| `genres` | **Asked for by the check.** 1–3 genres from the list under [Genres, modes and tags](#genres-modes-and-tags), the main one first: `["sports", "party"]`. Players browse the library and Discover by them. |
| `modes` | How the game is played together, any of `"single"`, `"local-coop"`, `"online-coop"`, `"local-versus"`, `"online-versus"` and `"phones"` (players join with their phones). Players filter by **Players** (Solo, Co-op, Versus, Party) with them. A game that says nothing is played alone, or with phones when it takes them. |
| `tags` | Up to 8 words from the curated list under [Genres, modes and tags](#genres-modes-and-tags): mood, look, setting and play (`"cozy"`, `"pixel-art"`, `"space"`, `"roguelike"`). **A word on no list is dropped**, and the check names it: not `"3d"`, not `"score attack"`. How it's played together goes in `modes`, how it's controlled in `inputs`. |
| `inputs` | **Required by the check.** What the whole game, menus and gameplay, can be played with: any of `"gamepad"`, `"keyboard"`, `"mouse"`, `"touch"`, `"phones"` (players join with their phones: a party game, or phones as controllers), `"motion"` (the phones' motion sensors, with the kit's `motion.js`) and `"camera"` (a camera watches the player: the device's own, or with `"phones"` each player's phone; see [Camera games](#camera-games)). List only what works, and pick the inputs that suit the game: most games play with a controller, a keyboard, a mouse and touch, but a motion game may not, and one played with phones alone lists just `["phones", "motion"]`. The check holds the game to exactly what it lists. Launchers older than these values can't read a `pushplay.json` that has them; the build's index leaves them out, so the launcher still lists the game. |
| `camera` | Optional, for a game that lists `"camera"`: where its camera is. `"device"` (the screen's own, a webcam), `"phones"` (each player's phone, in a party game: [Phones as cameras](#phones-as-cameras)) or `"both"`. Without it, a game that lists `"camera"` and `"phones"` uses the phones' cameras, and one that lists `"camera"` alone the device's. |
| `version` | A label players see next to the build, such as `1.2.0`. It is not what makes the launcher update: every new build does that. Change it when you want players to see a new number. When you raise it for something a player would notice, add its line to `whatsNew`. |
| `release` | Play the game from the repo's normal GitHub releases, with nothing built for PushPlay. `true` finds each platform's zip by its name; an object names them: `{ "linux-x64": "Game-*-linux.zip" }`. See [Play from your normal releases](#play-from-your-normal-releases). |
| `channels` | Other versions players can add beside the main one, each with its own saves: `[{ "id": "beta", "name": "Beta", "prerelease": true }]`. See [Other versions: channels](#other-versions-channels). |
| `art` | `cover` and `hero`, and optionally `banner` and `landscape`: paths to `.svg`, `.html`, `.png`, `.jpg` or `.webp` files (see [The art](#the-art)). `screenshots`: up to 8 `.png`, `.jpg` or `.webp` pictures for the game's page, in the order shown; `clip`: one `.webm` video of up to 15 s (see [Screenshots and clip](#screenshots-and-clip)). |
| `whatsNew` | The game page's **What's new**: one line per version, in a player's words, up to 500 characters each and 20 versions. `{ "1.4.0": "A shooting range to warm up in, and faster menus", "1.3.0": "A second map: Dockside" }`. Each build publishes the line for its `version`; a version without one shows no note, and the check asks for it. Write what a player will notice, not how it was made: no file names, issue numbers or "WIP". Older lines can stay. Your commit messages are never shown to players. |
| `howToPlay` | The game page's How to play card: up to 12 lines, each an `action` (up to 40 characters) and what does it on each input: `gamepad` (a button by its place on the pad: `A`, `B`, `X`, `Y`, `L1`, `R1`, `L2`, `R2`, `LS`, `RS`, `L3`, `R3`, `DPAD`, `START` or `SELECT`, so each player sees their own pad's label), `keyboard` and `touch` (up to 40 characters each). `[{ "action": "Jump", "gamepad": "A", "keyboard": "Space", "touch": "Tap" }]` |
| `controls` | `"gamepad"` once the game works with a controller; `"keyboard-mapped"` for a game that has no controller support yet. |
| `players` | `"1"`, or a range like `"1-4"`. |
| `build.outputs` | The finished folder for each platform, made by your own build: `{ "web": "export/web", "linux-x64": "export/linux" }`. Every platform in `entry` needs a folder here and the other way round. See [Any engine](#any-engine). |
| `build.command` | A command run in the game's folder before packaging, in place of `npm run build`. It runs with `PUSHPLAY_BUILD=1` in the environment. |
| `build.preset`, `build.output` | `"preset": "vite"` or `"static"`; `output` is the folder an npm build writes (default `dist`). |
| `launch` | Arguments and environment for a native build, per platform: `{ "linux-x64": { "args": ["--fullscreen"], "env": { "NAME": "value" } } }`. |
| `web.isolated` | `true` serves the web build cross-origin isolated, which engine exports that use threads (`SharedArrayBuffer`) need. Everything the game loads must then be its own files. |
| `online` | `true` for an online multiplayer game built on PushPlay's relay; it may then connect to the relay. |
| `party` | `true` for a party game (see [Party games](#party-games)). |
| `phone` | `{ "orientation": "portrait" \| "landscape" \| "any" }` for a game laid out for a phone (see [Phones](#phones)). `inputs` must then include `"touch"`, or `"gamepad"` for a game played on a phone with a controller paired to it ([Phones with a controller](#phones-with-a-controller)). |
| `movedFrom` | Written by `pushplay promote` so players' copies follow a game to its new repo. Don't edit it. |

A game's labels are worked out from the manifest and the check, never typed in. There are two lists. **Plays on** says which screens it plays on:

| Plays on | What earns it |
|---|---|
| **Phone** | `phone`, `touch` or `gamepad` in `inputs`, and a passing phone check (see [Phones](#phones)) |
| **Tablet** | `touch` or `gamepad` in `inputs`, or a game played with phones |
| **TV** | The check's TV pass (see [TVs](#tvs)) |
| **PC & handheld** | The check's controller pass, or its keyboard and mouse passes, or a game played with phones: anything the launcher runs, on a PC, a Steam Deck or another handheld |

**Plays with** says how it is controlled:

| Plays with | What earns it |
|---|---|
| **Controller** | `gamepad` in `inputs` and the controller pass |
| **Keyboard & mouse** | `keyboard` and `mouse` in `inputs` and both passes, the mouse-only one included |
| **Touch** | `touch` in `inputs` and the touch pass |
| **Phones as controllers** | `party`, or a game that takes phones as controllers and passes that check (see [Phones as controllers](#phones-as-controllers-any-game)) |
| **Motion** | A game that takes phones and reads their motion (swings, tilt) |

A game plays on a device when the screen matches and the device has one of its controls. A phone has touch; a tablet has touch and phones; a TV has phones; a handheld has its controller and phones; a desktop has a keyboard and mouse, and phones. Each also has a controller once one is paired or plugged in. So a controller-only game is listed on a tablet or a TV with "Pair a controller to play", and a keyboard-and-mouse game doesn't show as playable on a Steam Deck. A TV remote is not a control: it drives menus.

### Genres, modes and tags

Every launcher sorts games by the same fixed lists (ADR 0015 and 0025 in the website repo): **Players** (from `modes` and `players`), **How many** (from `players`), **Plays with** (from `inputs`), **Genre** and **Tags**. The lists are in [`schema/categories.json`](../schema/categories.json), the same file the launcher reads.

- **Genres:** `action`, `adventure`, `arcade`, `card-and-board`, `casual`, `fighting`, `horror`, `party`, `platformer`, `puzzle`, `racing`, `rhythm`, `rpg`, `shooter`, `simulation`, `sports`, `strategy`, `survival`, `trivia-and-word`, `educational`.
- **Tags:** mood: `cozy`, `relaxing`, `funny`, `spooky`, `hard`, `fast-paced`, `wholesome`; look: `pixel-art`, `retro`, `hand-drawn`, `low-poly`, `minimalist`, `cute`, `neon`; setting: `sci-fi`, `space`, `fantasy`, `nature`, `underwater`, `city`, `medieval`; play: `roguelike`, `physics`, `building`, `exploration`, `story-rich`, `turn-based`, `short-sessions`, `level-editor`, `procedural`.
- **Words the launcher reads for you:** a word in `tags` that names a genre counts as one, and so do common words for them (`fps`, `twin stick` and `shmup` are `shooter`; `golf` is `sports`; `word` and `trivia` are `trivia-and-word`). `co-op`, `versus` and `pvp` are read as modes, `motion controls` and `webcam` as inputs, but the check asks you to put them there.
- **Everything else is dropped.** The check warns about each word players will never see.

## The art

The pictures players see first. The build makes the game's art in four shapes, so every place in the launcher and the phone app, on every screen (a Steam Deck, a 1080p or 4K TV, an ultrawide monitor, a tablet, a phone), shows a picture made for its shape. Write each as SVG, as an `.html` page (rendered at the shape's size after `load`), or as a PNG, JPG or WebP.

| Field | Size (px) | Where it shows | Text |
|---|---|---|---|
| `art.cover`, e.g. `art/cover.svg` | 1232×706 | The library tile, shown at about 216×124 | **Must include the game's title**, big and bold |
| `art.hero`, e.g. `art/hero.svg` | 3840×1240 | Wide places (from about 2.2:1 to 5:1), such as the top of the game's page | **None**: the launcher and the app write the title over it |
| `art.banner` (optional) | 3840×640 (6:1) | Very wide places (over 5:1), such as a strip across an ultrawide screen | None |
| `art.landscape` (optional) | 1920×1080 (16:9) | Places nearer 16:9 (under about 2.2:1), such as a big picture on a TV, a tablet or a phone | None |

**Reuse your Steam Main Capsule (1232×706) and Library Hero (3840×1240).** Map them to `art.cover` and `art.hero`. Keep the title on the cover and leave the hero text-free. With no `art.banner` or `art.landscape`, the build draws them from the hero's file at their own sizes: an SVG or HTML hero is opened again at 3840×640 and at 1920×1080, and a picture is cropped to fill them. With no art at all, a web game gets every shape made from its screenshot (the cover with the title written on it). Give a banner or a landscape of its own when the hero doesn't crop well.

**Keep the hero safe to crop.** The same hero fills a 16:9 screen and a 6:1 strip, so plan it for both:

- Keep the subject in the middle 40% of the width, between 20% and 60% down. A 16:9 crop keeps 57% of the width. A 6:1 banner keeps about 52% of the height. Leave the lower left clear for the title.
- Keep the **lower left dark and free of text**: titles sit there. A cover has its title in the art; the other shapes never contain text.
- Fill the whole frame to the edges with a background (no transparency), and keep important detail away from the very edges.

How each kind of file fills a shape:

- **SVG**: set `width`, `height` and `viewBox` on the root `<svg>` (3840×1240 for a hero). The build sizes it to each shape and crops it like a picture (below). To decide the crop yourself, set `preserveAspectRatio` on the root, for example `xMidYMid slice`.
- **HTML**: the page is opened in a window of the shape's size, so lay it out from the window (`100vw` × `100vh`, or read `innerWidth` and `innerHeight`) and it draws itself for every shape.
- **PNG, JPG or WebP**: scaled to cover the shape, centred across and anchored 30% down from the top, then cropped.

More rules:

- Show what the game is: its hero, ship or key object, in the game's own colours. Bold shapes, 2–4 main colours, one focal point. The cover must read at thumbnail size.
- **The art must be honest.** It may look better than a frame of play: a dramatised moment, a cleaner render, concept art in the game's own style. It must show the game's real characters, world, camera and genre, and nothing the game doesn't have: no features, modes, characters or places that aren't in it, and no graphics quality it can't draw. Someone who picks the game for its cover should recognise it the moment it starts. The build can't check this, so check it yourself before you share a game.
- Text in SVG or HTML art must be in a font the build can load: a bundled font or a font file in the game's own repo (see [Fonts in art](#fonts-in-art)). Text that names any other font fails the check (✗), because it would be drawn in whatever font the build machine has.
- No external images or links inside an SVG. An embedded `<image href="data:...">` is fine.
- **Size**: every shape is published as a PNG. The build warns (⚠) about one over 6 MB, because phones skip art over 8 MB. Noise, grain and very fine detail make big files; flatter areas of colour keep them small.

A game with a web build and no `art` field gets its art made from a screenshot. A game with no web build needs `art.cover` and `art.hero`. `pushplay art-shots` renders every shape as the build will, so you can look.

### Fonts in art

Art is drawn on a build machine with no fonts of its own, so every font it uses has to come from one of two places. Both are drawn into the PNGs the build publishes, so the launcher, the phone app and `pushplay art-shots` all show exactly what the build drew.

**1. The bundled fonts.** Name one in `font-family` and it is there; nothing to add to the repo. A font with no weights listed has one weight (400).

| Mood | Fonts (weights) |
|---|---|
| Plain and friendly | `Rubik` (400, 700, 900), `Fredoka` (500, 700) |
| Sporty and cartoon | `Bungee`, `Lilita One`, `Bangers`, `Russo One` |
| Sci-fi and tech | `Chakra Petch` (600, 700), `Orbitron` (700, 900), `Audiowide` |
| Military and gritty | `Black Ops One` |
| Horror | `Creepster`, `Metal Mania` |
| Fantasy and storybook | `Cinzel` (700, 900), `Pirata One` |
| Retro arcade | `Press Start 2P`, `Silkscreen` (400, 700), `VT323` |
| Elegant serif | `Playfair Display` (700, 900) |
| Handwritten and brush | `Kaushan Script`, `Caveat Brush` |
| Condensed | `Bebas Neue`, `Anton`, `Oswald` (500, 700) |

Pick the title font for the game's genre and look. A library where every tile uses the same face looks like one game repeated.

**2. A font file of your own.** Put the file in the game's repo (`.woff2` is smallest; `.woff`, `.ttf` and `.otf` also work) and declare it in the art file itself, with a path relative to that file:

```html
<style>
  @font-face { font-family: 'My Title Font'; src: url(../fonts/my-title-font.woff2) format('woff2'); }
</style>
```

The same `<style>` block works inside an SVG. Only use a font whose licence lets you ship it, and say so in the game's credits. Don't link to a font on another site: the file must be in the repo.

**What the check does.** For each piece of text in SVG or HTML art it looks at the first font the text names. If that font is neither bundled nor loaded from an `@font-face` in the file, or its file isn't where the `@font-face` says, the check fails with the name of the art file and of the font. Text that names no font, or only a generic one such as `sans-serif`, is not judged, but it is drawn in the build machine's default font, so name one. Text an HTML page draws on a `<canvas>` can't be seen by the check, and the bundled fonts only arrive after the page has loaded, so a canvas drawn once at load has its text in a fallback font. When the fonts are in, the build (and `pushplay art-shots`) sends the page an `art:ready` event on `window`, and a `resize`, then waits two frames before taking the picture: draw the canvas again on either (`addEventListener('art:ready', draw)`). Waiting for `document.fonts.ready` is not enough for a bundled font, which isn't on the page yet when that resolves.

The bundled fonts are all under the SIL Open Font License; the kit lists each one's copyright in [`kit/src/art/FONT-LICENSES.md`](../kit/src/art/FONT-LICENSES.md).

### Screenshots and clip

A game's page in the launcher and the phone app shows a row of screenshots, and before them a short clip if the game has one. They show what playing is like, so take them in play, not from the title screen.

- **Screenshots** — Supply up to eight PNG, JPG or WebP files in `art.screenshots`. Both 1920×1080 and 1920×1200 keep the full frame. The build fits each inside 1920×1200 without upscaling.
- **Clip:** `art.clip`, one `.webm` video of up to 15 seconds and at most 8 MB, played muted and on a loop. The build checks its size and ships it as it is.
- The build publishes them beside the art (`<id>-shot-1.jpg` … and `<id>-clip.webm`) and doesn't copy their source files into the game's build a second time. A game without screenshots of its own keeps the frame the check takes about 3 seconds into play as its only one.

**`pushplay screenshots` takes them for you** (web games). Write the moments to show in `art/shots.json`, each as the steps a player takes from the title to get there:

```json
[
  { "name": "first-fight", "steps": [{ "press": "a" }, { "wait": 4000 }, { "hold": "rt", "ms": 600 }, { "snap": true }] },
  { "name": "clip", "record": 15000, "steps": [{ "press": "a" }, { "wait": 2000 }, { "roll": true }, { "stick": "left", "x": 1, "y": 0, "ms": 3000 }] }
]
```

| Step | What it does |
|---|---|
| `{ "press": "a" }` | Press a controller button and let go. Buttons: `a`, `b`, `x`, `y`, `lb`, `rb`, `lt`, `rt`, `select`, `start`, `ls`, `rs`, `up`, `down`, `left`, `right` |
| `{ "hold": "rt", "ms": 600 }` | Hold a button for that many milliseconds |
| `{ "stick": "left", "x": 1, "y": 0, "ms": 800 }` | Push the `left` or `right` stick (`x` and `y` from -1 to 1) for that long |
| `{ "key": "Space" }`, `{ "key": "ArrowRight", "ms": 500 }` | Tap a keyboard key, or hold it for that long ([Playwright's key names](https://playwright.dev/docs/api/class-keyboard#keyboard-press)) |
| `{ "wait": 2000 }` | Wait that long |
| `{ "snap": true }` | Take the screenshot now (without one, after the last step) |
| `{ "roll": true }` | In the entry with `record`: start recording now (without one, after the last step) |

Each entry plays in a fresh copy of the game in the check's headless browser, with the launcher's object and a controller the steps press, and is saved as `art/screenshots/<name>.png`, exactly 1920×1200. The one entry with `"record"` (up to 15000 ms) makes the clip instead, `art/clip.webm` at 1280×800 (it needs the video encoder `pushplay setup` installs with the browser). Then the command offers to list them in `pushplay.json`'s `art`, in the file's order, in place of any listed before; `--yes` writes them without asking, and where it can't ask it prints what to add. Names are lowercase letters, digits and dashes; at most 8 screenshots and one clip. **Every time is wall-clock:** with no GPU, the headless browser runs a heavy game slower than real time, so give each `wait` longer than a player would need, and open the pictures to check them. `art/shots.json` is never shipped.

A game with no web build takes its screenshots its own way, at 1920×1200, and lists them in `art.screenshots`.

## Play from your normal releases

If your game already publishes GitHub releases with a zip per platform, PushPlay can use those. There is no workflow to add and nothing is exported a second time.

With no files of ours at all, the launcher finds the zips by their names (`Game-Windows.zip`, `game_linux64.zip`, `Game-HTML5.zip`, `Game-macOS.zip`), skips source and symbol zips, and uses the repo's description. To say more, put a `pushplay.json` at the top of the repo:

```json
{
  "id": "star-drift",
  "name": "Star Drift",
  "description": "Race a little ship through asteroid fields. One to four players.",
  "genres": ["racing"],
  "tags": ["space"],
  "players": "1-4",
  "release": {
    "linux-x64": "StarDrift-linux.zip",
    "windows-x64": "StarDrift-windows.zip"
  },
  "entry": { "linux-x64": "StarDrift.x86_64", "windows-x64": "StarDrift.exe" },
  "launch": { "linux-x64": { "args": ["--fullscreen"] } },
  "art": { "cover": "art/cover.png", "hero": "art/hero.png" }
}
```

- **`release`** names the file for each platform in your newest release that isn't a draft or a prerelease, exactly as it appears there. If the name changes with each version, put `*` where it changes: `StarDrift-*-linux.zip` matches `StarDrift-1.2.0-linux.zip` (and not `StarDrift-linux.zip`). A name that matches nothing leaves that platform out, and the launcher shows which platforms it found. `"release": true` keeps finding them by name.
- A phone plays web builds only, and so does Discover, so name a web zip too (`"web": "StarDrift-web.zip"`) if you export one.
- **`entry`** is optional. Without it the launcher looks inside the zip for an `index.html` or the program. Name it when the zip holds more than one program.
- **`art`**: a 1232×706 cover and a 3840×1240 hero kept in the repo, and optionally a 3840×640 banner and a 1920×1080 landscape (see [The art](#the-art)). Without the workflow file the launcher shows PNG, JPG and WebP pictures as they are, and a shape you don't give is stood in for by the nearest one you do; SVG and HTML art, and the banner and landscape drawn from the hero, are made by the build, so they need the workflow. With no art the launcher makes up a cover.
- Everything except `id`, `name` and `release` is optional. `pushplay check` reads the file and tells you what would make the game look better; it doesn't check the game's files, because they are in your releases.
- The launcher reads the file from the default branch each time it looks at the repo, so a change shows up without a new release.

This plays in the launcher on the systems your zips are for. A Linux build plays on a Steam Deck; a Windows-only game doesn't. With a web zip it plays in the phone app too (Library → Add game there). Discover takes checked builds only: for that, add the workflow file below. It then packages each release you publish from its own files, so there is still only one export.

## Other versions: channels

Players can add another version of your game beside the main one, from **Version** on the game's page in PushPlay: each is its own game in their library, with its own saves, and updates on its own. Without any setup they can choose pre-releases (when your releases have any), keep one release, or follow releases whose tag matches a pattern; for an auto-built game, any branch that publishes to its own release; for a plain HTML game, any branch. `channels` in `pushplay.json` names the ones you mean, with a line about each, and they are listed first:

```json
"channels": [
  { "id": "beta", "name": "Beta", "about": "Tested by me first.", "prerelease": true },
  { "id": "demo", "name": "Festival demo", "tag": "demo-*", "release": { "linux-x64": "StarDrift-demo-*.zip" } },
  { "id": "next", "name": "Next", "about": "Every push to the next branch. May break.", "branch": "next" }
]
```

| Field | What it does |
|---|---|
| `id` | Stays the same when you rename the channel, so players who chose it keep it. Lowercase letters, digits and `-`. |
| `name`, `about` | What players see. |
| `prerelease` | Releases marked pre-release on GitHub count too. |
| `tag` | Only releases whose tag (or title) matches; `*` is any run of characters. |
| `release` | Which zip is which platform's build in those releases, when the names differ from your main `release` entry. |
| `branch` | Play this branch instead of releases. With the workflow file, pushes to it publish to their own release (`pushplay-<branch>`); a plain HTML game plays the branch's latest commit. |

A channel follows either a `branch` or releases (`prerelease`, `tag`, `release`), not both. Up to 8. Removing one leaves players' copies as they are, with a note that it isn't offered any more.

## The workflow file

Save this as `.github/workflows/pushplay.yml` (it is [workflow.yml](workflow.yml) in this folder):

```yaml
name: PushPlay

on:
  push:
    branches: ['**']
    paths-ignore: ['**/*.md']
  release:
    types: [published] # a game with "release" in its manifest is packaged from your release's own files
  workflow_dispatch:

jobs:
  pushplay:
    uses: Visual-Zone-Development/pushplay-kit/.github/workflows/build.yml@v1
    permissions:
      contents: write # publish the builds to this repo's releases
      id-token: write # online games: prove which repo built them
```

What it does:

- On every push, on any branch, it builds the games that changed and checks them. Running it by hand (`workflow_dispatch`) rebuilds every game.
- On the default branch it publishes them to a release named `pushplay-latest`, where the launcher picks them up. A branch named `beta` publishes to `pushplay-beta`, and a branch one of your [channels](#other-versions-channels) names (`"branch": "next"`) to `pushplay-next`. Other branches only check.
- `pushplay-latest` is a prerelease, so your repo's own "Latest" release is untouched.
- Each build's zip gets its own name there (`<id>-web-<12 characters of its checksum>.zip`), so a new build never replaces a file a player is still downloading. A zip the newest builds no longer use is deleted 30 days after it was published. Once it has published, the workflow tells PushPlay, which offers the new build to players straight away.
- For a game with `release` in its manifest, publishing one of your own releases is what triggers it: it takes that release's zips, checks them, renders the art and publishes them to `pushplay-latest`. Pushes only check the manifest.
- The build itself is shared by every game repo, so there is nothing to keep up to date in yours.
- Keep both permissions, whatever the game. The shared build asks for `id-token` for every game (it is how an online game proves which repo built it), and GitHub refuses to start a called workflow that asks for more than its caller grants.
- Keep it in its own file. Called from a workflow that only runs on tags, it would check and publish nothing: it publishes from the default branch, from `beta` and channel branches, and from a published release.

It lives beside your own release workflow and doesn't affect it: a separate file, separate releases. A game can have a normal release and a PushPlay release side by side.

### Handing over files from your own build

If your game already attaches its builds to releases, [play from those](#play-from-your-normal-releases) and skip this. Otherwise, if a job of yours exports the game, let PushPlay use those folders instead of building again. This exports on every push, so limit `branches:` to your default branch if the export is slow. Put both jobs in `pushplay.yml`: yours uploads the folders as an artifact, and the PushPlay job takes it with `needs:` and `with:`.

- `artifact`: the name of the artifact your job uploaded.
- `artifact-path`: the folder in the repo it is unpacked into (default: the repo root), so that the folders named in `build.outputs` exist when the build runs.

A complete example for a Godot project that exports web and Linux in one job:

```yaml
name: PushPlay

on:
  push:
    branches: ['**']
    paths-ignore: ['**/*.md']
  workflow_dispatch:

jobs:
  export:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      # Install Godot and its export templates here, the way your release workflow already does.
      - name: Export
        run: |
          mkdir -p export/web export/linux
          godot --headless --export-release "Web" export/web/index.html
          godot --headless --export-release "Linux" export/linux/game.x86_64
      - uses: actions/upload-artifact@v4
        with:
          name: pushplay-export
          path: export

  pushplay:
    needs: export
    uses: Visual-Zone-Development/pushplay-kit/.github/workflows/build.yml@v1
    permissions:
      contents: write
      id-token: write
    with:
      artifact: pushplay-export
      artifact-path: export
```

with this in `pushplay.json`:

```json
"entry": { "web": "index.html", "linux-x64": "game.x86_64" },
"build": { "outputs": { "web": "export/web", "linux-x64": "export/linux" } }
```

Artifacts drop the mark that makes a file runnable. That is fine: the build puts it back on each native entry when it packages the game.

Builds made on different runners (Linux and Windows, say) go into one artifact: give each job's upload the same folder layout and a different artifact name, and add a small job that downloads them all and uploads the combined folder under the name you pass as `artifact`. The [Rust example](#rust-or-c-native-builds-only) does this.

`"Web"` and `"Linux"` are the names of the export presets in the project's `export_presets.cfg`; use yours. The export command is the commonly used form: check Godot's documentation for the exact command for your version.

## Any engine

PushPlay doesn't build engines. It packages the **finished folders** your build makes. `build.outputs` says where each platform's folder is, and `entry` says which file inside it starts the game.

The folders can come from three places:

1. **Committed to the repo.** Export by hand from the editor and commit the folder. This always works and needs no build setup.
2. **Made by `build.command`**, a command PushPlay's build runs in the game's folder first (on a GitHub Linux runner, with `PUSHPLAY_BUILD=1` set).
3. **Uploaded by your own workflow job**, as shown above. This suits engines that need an editor, a licence or a long setup.

With neither `build.outputs` nor `build.command`: a repo with an npm `build` script is built with it (output `dist`, or `build.output`), and any other repo ships its folder as it is, starting at `entry.web`.

A **native build** is a program for one system: `linux-x64`, `linux-arm64`, `windows-x64`, `darwin-arm64` or `darwin-x64`. Its entry must be a real program for that system: an ELF binary, an AppImage or a script starting with `#!` on Linux; an `.exe` on Windows; the binary inside `Game.app/Contents/MacOS/` on a Mac. Use `launch` to pass it arguments or environment variables.

For the engine's own export commands, the forms below are the commonly known ones. Check your engine's documentation for the exact command, or skip the question: export the folders by hand and commit them.

### Godot: web and Linux exports

```json
{
  "id": "moss-runner",
  "name": "Moss Runner",
  "description": "Sprint through an overgrown ruin, wall-jumping past traps to beat your best time.",
  "version": "1.0.0",
  "entry": { "web": "index.html", "linux-x64": "moss-runner.x86_64" },
  "build": { "outputs": { "web": "export/web", "linux-x64": "export/linux" } },
  "web": { "isolated": true },
  "launch": { "linux-x64": { "args": ["--fullscreen"] } },
  "art": { "cover": "art/cover.png", "hero": "art/hero.png" },
  "controls": "gamepad",
  "inputs": ["gamepad", "keyboard"],
  "players": "1",
  "genres": ["platformer"]
}
```

If the project already attaches these exports to its releases, drop `build` and use `"release": { "web": "…-web.zip", "linux-x64": "…-linux.zip" }` instead ([Play from your normal releases](#play-from-your-normal-releases)). To export in the PushPlay workflow, use the two-job file under [Handing over files from your own build](#handing-over-files-from-your-own-build).

Export with `godot --headless --export-release "<preset>" <file>` or from the editor. Keep `web.isolated` only if the web export uses threads. The Linux build plays on a Steam Deck; the web build plays everywhere else.

### Unity: a WebGL build

```json
{
  "id": "orbit-golf",
  "name": "Orbit Golf",
  "description": "Putt a ball around tiny planets, using their gravity to curve every shot into the hole.",
  "version": "1.0.0",
  "entry": { "web": "index.html" },
  "build": { "outputs": { "web": "Builds/WebGL" } },
  "art": { "cover": "art/cover.png", "hero": "art/hero.png" },
  "controls": "gamepad",
  "inputs": ["gamepad", "keyboard", "mouse"],
  "players": "1",
  "genres": ["sports"],
  "tags": ["space", "physics"]
}
```

For phones, export without compression (Compression Format: Disabled) or turn on Decompression Fallback: the launcher serves `.br` and `.gz` files as what they hold, but the phone app's game view can't, and the check notes it. Build for WebGL from the editor's build window (or with Unity's batch mode from your own workflow) into `Builds/WebGL`, and commit the folder or hand it over as an artifact. The folder must hold everything the page loads.

### Rust or C++: native builds only

```json
{
  "id": "cave-diver",
  "name": "Cave Diver",
  "description": "Dive deeper into a flooded cave on one tank of air, mapping tunnels as you go.",
  "version": "1.0.0",
  "entry": { "linux-x64": "cave-diver", "windows-x64": "cave-diver.exe" },
  "build": { "outputs": { "linux-x64": "dist/linux", "windows-x64": "dist/windows" } },
  "art": { "cover": "art/cover.png", "hero": "art/hero.png" },
  "controls": "gamepad",
  "inputs": ["gamepad", "keyboard"],
  "players": "1",
  "genres": ["adventure"],
  "tags": ["exploration", "roguelike"]
}
```

If your CI already attaches `cave-diver-linux.zip` and `cave-diver-windows.zip` to releases, that manifest becomes `"release": { "linux-x64": "cave-diver-linux.zip", "windows-x64": "cave-diver-windows.zip" }` with no `build`, and you are done.

To build in the PushPlay workflow instead, `build.command` only suits the Linux build (it runs on a Linux runner; `cargo build --release` works there if the toolchain is installed by a step of yours, and the folder must hold only the game, so copy the binary out of `target/release` into `dist/linux`). For Linux and Windows together, build each on its own runner and hand over one artifact:

```yaml
jobs:
  build:
    strategy:
      matrix:
        include:
          - { os: ubuntu-latest, folder: linux, file: cave-diver }
          - { os: windows-latest, folder: windows, file: cave-diver.exe }
    runs-on: ${{ matrix.os }}
    steps:
      - uses: actions/checkout@v4
      - run: cargo build --release
      - run: mkdir -p dist/${{ matrix.folder }} && cp target/release/${{ matrix.file }} dist/${{ matrix.folder }}/
        shell: bash
      - uses: actions/upload-artifact@v4
        with:
          name: build-${{ matrix.folder }}
          path: dist

  combine:
    needs: build
    runs-on: ubuntu-latest
    steps:
      - uses: actions/download-artifact@v4
        with:
          pattern: build-*
          merge-multiple: true
          path: dist
      - uses: actions/upload-artifact@v4
        with:
          name: pushplay-export
          path: dist

  pushplay:
    needs: combine
    uses: Visual-Zone-Development/pushplay-kit/.github/workflows/build.yml@v1
    permissions:
      contents: write
      id-token: write
    with:
      artifact: pushplay-export
      artifact-path: dist
```

These are the commonly used forms of those actions; check their documentation for your versions.

Each folder holds the program and every file it needs beside it. With no web build, both art images are required, the game is not play-tested by the check, and it plays only on the systems you built for (not in the phone app or Discover). The game needs its own way to quit (see [Inside the launcher](#inside-the-launcher)).

### JavaScript with your own bundler

```json
{
  "id": "tile-drop",
  "name": "Tile Drop",
  "description": "Drop coloured tiles into a well and chain matches before the stack reaches the top.",
  "version": "1.0.0",
  "entry": { "web": "index.html" },
  "build": { "command": "npm run build:pushplay", "outputs": { "web": "public/build" } },
  "art": { "cover": "art/cover.svg", "hero": "art/hero.svg" },
  "controls": "gamepad",
  "inputs": ["gamepad", "keyboard", "mouse", "touch"],
  "players": "1",
  "tags": ["puzzle", "arcade"]
}
```

`build:pushplay` is a script of your own in `package.json`. Commit `package-lock.json`: the build installs your packages from it. If your ordinary `npm run build` writes to `dist`, you need no `build` field at all.

## What the check requires

`pushplay check` and the GitHub build run the same check. ✗ problems fail the build; ⚠ notes don't. It runs the game with the launcher's object present (`window.pushplay`), so it judges what the game does **inside the launcher**.

| Kind of game | What is checked |
|---|---|
| **Every game** | The manifest is valid; `inputs` is there; art files that are named exist, screenshots and the clip included (at most 8 screenshots, a `.webm` clip of at most 8 MB); every `entry` exists. A missing `description`, `genres` or (for a web game) screenshots, a tag on none of the lists, and art that is still the starter's placeholder are ⚠ notes: the game still passes. |
| **A web build** (your own engine, or an engine's export) | Must not crash, must not request the internet, must not open `alert` / `confirm` dialogs, must have no missing files, and must show a picture within 30 seconds (a loading screen counts). Pausing and menus are only reported (⚠), never failed. Nothing inside an exported folder is scanned. An `F10` binding in your own JavaScript is only pointed out. What the phone app's content policy would block (inline scripts, `eval`, iframes; see [Phones](#phones)) is a ⚠. |
| **A JavaScript game on the runtime files** | All of the above within 3 seconds, plus every play pass: a controller, keyboard only (Enter starts, Esc pauses), mouse only, touch, a 16:9 window at 2× pixels, and for a `phone` game a pass at phone size: touch only, or with a controller paired for a game that leaves out `touch`. A pass fails the game only for an input it lists in `inputs`; for one it leaves out, it is a ⚠ note. The 16:9 pass also notes (⚠) a game that shows bars there. See [The runtime files](#the-runtime-files-optional-javascript-only). |
| **A native build** | The entry exists in its folder and is a real program for that platform. It is not played. |
| **No web build** | `art.cover` and `art.hero` are required: there is no screenshot to make them from. |

After a web build has passed, the check runs one more pass that is **earned, not required**: the TV pass. It never fails the build and never adds a ✗ or a ⚠. It prints `TV label: earned`, or `TV label: not earned` with the reasons, and that decides whether the game is listed on a TV. See [TVs](#tvs).

The messages you are most likely to see:

| Message | Fix |
|---|---|
| `the game loads <url> from the internet. Games must work offline: bundle it into the game folder (or set "online": true for multiplayer games)` | Copy the file (a font, a script from a CDN) into the game and load it from there. If it is analytics, an ad or a service for your normal release, put it behind `if (!window.pushplay)`. |
| `the game opens a WebSocket to <url>. Games must work offline (or set "online": true for multiplayer games)` | The same: keep it out of the launcher with `if (!window.pushplay)`. |
| `the game opened a alert() dialog, which blocks controller input; draw UI in the game instead` | Replace `alert`, `confirm` and `prompt` with something drawn in the game, or keep them behind `if (!window.pushplay)`. |
| `after 30s the screen is still one flat color. The game should show something (a loading screen counts) while it starts` | Draw a loading screen straight away. If the game never starts, look for `the game crashed: …` or `missing file: … (404)` above it. A threaded engine export needs `"web": { "isolated": true }`. |
| `missing file: <path> (404)` | The page asks for a file that isn't in the build folder. Check the path and its upper and lower case. |
| ⚠ `add a "description" of 1–3 sentences (at least 20 characters)` | Write it in `pushplay.json` before you share the game. |
| ⚠ `add "genres" (1–3 from the list in the build guide, the main one first, e.g. ["arcade"]) so players can find the game by genre` | Pick them from [Genres, modes and tags](#genres-modes-and-tags) before you share the game. |
| ⚠ `"3d" isn’t on PushPlay's lists, so players never see it` | Use a genre or a tag from the lists. A word about how it's played together goes in `modes`, and a control in `inputs` (the check says which). |
| ⚠ `on phones the PushPlay app blocks inline scripts …` (or `eval() and new Function()`, or `iframes`) | The game plays in the launcher but wouldn't start in the phone app. Move the code into a `.js` file the page loads, build without `eval`, and draw in the game instead of an iframe. See [Phones](#phones). |
| `add "inputs": the ways the whole game, menus included, plays …` / `"inputs" is empty, so nothing plays the game` | Add the ones the game really plays with. A game played with phones alone lists `["phones"]`, or `["phones", "motion"]`. |
| `"inputs" lists "phones", but the game doesn't take them` | Make it a party game (`"party": true`) or add phones as controllers, or remove `"phones"`. |
| `"inputs" lists "motion", which needs "phones" in "inputs" and the kit's motion.js` | List `"phones"` too and use `motion.js` (`pushplay new-game <id> --party --controller motion`), or remove `"motion"`. |
| ⚠ `the game takes phones, so add "phones" to "inputs"` | Add it (and `"motion"` for a motion game). The game still builds without it. |
| ⚠ `"inputs" leaves out "gamepad": add a controller if the game can be played with one` | Most players on a TV or a handheld have a controller. Leave it out if it doesn't suit the game; a game that lists `"phones"` isn't asked. |
| `a phone game … "inputs" must include "touch" or "gamepad"` | Make touch play work and list `"touch"`, or list `"gamepad"` for a phone game played with a controller ([Phones with a controller](#phones-with-a-controller)), or remove `phone`. |
| ⚠ `on a phone with no controller, a tap started play …` / `… should stand createDeviceGate from device-gate.js in front of its screens` | A phone game without `"touch"` let a tap into a game touch can't play. Stand `createDeviceGate` in front of the game's screens ([Phones with a controller](#phones-with-a-controller)). |
| `on a phone with a controller paired, pressing A on the title didn't start the game` | Once a controller is paired the game must play like on a handheld: let it in (the device gate stands down by itself) and make the title menu's first item start play. |
| ⚠ `<file> is still the placeholder, so the library shows the starter's picture` | Replace the starter image with your own before you share the game (see [The art](#the-art)). |
| ⚠ `add screenshots for the game's page: write the moments to show in art/shots.json and run pushplay screenshots …` | Take them before you share the game (see [Screenshots and clip](#screenshots-and-clip)). |
| ⚠ Screenshot may look soft | Supply a 1920 px wide capture for large screens. |
| `art.screenshots lists 9 pictures, and the game's page shows up to 8` | Keep your best 8. |
| `art.screenshots "<file>" doesn't exist` / `must be a .png, .jpg or .webp picture` | Fix the path, or take it with `pushplay screenshots`. |
| `art.clip "<file>" must be a .webm video` / `is 9.1 MB, over the 8.0 MB a clip may be` | Record a WebM of up to 15 s with `pushplay screenshots`, shorter or with less moving at once if it is too big. |
| `a game with no web build needs art.cover and art.hero (there is no screenshot to make them from)` | Add both images and the `art` field. |
| `entry.linux-x64 "<file>" isn't a Linux program (an ELF binary, an AppImage or a script starting with #!)` | Point `entry` at the program itself, not at a folder, an archive or a data file. The Windows and Mac messages read `isn't a Windows program (.exe)` and `isn't a Mac program (the file inside Game.app/Contents/MacOS/)`. |
| `entry.<platform> "<file>" isn't in <folder>` | `entry` is a path **inside** the `build.outputs` folder, not from the repo root. |
| `build.outputs.<platform>: the folder "<folder>" doesn't exist. Commit it, make it with "build": { "command": "…" }, or upload it from your own workflow before this one runs` | The export hasn't happened where the build can see it. Commit the folder, or check `artifact-path` and the artifact's contents. |
| `entry.<platform> has no folder in build.outputs` / `build.outputs.<platform> has no entry.<platform>` | Every platform needs both: the folder, and the file in it that starts the game. |
| `entry.web "<file>" doesn't exist` | Point it at the real page, usually `index.html`. |
| `(root) must NOT have additional properties "<name>"` | Remove the field: the schema doesn't know it. |

## A normal release and a PushPlay release

They are separate. The PushPlay workflow has its own file and publishes to its own releases (`pushplay-latest`, `pushplay-beta`). Your store page, your itch.io upload, your own GitHub releases and the workflow that makes them stay as they are, and nothing PushPlay asks for has to change what the game does there.

Inside the launcher a game must work offline and without dialogs. To keep analytics, ads, a login or an online leaderboard in your normal release, tell the two apart:

- **A web game at run time:** `window.pushplay` exists only inside the launcher (and in the check).

  ```js
  if (!window.pushplay) {
    loadAnalytics()
    showNewsletterPrompt()
  }
  ```

- **At build time:** `PUSHPLAY_BUILD=1` is set when the PushPlay build runs `build.command` or `npm run build`, so a bundler can leave a module out or define a flag.
- **A native game:** the environment variable `PUSHPLAY=1` is set when the launcher starts it.

"Quit to library" belongs only inside the launcher. Show it when `window.pushplay?.quit` exists (or `PUSHPLAY=1` for a native game), and your normal release never shows it.

## Inside the launcher

**The `window.pushplay` object** (web builds):

| Member | |
|---|---|
| `version` | The launcher's version |
| `gamingMode` | Whether the launcher is in its gaming mode (a game should then start out showing controller prompts) |
| `inputMode` | The launcher's current input mode |
| `quit()` | Close the game and go back to the library |
| `restart()` | Restart the game |
| `onPause(cb)`, `onResume(cb)` | Called when the launcher pauses and resumes the game |
| `ownPauseButton()` | The game draws its own on-screen pause button (with Quit to library in its pause menu): the launcher then hides its ≡ button for mouse and touch, so the two don't sit in the same corner. The kit's `ui.pauseButton()` calls it. Launchers before this ignore it |
| `phonesWaiting` | How many phones were connected as the launcher's remote when the game started (a game that takes phones opens its room at once when this is above 0) |
| `phoneRoom({ code } \| null)` | Tell the launcher the four-letter code of the game's phone room when it opens, and `null` when it closes: the launcher sends its remote phones in, and back when it closes or the game ends. Optional for a game on PushPlay's relay: the launcher also hears a party's room from the relay itself |
| `device` | `{ kind, performance }`: what the game is running on, set before the game's scripts run. `kind` is `'tv'`, `'tablet'`, `'phone'`, `'handheld'` or `'desktop'`. `performance` is `'low'` or `'normal'`: see *Slow devices* below. The mobile app sets it too. Older launchers and apps don't |

The window also gets the events `pushplay:pause` and `pushplay:resume`. Always write `window.pushplay?.…`: outside the launcher the object is undefined.

```js
window.addEventListener('pushplay:pause', () => pauseGame())
if (window.pushplay?.quit) pauseMenu.add('Quit to library', () => window.pushplay.quit())
```

**Slow devices.** A TV box or a streaming stick has a phone's GPU behind a 1080p or 4K screen. So the launcher and the mobile app tell the game how much the device can take:

```js
window.pushplay.device = {
  kind: 'tv' | 'tablet' | 'phone' | 'handheld' | 'desktop',
  performance: 'low' | 'normal'
}
```

`performance` is `'low'` on every TV, and on any device where this game was measured running slowly. Everywhere else it is `'normal'`. Outside the launcher and the app there is no `device`, and an older launcher or app doesn't set it either: treat that as `normal`.

```js
const low = window.pushplay?.device?.performance === 'low'
```

When it is `low`:

- **Render fewer pixels.** Draw one device pixel per CSS pixel instead of following `devicePixelRatio`. The app shows a 1080p TV as 960×540 CSS pixels at 2×, so the game draws 960×540 and the screen scales it up: a quarter of the pixels to fill.
- **Start on your lowest graphics setting.** Fewer shadows or none, fewer particles, no post-processing, simpler materials, and 30 frames a second if 60 won't hold.
- **The player's choice wins.** If the game has a graphics setting and the player picks one, save it and keep it, whatever the hint says later. Don't save a default the player never picked: the hint can change, for example when the game is measured again.

Quality follows `performance`, never `kind`: a desktop can be slow and a tablet fast. Use `kind` for what the screen is.

A game on the runtime files gets this from `pushplay update-runtime`. `fitCanvas` draws the fewer pixels by itself. `settings.data.quality` (`'low'`, `'medium'` or `'high'`, shown in Settings as **Graphics**) starts on `low`, and the game reads it wherever it can do less. A game that never reads it still gets the lighter canvas.

**Pausing.** The launcher pauses the game when its own menu opens. When that happens, stop the game, save, and wait for the player to resume; don't resume by yourself.

**Reserved keys.** F10, Start+Select held together, and Esc held for one second open the launcher's own menu (Resume, Restart game, Quit game) over the game; for mouse and touch the launcher draws a ≡ button. Never bind them. A short press of Esc or Start is yours, and pausing is the usual thing to do with it.

**Quitting.**

- A web game can always be left through the launcher's menu. Add "Quit to library" to your own pause menu as well, calling `window.pushplay.quit()`.
- A native game needs its own quit, reachable with a controller. On Linux the launcher also closes a native game when Start+Select is held for 3 seconds; on Windows and Mac it does not.

**Controls.** The game is played on a handheld with a controller, on the couch. Every screen must work with a controller alone, and text must be readable on a 7–8" 1280×800 screen. A controller has no hover, scroll wheel or typed text, so nothing may depend on them; anything aimed or dragged with a pointer also needs a stick-driven way to do it.

**Screens.** The same build is played on a handheld (16:10), on a TV or monitor (16:9, often 4K, a handheld docked or a PC from Big Picture), on an ultrawide, a laptop, a tablet (4:3 to 3:2) and, for web builds, a phone. Fill each of them: let the view grow to the screen's shape instead of drawing a fixed frame with black bars around it, put the HUD on the real edges and centre the menus. A bigger or wider screen may show more of the world, never make the game easier or harder: keep spawns, rooms and boards the size they are on the handheld. A game that letterboxes still passes; the check notes the bars it shows on a 16:9 screen. (Godot: stretch aspect `expand`. Unity: a Canvas Scaler that matches height and a camera that keeps its vertical size. A game on the runtime files: `fitCanvas(canvas, { w: 1280, h: 800, fill: true })`, which the starter uses.)

**Where each kind of build plays.**

| Build | Plays on | Limits |
|---|---|---|
| Web | Everywhere: handheld, Windows, Mac, Linux, the phone app, Discover | Must work offline |
| Native | Only the system it was built for | A Windows-only game does not run on a Steam Deck in PushPlay: there is no Proton. The phone app and Discover take web builds only. |

From a PushPlay release the launcher installs the native build for the device when there is one, and the web build otherwise.

## Phones

The phone app plays web builds: of games listed on Discover, and of any repo you link in it (Library → Add game → Connect GitHub, or a public repo by its address), exactly as the launcher does. A game marked `"web": { "isolated": true }` is served isolated there too, as in the launcher. Pre-compressed files (`.br`, `.gz`) are not supported in the phone app.

**The phone app is stricter about what a page may run.** It serves every game with a content security policy: the game's own files only (plus PushPlay's relay for an online or party game), **no inline `<script>`** with code in it and no `onclick`-style attributes, **no `eval()` or `new Function()`**, and no iframes. WebAssembly is fine. The launcher doesn't enforce this, so a game can play there and not start on a phone. The check serves every web build with the same policy, reporting only, and adds a ⚠ for each kind of thing a phone would block. Most engines' web exports already follow it; for your own page, put the code in a `.js` file the page loads.

A game earns the **Phone** label when it is laid out for a phone, plays with touch alone and says so in the manifest:

```json
"inputs": ["gamepad", "keyboard", "touch"],
"phone": { "orientation": "portrait" }
```

`orientation` is `"portrait"`, `"landscape"`, or `"any"` for a game that lays itself out both ways. A game that stays in a landscape handheld layout earns **Tablet** instead, and plays there by touch when `touch` is in `inputs` (with only `gamepad`, once a controller is paired). A party game doesn't earn Phone: a phone joins one as a controller.

What a phone layout needs:

- **A phone-shaped space.** Portrait **720×1280** for one-thumb games (tappers, stackers, runners, puzzles, cards); landscape **1280×720** for two-thumb games with a stick and buttons. Better still, fill the whole screen: phones differ in shape, so treat that size as the minimum and let the view grow, without letting a bigger screen make the game easier.
- **Text of at least 32 px** in that space (40 px reads comfortably), headings from 44 px.
- **Tap targets of at least 56 px**, on-screen buttons at least 64 px and 24 px apart.
- **Safe areas.** Phones draw under the notch and the home indicator. Nothing the player reads or taps goes there; backgrounds may. Keep the HUD 32 px inside the safe area. In CSS these are the `env(safe-area-inset-*)` values; read them when the phone turns, too.
- **Thumb zones.** Everything pressed during play goes where thumbs rest: the bottom third in portrait, the lower two-thirds of each side in landscape. The HUD goes at the top, read-only. The pause button, in a top corner, is the only tap target up there.
- **Touch alone.** No hover, no right-click, no keyboard. Every menu a player can leave needs a visible Back item. Fingers are imprecise and hide what's under them: no tiny targets, snap drags to a grid or to targets.
- **Pause when hidden.** A call, the lock button or switching apps hides the page at any moment (`visibilitychange`). Pause and save; never resume by yourself. The first frame after coming back can be seconds long, so cap your time step.
- **A controller still works.** A phone or tablet with a Bluetooth controller should play like a handheld: hide on-screen controls when a controller is in use. Don't write your own orientation lock; the PushPlay app turns the game as the manifest says.

For a JavaScript game on the runtime files the check plays a phone game with touch only at 390×844 (portrait) or 844×390 (landscape) at 3× pixels: menus by tap, the pause button, a pause when the page is hidden, and no text under 32 px. `pushplay new-game <id> --phone portrait|landscape` starts a game already laid out this way, and `pushplay dev --host` serves it on your Wi-Fi to try on a real phone.

### Phones with a controller

A game that doesn't play by touch (a shooter, a racer, anything built for a controller) can still play on a phone once a controller is paired to it. Say so with `phone` and leave `touch` out of `inputs`:

```json
"inputs": ["gamepad", "keyboard", "mouse"],
"phone": { "orientation": "landscape" }
```

The game earns **Phone** and **Controller**, so the phone app lists it on a phone with "Pair a controller to play" until one is paired, and as playing there once one is. `landscape` fits it best: a phone in a controller clip or on a stand is held sideways, and a game laid out in 1280×800 is already landscape.

On a phone or tablet with only its touch screen, the game must not show menus that touch can't play. For a game on the runtime files, `device-gate.js` does it ([The runtime files](#the-runtime-files-optional-javascript-only)): it stands in front of the game's screens, asks a phone held upright to turn sideways, then asks for a controller and lets the game in on its first press. A keyboard or mouse used on the device lets it in too, for a game that lists them. A controller that disconnects pauses the game (the runtime's pause hook) and the gate comes back until one is paired again. On a Steam Deck, a PC or a TV it never shows. A tap on it in a phone's own browser goes full screen and locks the screen sideways; inside the launcher and the app it leaves the screen alone.

The check plays such a game on a phone (844×390 at 3× pixels for `landscape`): first with no controller, where a tap on the title must not start play (a ⚠ when it does), then with a controller paired, where A must start play, the page being hidden must pause and Start must pause. Text under 32 px is a ⚠ here, not a failure, because the same layout also plays on a handheld and a TV: make the HUD and menus larger on a phone where you can.

## TVs

The PushPlay app also runs on Android TV, Google TV and Fire TV. A game plays on a TV when it has earned the **TV** label and the TV has one of its controls: phones, or a controller once one is paired. A game earns the label in the check's **TV pass**, which every web build gets after it has passed everything else. Nothing in the manifest asks for it or turns it on.

The TV pass is the one part of the check that can't fail a build. A game that doesn't earn TV is published as before and plays everywhere else it did; it just isn't listed for TVs. The check says why, so you can decide whether to do something about it:

```
TV label: not earned. The game still passes and is published; it just isn't listed for TVs. Why:
  - Back on the remote didn't open the game's menu: state.screen is "playing", not "paused". …
  Frame time with the CPU slowed 4×: median 16.7 ms, 95th percentile 18.2 ms (59 drawn frames a second over 18 s of play).
```

The pass opens the game the way the app shows it on a 1080p TV: a window of 960×540 CSS pixels at 2×, with `window.pushplay.device` saying `{ kind: 'tv', performance: 'low' }` (see *Slow devices* under [Inside the launcher](#inside-the-launcher)). All five of these must hold:

1. **It plays with what a TV has.** A TV has its remote, controllers people pair with it, and phones. So `inputs` includes `"gamepad"`, or the game is played with phones: a [party game](#party-games), or [phones as controllers](#phones-as-controllers-any-game). And the remote alone must get the game going. A remote sends the arrow keys and Enter (its OK button): Enter on the title's first item must start play, or show the screen that asks for a controller or phones (a party game's lobby is that screen). If the game stops on a screen asking for a controller, A on a controller must start play from there. A game doesn't have to be playable with the remote: the remote is for menus.
2. **Back opens its menu.** On a TV the remote's Back doesn't quit a game. The app opens its own menu over it (Resume, Restart game, Quit to Library) and tells the game it is paused, exactly as the launcher does: the `onPause` callbacks of `window.pushplay` are called and the window gets `pushplay:pause`. The game must open its pause menu then, and not play on behind the app's. A party game is asked the same thing while phones are playing it.
3. **It reads from the sofa.** No bars: the picture covers the whole 960×540 window (see *Screens* under [Inside the launcher](#inside-the-launcher)). And no text drawn on the canvas is smaller than 15 px measured in an 800-tall space, which is 20 pixels on a 1080p screen. The check measures the title, every screen the title menu opens, Settings, play and the pause menu, and names the screen the small text was on. To find those screens it reads `window.__game.titleMenu` and `pauseMenu` (`items`, each with an `id` and a `label`, and `selected`, the focused item, as `createMenu` has them), moves with the arrow keys and chooses with Enter; it never chooses Quit to library, and B or Esc must lead back to the title. A game that doesn't show its menus that way is measured on the title, in play and when paused only. That is the floor, not the aim: menus and HUD read best from 24 px up.
4. **It follows the device hint.** For a game on the [runtime files](#the-runtime-files-optional-javascript-only): `fit.js`, `save.js` and `settings.js` say `runtime v26` or later in their first line, because those draw one pixel per CSS pixel on a TV and start the graphics on low. If they are older the check says so, and `pushplay update-runtime` is the whole fix. For any other game: it must not draw the TV's full 2× picture. A canvas of 1920×1080 or more on that 960×540 window means it follows `devicePixelRatio` and not the hint.
5. **It isn't grossly slow.** The pass slows the browser's CPU 4× and plays for 20 seconds, with a controller's stick moving and A pressed now and then (a party or online game waits in its lobby, since one copy can't play it). The game must not average under 24 frames a second over the last 18 of them, counting the frames it **draws**: an animation frame counts when the game drew on a canvas in it, so a game that caps itself at 30 by skipping every other frame reads 30, not 60. (A game with no canvas, drawn with the page itself, is counted by the animation frames it is given.) That is the app's own line for "this game runs slowly on this TV", so a game made to run at 30 is fine. The median and the 95th-percentile frame time are printed either way. **For a 3D game this condition is measured but not judged:** a game that draws with WebGL (three.js, Babylon.js, an engine's web export) gets its frame times printed, and they never count against it. The other four conditions apply to it as to any game.

To see which screen the game is on, the pass reads `window.__game.state.screen` (`'title'`, `'playing'`, `'paused'`, `'lobby'`), which the starter games set. A game that doesn't say can't show that the remote starts it or that Back opens its menu, so it doesn't earn TV; the message says what to add.

**What the fifth condition does and doesn't tell you.** It is a modest bar on purpose. It catches a game that is far too heavy for a TV box. It does **not** promise a frame rate on a streaming stick: the check runs in a headless browser on a build server, not on a TV. A game that passes may still run slowly on a weak stick (the app then says so once, on that TV). The slow-down, the 24 frames a second and the 15 px are first guesses that will be tuned against real TVs. If your game doesn't earn TV on frame time, the first things to try are the ones under *Slow devices*: fewer pixels, and your lowest graphics setting where `performance` is `'low'`.

**Why a 3D game isn't judged on it.** The build server has no graphics chip. It draws WebGL with a software renderer on its CPU, which is far slower than the chip in even a cheap TV box, so a slow result there would deny a 3D game the label for the build server's weakness and not its own. The check still measures it and says so:

```
TV label: earned. Frame time with the CPU slowed 4×: median 96.2 ms, 95th percentile 118 ms (10 drawn frames a second over 18 s of play). Measured, not judged: this is a 3D (WebGL) game, drawn here by the build server's software renderer, not a TV's graphics chip. Real TVs decide: the app notes a game that ran slowly on one.
```

Read those numbers as a rough comparison between two builds of your own game, not as what a TV will do. Real TVs decide for a 3D game: the app measures it there and notes a game that ran slowly. So a 3D game that earns TV still has to be light on a slow device; follow *Slow devices*. A game counts as 3D here when a canvas on its page has a WebGL context; one that only asks whether WebGL exists, on a canvas it never shows, is judged like any 2D game.

The pass adds about 25 seconds to the check of each web game. `KIT_SKIP_TV=1 pushplay check` leaves it out while you work on something else (it then prints `TV label: not checked`); the GitHub build always runs it, and a build that skipped it never earns the label.

## Party games

A party game runs on the handheld or PC plugged into a TV, and everyone plays from their phone: they scan the QR code on the lobby screen, or open the address shown there in any browser and type the room code. Controllers plugged into the machine can join too. Think of quizzes, drawing and bluffing games, card games with hidden hands, or action games with phones as gamepads.

Party games are JavaScript games built on PushPlay's runtime files, which carry the connection, the lobby and the QR code:

```sh
pushplay new-game <id> --party [--controller <layout>|custom] [--players 3-8]
```

- **Phones show a shared layout,** the same tested controller in every game, or a phone screen of your own. Up to 16 players. Try them all with `pushplay controllers`, which shows what the game reads as you press (`--host` opens it on a phone on your Wi-Fi):

  | Layout | The phone shows | The game reads | Made for |
  |---|---|---|---|
  | `classic` (default) | a floating stick, A B X Y, pause | `x`, `y`, buttons `a` `b` `x` `y` | most action games |
  | `pad` | `classic` with only A and B | `x`, `y`, `a`, `b` | the simplest gamepad |
  | `twin` | two sticks, LT and RT along the top | `x`, `y`, `aimX`, `aimY`, `lt`, `rt` | twin-stick shooters |
  | `gamepad` | a whole controller: two sticks, A B X Y beside the right stick, LB RB LT RT along the top, Back, and pause as Start | `x`, `y`, `aimX`, `aimY`, buttons `a` `b` `x` `y` `lb` `rb` `lt` `rt` `select` | games that need both sticks and the face buttons |
  | `dpad` | an 8-way d-pad, A and B | `up` `down` `left` `right`, `x` and `y` in steps | retro, puzzle, grid games |
  | `tap` | the whole screen is one button | `a`; every finger is a press | rhythm, one-button, reaction |
  | `swipe` | swipe in four directions, tap | one press of `up`/`down`/`left`/`right` per swipe; a tap is `a` | snake, sliding blocks, lanes |
  | `slider` | one slider (or upright, or springing back), A | `value` 0..1 and `x` -1..1 | paddles, steering, aiming |
  | `trackpad` | a laptop-style trackpad, A, B | a pointer on the TV (`pointer.x`, `.y`, `.dx`, `.dy`); tap is `a`, two-finger tap `b` | point-and-click, cards, strategy |
  | `choices` | a prompt, a private card, answer buttons | `{ pick: i }` messages | quizzes, votes, hidden roles |
  | `motion` | tilt, steering and swings (see *Motion controls* below) | `motion.js` | swinging, steering, motion games |

  `--controller custom` starts a phone screen of your own instead (`controller.html`, for a hand of cards, a drawing pad, anything no layout covers).
- **Knocks** (`knocks: true` in the layout's settings): a knock on the phone's left or right edge is one press of LT/RT on `twin` and `gamepad`, LB/RB on the others (or buttons the game names), read from the motion sensors. Presses only, never held. Never make a knock the only way to do something: some phones have no sensors, iPhones ask permission first and only over https, and some players won't want to.
- **Change the layout any time,** for everyone or one player: `party.controls({ layout: 'choices', prompt, choices })` for a vote, then back to `party.controls('classic')`. The game sets labels (`labels: { a: 'Jump' }`), hides buttons (`hide: ['y']`), drops the pause button (`pause: false`) and themes it (`theme: { accent, bg, fg, button, font, radius, icons }`: `font` is `system`, `rounded`, `serif`, `mono` or `condensed`, since phones get no web fonts, and icons are small inline SVGs). A layout itself is never edited: the kit keeps it up to date in every game, and a phone that has played one game already has it. Anything a layout can't do is a custom phone screen.
- **Read every player the same way.** `party.pad(id)` is a gamepad for any player, whether they hold a phone (on a layout) or a controller plugged into the machine: `x`, `y`, `aimX`, `aimY`, `value`, `pointer`, `held(b)`, `pressed(b)`, `released(b)`. A press lasts one frame even if the network squeezes it between two messages. Every layout has a pause button that reads as `pressed('menu')`: pause the game on it.
- **The TV runs the whole game.** Phones only show what they are sent and send back taps. Each frame the game reads every player's input the same way, whether it comes from a phone or a plugged-in controller.
- **Who sees what.** `party.public` goes to every phone (the prompt, the choices, whose turn). `party.view(id)` goes to one player's phone only (their hand, their secret role). Everything else stays on the TV. Never put a secret in `party.public`.
- **A custom phone screen is one file,** `controller.html`, with its styles, script and images inline. The TV sends it to each phone, where it runs with no network. Design it for a phone held in one hand: big tap targets, one decision per screen. Text fields are fine there.
- **The lobby works with every input.** Players join from phones or with A on a plugged-in controller. The host starts with A, Space/Enter, the first phone's Start button, or by tapping or clicking the lobby's on-screen Start button (dimmed until enough players are in); B, Backspace, right-click or the on-screen Back button go back to the title. So a tablet with no controller can host.
- **Phones send what their holders choose.** Anyone with the room code can join an open party and send anything, so treat what a phone sends as untrusted: check its type and range before using it, never run it or show it as markup, and never let it decide anything for other players beyond that player's own moves. On the runtime files `party.pad(id)` already checks and clamps a phone's controls; check `party.on('msg')` data and the raw `party.inputs[id]` yourself (the starter checks its own). `party.lock()` stops new players joining once you no longer want any; players already in can still come back.
- **In the launcher, phones follow the player in.** A phone that is the launcher's remote is sent into the game's party by itself when the room opens, with the same name: no second code to scan, and it goes back to being the remote when the game ends. A game tells the launcher its room code when the room opens, and that the room closed when it does (`phoneRoom` under *Inside the launcher*); the runtime files do this. Outside the launcher nothing changes.
- **Pause freezes the game,** because the TV runs it. Phones that drop (a locked screen, Wi-Fi) keep their seat for two minutes; show those players dimmed and skip their turn.
- **Every menu works from the phones.** Players are across the room with phones in hand; nobody should have to get up and touch the TV (or the tablet hosting the party) to resume, restart, change a setting or quit. Whatever menu the TV has open (pause with its Settings and Quit to library, settings, results) must also be workable from any phone. On the runtime files, `phone-menus.js` publishes the open menu and `controller.js` shows it on every phone as buttons, with each tap fed into the same menu as if pressed on the TV; the party starter wires it up.
- **Delay.** Phones reach the game through PushPlay's relay: about 50–150 ms, fine for party, quiz, card and brawler games. Where the phone and the game can, a phone's input also takes a direct link (WebRTC, introduced through the relay): about 5–20 ms when both are on the same Wi-Fi, which makes the gamepad layouts fit action games. Input goes both ways and the first copy wins, so a direct link that can't open or drops costs nothing. On the runtime files it is on by default (`createParty({ direct: false })` turns it off; `stun: ['stun:…']` lets it try across networks too, through a STUN server you name), and `party.players[i].link` says which way a phone's input comes. Precise aiming still wants a real controller.
- Set `"party": true` and the tag `"party"` (the scaffold does). `pushplay dev` lets phones on the same Wi-Fi join by scanning the lobby's QR code. The check brings headless phones that join, play, see only their own private view, and reconnect.

**Motion controls** (`--controller motion`). Phones know which way gravity points and how fast they are turning. They don't know where they are in the room or where the TV is.

| Works | Doesn't work |
|---|---|
| Tilt (a tray, a marble maze), a steering wheel, swings, flicks and shakes, grip-swing-release (bowling, throwing), timing ("hit it now") | Pointing at the screen like a light gun, tracking the phone's position, precise continuous aiming |

Gestures are detected and timed on the phone, so timing games work despite the delay. iOS asks for motion permission only after a tap and only on an https page; the published build is https, while `pushplay dev` over Wi-Fi is plain http, so phones fall back to a touch pad there. Test motion on the published build. A motion game plays with the inputs that suit it: add a controller, a keyboard, a mouse or touch where the game still makes sense with them (a stick can tilt a maze; nothing stands in for swinging a bat), list only those in `inputs` next to `"phones"` and `"motion"` (`["phones", "motion"]` alone is fine), and always offer a re-center button. Whatever it lists must work.

**Safety first.** People swing, flick and shake their phones in a living room. Before the first motion of a party, a motion game shows a safety screen on the TV and the same card on every phone: give yourself room (keep clear of people, pets, the TV, lamps), hold on tight (a firm grip all the way through; a grippy case or a wrist strap helps; in a grip-and-release game you let go of the button, never the phone), and a smooth, controlled motion reads just as well as a wild one. The game waits until every phone has tapped I'm ready, or until the TV starts it anyway after a couple of seconds, so a phone that dropped out can't block everyone. Show it once per party, and to anyone who joins later before their first motion; play with a controller alone skips it. On the runtime files, `motion.safety` in `motion.js` (added by `--controller motion`) holds the round and asks each phone, `controller.js` shows the card, and `drawSafety()` draws the TV screen.

## Camera games

A game the camera watches (body tracking, a dance game, waving at the screen) lists `"camera"` in `inputs`, beside the controls it also plays with. Only such a game can use the camera in PushPlay, and only once the player allows it:

- The first time the game starts, PushPlay asks: "*Game* wants to use your camera. The picture stays on this device." **Allow** or **Not now**. The answer is kept for that game and can be changed on its page. A phone or tablet also shows its own camera prompt the first time.
- Ask for video only (`getUserMedia({ video: … , audio: false })`): PushPlay never gives a game the microphone.
- **The picture stays on the device.** Track the body on the device (MediaPipe's web tasks, for example) and bundle the model and its WebAssembly with the game; never send camera frames or recordings anywhere.
- **Play without it too.** There is no camera on a Steam Deck or most TVs, and a player may say Not now: then `getUserMedia` rejects with `NotAllowedError` (or `NotFoundError`), and the game says so in plain words and falls back to the other controls it lists. The check plays it that way, with no camera, so a game that lists only `"camera"` gets a ⚠.
- Turn the camera off when it isn't needed (on the title screen, in menus): stop the stream's tracks, and its light goes out.
- In a browser outside PushPlay, the camera needs an https page or `localhost`, so `pushplay dev` on the same computer works, and a phone on the Wi-Fi doesn't.

[Camera Lab](https://github.com/Visual-Zone-Development/camera-lab) is a worked example: slashing with your hands, matching poses and a live bench of what the tracking delivers.

### Phones as cameras

A party game can use each player's phone as their camera instead: everyone stands their phone up facing them, and the game on the TV (or a PC, or a tablet) plays with every player's body at once, each tracked by their own phone. A TV needs no camera of its own.

- **List `"phones"` and `"camera"`** in `inputs` (`["phones", "camera"]` for a game played with phones alone) and set `"party": true`. With both listed the camera is on the phones; `"camera": "device"` says it is the screen's own webcam after all, and `"camera": "both"` that the game takes either. PushPlay never asks for the TV's or the launcher's camera for a phone-camera game: a game that also plays with the screen's own webcam must say `"camera": "both"`, or the launcher refuses its `getUserMedia` call without asking the player, and its page shows no Camera switch. The check warns (⚠) when a game's own code calls `getUserMedia` while its camera is on the phones.
- **The join page does the camera, never your phone screen.** The phone screen asks for it (the shared `camera` layout does it for you; a `controller.html` of your own calls `controller.camera.on()`). The join page then shows its own card in plain words ("The video stays on this phone. Only the positions of your head, arms and legs go to the TV", with setting-up and room-to-move tips), then the browser's camera prompt, runs body tracking (MediaPipe Pose Landmarker, lite) on the phone, and shows a small preview with the skeleton so the player can set the phone up. Only the 33 body points go to the TV, up to 30 times a second, about 6 KB/s a phone: **no picture ever leaves the phone**. The model and its WebAssembly come from the relay that serves the join page (about 9 MB the first time, then cached by the phone), never from another host.
- **On the TV,** `party-camera.js` turns what each phone sends into one camera per player, in the same shapes as a webcam tracker: `cams.of(id).person.landmarks` (33 smoothed points, mirrored, 0–1 of that phone's picture), `.hands[0|1]` (x, y, speed, trail, seen), `.status` and `.message` (plain words for the TV: "Ana: step into your phone's picture"). Readings are timed on each phone when its frame was taken and put on the TV's clock, so hand speeds don't jitter with the network.
- **Say on the TV what each phone is doing** (`cams.of(id).message`), and wait for every player who is playing to be seen before a round starts. A player who says Not now, or whose phone has no usable camera, needs another way in: a controller, or the phone's own buttons.
- **Https only.** Phones get the camera only on an https page: the published join page is. `pushplay dev` over Wi-Fi is plain http, so on a phone the camera says "needs https" there; try it on the published build, or in a desktop browser on the same computer, where `localhost` counts as secure.
- **The app.** The PushPlay app's join screen lets the relay's join page, and nothing else, have the phone's camera (video only) on Android. On iPhone and iPad, players join from the browser (scan the QR code) until the app's iOS join screen arrives.

`pushplay new-game <id> --party --controller camera` starts one: it adds `party-camera.js` and lists `"phones"` and `"camera"`. The check holds a phone-camera game to being a party game with `party-camera.js`. Read [Camera Lab](https://github.com/Visual-Zone-Development/camera-lab)'s party mode for a full game: Pose Wall and Slash for up to four players, each on their own phone.

## Phones as controllers (any game)

A game that isn't a party game can take phones as controllers too, single-player included: someone without a controller picks up their phone and plays. Everything about joining and the layouts is as for party games above; what differs is that the game doesn't change. Each phone that joins is one more controller.

- **Show how to connect** on a screen of its own, reached from the title and pause menus ("Connect a phone"): a QR code, the address to open and the room code, and who is connected. Open the room only when that screen is first shown, so someone playing with a controller never touches the network.
- **A phone is a controller.** Read it exactly as a plugged-in controller: the same stick and buttons, pausing on its pause button. In a local multiplayer game each phone is one more player.
- **Pause when a phone drops** (its screen locks, the Wi-Fi changes), as when a controller is unplugged. It keeps its place for two minutes and carries on when it's back.
- **Let new phones in only while the screen shows,** and for half a minute after, then lock the room, so nobody who sees or guesses the code later can join a game in progress. Phones already in can still come back after dropping.
- **In the launcher,** if the launcher says remote phones are connected when the game starts, open the room straight away and tell it the room code (`phoneRoom` under *Inside the launcher*): those phones become controllers the moment the game starts, with no screen to show.
- Pick the layout that fits, and change it when the game needs (`classic` for most games, `dpad` for a puzzle game, `tap` for a one-button game). Phones are an extra controller here, so the game still plays with what `inputs` lists (usually a controller, a keyboard, a mouse and touch) without any phone.

On the runtime files, `phone-pads.js` does all of it, launcher hand-off and locking included: `connectPhones(input, { layout: 'pad', labels: { a: 'Jump' } })` once, `phones.drawCard(ctx, x, y)` on the connect screen and `phones.menuItem` in the menus. Each phone is a pad in `input.pads`, so `input.x`, `input.held('a')` and `input.pressed('menu')` include it, and `input.onPause` fires when one drops. `pushplay new-game <id> --phones` starts a game with it wired up; an existing game imports `./phone-pads.js` (from JavaScript or TypeScript, anywhere in its code folder) and runs `pushplay update-runtime`, which adds the files beside its other runtime files. `pushplay dev` starts a local relay on your Wi-Fi for such a game, so a phone on the same network can scan the connect screen's QR code. The check opens the room, joins a headless phone and moves its stick.

## Generated art

Optional. Art drawn in code or by hand is the default, and every game works without this. If you have an image-generation API key, `pushplay art` can make painted sprites, textures and key art from a list of prompts. Generation runs only on your machine; the images are saved into the game folder and bundled like any other asset, so the game still never touches the network.

**Keys.** Set one of these in the environment, or in a `.env` file at the repo root that you keep out of git:

| Variable | Provider |
|---|---|
| `OPENAI_API_KEY` | OpenAI image models (transparent backgrounds built in). `OPENAI_IMAGE_MODEL` overrides the model. |
| `GEMINI_API_KEY` | Google Gemini image models. `GEMINI_IMAGE_MODEL` overrides the model. |
| `REPLICATE_API_TOKEN` | Replicate. `REPLICATE_IMAGE_MODEL` (`owner/name`) picks the model. |

With several keys set, `ART_PROVIDER=openai|gemini|replicate` picks one. Never commit a key or put one in a game's code.

**Nothing is charged until you agree.** Every run prints an estimate first. In a terminal it asks, e.g. `This charges about $0.60 to your openai account. Generate 12 image(s)? [y/N]`, and anything but `y` cancels. With no terminal to answer (a script, CI) it stops at the estimate and exits with code 2 unless you passed `--approve <$>` and that amount covers the estimate. A run stops at 12 images unless you pass `--max`, defaults to medium quality and skips images that already exist. Prices are your provider's; check its pricing page.

**The prompts** are in `art/prompts.json`: one shared `style`, reusable `clauses`, and one short line per asset.

```json
{
  "style": "Game art for a top-down arcade space game. Bold hand-painted sci-fi style, readable at 64 px. No text or logos.",
  "clauses": { "isolated": "One object, centred, empty margin on every side. No ground, no shadow, no frame." },
  "quality": "medium",
  "assets": [
    { "id": "courier", "prompt": "A small cargo courier spaceship.", "use": ["isolated"], "transparent": true, "out": 256 }
  ]
}
```

`id` is the file name (`assets/art/<id>.png`); `size` is `1024x1024` (the default), `1536x1024` or `1024x1536`; `transparent` asks for a transparent background; `out` scales the longest side down to that many pixels.

```sh
pushplay art --dry             # prompts and cost estimate, no calls
pushplay art                   # generate what's missing (12 per run at most); asks first
pushplay art --approve 0.60    # no terminal: generate once you have agreed to about $0.60
pushplay art courier --force   # redo one asset (also asks)
pushplay art --list            # which assets exist
```

Each run saves the raw images to `art/raw/` (added to `.pushplayignore`, so they aren't shipped), writes the finished PNGs to `assets/art/`, updates a *Generated art* section in `assets/CREDITS.md`, and prints the path of a contact sheet. Look at the contact sheet before using the images. Keep bundled assets small (under 30 MB in total) and check your provider's terms for commercial use.

## The runtime files (optional, JavaScript only)

If you are starting a JavaScript game from nothing, PushPlay has a small set of plain ES modules that do the parts every launcher game needs: controller, keyboard, mouse and touch as one input, menus that work with all four, scaling, saves, settings, sound and on-screen touch controls. They are optional. A game that uses them is held to more by the check (each input it lists alone, pausing, scaling), and in return gets "Quit to library", auto-pause and the launcher's hooks without writing them.

```sh
pushplay new-game <id> [--workshop] [--vite] [--online --players 2-4 | --party [--controller <layout>|custom] | --phones] [--phone portrait|landscape] [--name "Title"]
```

It writes a working starter with title, pause and settings screens, the runtime files, `pushplay.json`, placeholder art (the check notes it until you replace it), and the workflow file if the repo has none. `--workshop` puts the game in `games/<id>/` so one repo can hold many; `--vite` adds a bundler for npm packages such as three.js.

| File | What it does |
|---|---|
| `input.js` | One view of controller, keyboard, mouse and touch; button labels for the device in use; pause requests from the launcher |
| `menu.js` | Menus that work with every input; adds "Quit to library" to the pause menu inside the launcher. `style: 'console'` is the standard look: square rows that keep their size and place, the focused one raised with a straight accent bar and its description shown under the rows |
| `fit.js` | Scales a 1280×800 space (or a phone space) to any window; with `fill` the space grows to the screen's shape so there are no bars; safe areas; fewer pixels on a slow device |
| `audio.js` | Master, music and SFX buses; generated tones and noise; bundled files; unlocks on first input, mutes on pause, and starts the sound again when the browser stops it (a call, headphones, the output device changing) |
| `save.js` | Versioned saves and the player's settings in `localStorage` under the game's id; the graphics quality starts from the device (`settings.data.quality`) |
| `settings.js` | The Settings screen: volumes, reduced shake and flash, text size, graphics, your own options. `style: 'console'` puts them in sections with every choice shown and the focused one explained |
| `ui.js`, `ui-templates.js`, `fonts.js` | A game's screens: the title with the game's key art, the pause screen with its stats, the results. `createTheme()` gives them the game's colours, fonts and logo. `createUI({ template })` picks the layout: `console` (PushPlay's own look, the default), `marquee`, `storybook`, `party`, `cinematic` or `zen`, or one of the game's own. New games start on it |
| `prompts.js` | Button-prompt icons for the device in use |
| `touch.js` | An on-screen stick and buttons for touch play |
| `device-gate.js` | For a game that doesn't play by touch: on a phone or tablet with only its touch screen, asks the player to turn the phone sideways and pair a controller before the game takes input (see [Phones with a controller](#phones-with-a-controller)) |
| `net.js`, `lobby.js` | Online games (`--online`): rooms, synced state and a lobby through PushPlay's relay |
| `party.js`, `party-lobby.js`, `qr.js`, `controller.js`, `controller-layouts.js`, `phone-menus.js`, `net.js` | Party games (`--party`): phones as controllers and their shared layouts, the lobby and its QR code, the TV's menus and the safety card on the phones |
| `motion.js` | Motion party games (`--controller motion`): tilt, steering and swings from the phones |
| `phone-pads.js` (with `party.js`, `qr.js`, `controller.js`, `controller-layouts.js`, `net.js`) | Phones as controllers in any game (`--phones`) |

Each starts with the header `pushplay runtime vN`. Don't edit them: `pushplay update-runtime [id ...]` replaces them with the current versions in the named games (every game when you name none) (and adds missing ones, such as `touch.js`), leaving alone any file of the same name that you wrote yourself.

### Menu templates

`ui.js` draws a game's title, pause and results screens in one of six layouts, dressed in the game's theme (`createTheme`: its colours, fonts, `logo`, and optionally `radius`, `panel`, `texture` and `focus`). The layout is one word, `createUI({ template })`:

| Template | Looks like | Suggested for |
|---|---|---|
| `console` | PushPlay's own look: a list down the left, the key art on the right | Anything; the default |
| `marquee` | Arcade: a big centred name, chunky buttons, scanlines | `pixel-art`, `retro`, `neon`; arcade, platformer, racing, rhythm |
| `storybook` | The key art full screen, the menu on a framed paper card, a serif title | `cozy`, `wholesome`, `hand-drawn`, `story-rich`; adventure, RPG |
| `party` | Big coloured tiles in a grid, the players along the bottom | Party games, `phones`, `local-versus` or `local-coop` modes, 3+ players on one screen; party, sports |
| `cinematic` | The scene full screen, a text-only menu low on the left | `spooky`; horror, survival |
| `zen` | A centred title, a small centred menu, a lot of space | `minimalist`, `relaxing`; puzzle, card & board, educational, trivia & word |

`pushplay new-game --menus <template>` starts a game on one; without it a game everyone plays on one screen (a party game, or 3+ local players) starts on `party` and the rest on `console`. `pushplay menus` suggests one from `pushplay.json` and says which field chose it: how the game is played together first, then its mood and look tags (in their order), then its first genre. It is only a suggestion: any template works for any game, and nothing checks it.

The settings screen (`settings.js`, drawn with `screen.draw(ctx, { ui })`) and the lobbies follow the same template and theme: pass the game's `ui` to them, `createLobby(net, input, { title, ui })` and `createPartyLobby(party, input, { title, ui })` (and `drawJoinBadge(ctx, party, x, y, { ui })`). Their old options (`accent`, `ink`, `quiet`, `panel`, `font`) still work and win over the theme.

The theme's look tokens, each the template's own when left out:

| Token | Values | What it changes |
|---|---|---|
| `logo` | an image, or a function `(ctx, rect)` | Drawn in place of the game's name on the title and in the party lobby |
| `radius` | px | Corners of panels, buttons and choices |
| `panel` | `flat`, `paper`, `glass` | Panels: the surface colour with a hairline; a card with a shadow, paper grain and a frame inside its edge; the ground, see-through |
| `texture` | `grain`, `paper`, `scanline`, `none` | Laid over the whole screen |
| `focus` | `bar`, `soft`, `ring`, `line` | How a list marks its focused entry: a straight accent bar; a rounded tint of the accent; a ring; a line under it. With a `radius` above 0, `bar` is drawn as `soft` |

There are three ways in: use a template as it is (the runtime keeps it up to date), start from one and make it your own (`pushplay eject-menus <template> [id]` copies its drawing code into the game's own `menus.js` and points `createUI` at it; `update-runtime` never touches that file), or draw the menus yourself from scratch.

### Menus of your own

A template you ejected, or menus drawn from scratch, are the game's own. Whatever they look like, they keep these:

- **Every menu is a `menu.js` menu.** `createMenu(items)`, `menu.update(input, dt)` each frame, and items drawn where `menu.rect(i)` says they are (or placed with `menu.place({ x, y, width, look })`), so a controller, a keyboard, a mouse and touch all work and the check can find them. Draw from `menu.items`, `menu.selected` and `menu.hovered`.
- **The check can see the screens.** `window.__game = { state, titleMenu, pauseMenu, pauseButton }`: `state.screen` is `'title'`, `'playing'`, `'paused'`, `'settings'` or `'gameover'`; the check taps and clicks `titleMenu`'s first item, presses Start or Esc to pause, and taps `pauseButton` (≥ 56×56 px during play, inside `fit.safe`).
- **The pause menu** keeps Resume first, then Restart (if the game has one), Settings and Quit to title, with the id `resume` on Resume so `menu.js` adds Quit to library inside the launcher.
- **Text** is at least 15 px at the 1280×800 size (32 px in a phone game; menus read best from 24 px up), multiplied by the Text size setting: `ui.px(size)` and `ui.font(kind, weight, size)` do both. Everything sits inside `fit.safe`.
- **Focus never moves or resizes an item**, so nothing jumps under a pointer, and an accent edge (a bar marking the focused item) is always a straight line on a square shape: a rounded item shows focus with a ring or a fill.
