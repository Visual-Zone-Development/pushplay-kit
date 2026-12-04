---
name: cover-art
description: Make or improve how the game in this repo looks in the PushPlay library and on its game page — the 720×500 cover with the title (art/cover.svg or cover.html), the 3840×900 hero (art/hero.svg), the 3840×640 banner and 1920×1080 landscape the build draws from it (or from art of their own), the game page's 1920×1200 screenshots and short clip (pushplay screenshots, from art/shots.json), and the screenshot the build captures about 3 seconds into play. Use for "make the cover", "the cover looks bad / generic", "new banner / hero", "the art looks cropped on a TV / ultrawide", the check's notes about placeholder art, art over 6 MB or missing screenshots, the art step of new-game, "make screenshots", "record a clip / trailer", "the screenshot is boring / shows nothing / is just the title", or before announcing a game.
---

# Cover art, screenshots and the clip

Follow the `pushplay-rules` skill and the game's style sheet (the `art-styles` skill; the style is named in `DESIGN.md` and written out in `STYLE.md`). `pushplay` is the command the `pushplay-rules` skill gives you. Read the game's `DESIGN.md` (*Art direction*: palette, font, hero object, cover and hero ideas). If the repo has `model-asset` or `canvas2d-assets` skills, use them to draw the hero object the same way as in game.

## 1. The rules (the check enforces some)
The build makes four shapes; [The art in the build guide](https://github.com/Visual-Zone-Development/pushplay-kit/blob/main/docs/pushplay-build.md#the-art) is the full contract. Each place in the launcher and the phone app shows the shape nearest its own: the cover on tiles, the landscape where a place is nearer 16:9 (under about 2.2:1), the hero up to 5:1 and the banner beyond.

| | Cover `art/cover.svg` | Hero `art/hero.svg` | Banner (optional) | Landscape (optional) |
|---|---|---|---|---|
| Size | exactly 720×500 (`width`, `height`, `viewBox`) | 3840×900 | 3840×640 (6:1) | 1920×1080 (16:9) |
| Made from | `art.cover`, else the screenshot + title | `art.hero`, else the screenshot | `art.banner`, else the hero's file at this size, else the screenshot | `art.landscape`, else the hero's file at this size, else the screenshot |
| Text | **the title, big and bold** | **no text at all** | none | none |
| Keep clear | nothing the title needs covered | the **lower left**: titles sit there, so keep it calm **and dark** | the same | the same |
| Focal point | the hero object, large, breaking out of the frame | the **middle 40% of the width and the top 55% of the height** | the same | the same |

**Usually make only the cover and the hero.** The build opens an SVG or HTML hero again at the banner's and the landscape's sizes, so one well-planned hero gives all three wide shapes:

- **SVG:** the build sizes the root to each shape and crops the drawing like a picture (scaled to cover, centred across, anchored 30% down). On a 3840×900 hero the 16:9 landscape keeps only about **x 1120–2720** (full height), and the 6:1 banner keeps about **y 80–720** (full width). So the key visual sits in **x 1152–2688, y 80–495**; scenery can run on to the sides. A `preserveAspectRatio` on the root replaces the build's crop with your own (`xMidYMid slice` centres it vertically, which trims about 130 px off the top of the banner).
- **HTML:** the page opens in a window of each shape's size. Lay it out from the window (`100vw` × `100vh`, or `innerWidth` / `innerHeight`), keep the subject in the middle and high, and it composes itself for each shape: wider strips can show more scenery, 16:9 can draw the subject bigger.
- **PNG, JPG, WebP:** cropped the same way as an SVG with no `preserveAspectRatio`.

Add `art.banner` or `art.landscape` (same file types) only when the hero can't crop well into them, for example a hero built around a long horizontal sweep that the 16:9 crop cuts in half.

**Size:** every shape ships as a PNG and phones skip art over 8 MB; the build warns about one over 6 MB. Noise, grain and fine dithering at 3840 px wide are what make big files: use flatter areas of colour and smooth gradients.

Also: a full background to the edges (no transparency), 2–4 main colours from the game's palette plus a text colour, fonts only from `Chakra Petch` (600, 700), `Rubik` (400, 700, 900), `Bungee`, `Lilita One`, `Press Start 2P`, no external images or links (`data:` images are fine). Pixel-art games can use `art/cover.html` drawing with the game's own sprite code (set `"cover": "art/cover.html"`). **Phone games use the same shapes**: the cover and the wide shapes are landscape even for a portrait game (tiles and banners don't turn); compose the portrait game's hero object large in the frame rather than shrinking a tall screenshot into it.

**Best: draw both with the game's own art code.** If the game's drawing lives in one module (`art.js`, or the 3D model code), make `art/cover.html` and `art/hero.html` import it and compose a scene at the window's size (so the hero lays itself out again as the banner and the landscape), with the cover title as an HTML `<h1>` in a bundled font over a thick `-webkit-text-stroke` copy for the outline. The library art then always matches the game. Worked examples: [Arcade Sampler's `art/`](https://github.com/Visual-Zone-Development/arcade-sampler/tree/main/art) (cabinets drawn by each game's own `icon()`) and [Motion Lab's `art/`](https://github.com/Visual-Zone-Development/motion-lab/tree/main/art). Set `"art": { "cover": "art/cover.html", "hero": "art/hero.html" }`.

## 2. Compose for a thumbnail
1. **Pick one idea:** the hero object doing the core verb (a ship mid-dodge, a frog mid-jump), plus one hint of the challenge (an asteroid, a boss shadow). Not a collage.
2. **Silhouette test:** the main shape must be recognisable as a flat single-colour shape.
3. **Value contrast:** light hero on a dark background or the reverse; the title the highest-contrast thing on the cover.
4. **Title:** 70–130 px tall, one or two lines, a thick outline or drop shadow (an offset copy, not a filter blur) so it reads on any background.
5. **Depth with few layers:** background gradient or shapes → mid-ground hint of the world → hero → title. Diagonals and a slight tilt give energy.
6. **Hero:** a wide version of the same scene, with no text; key visual in the middle 40% of the width and the top 55% of the height, a calm, darker area in the lower left for the title the launcher and the app write there.

## Optional: painted key art with the user's own key
With `OPENAI_API_KEY`, `GEMINI_API_KEY` or `REPLICATE_API_TOKEN` set, a painted backdrop or key-art scene can be generated (`pushplay art`, [generated-art.md](../pushplay-runtime/references/generated-art.md)) and embedded in `cover.html` / `hero.html` under the game-drawn hero and the title. Keep the title as real text, never generated. It costs the user money: run `--dry`, tell them the cost and only generate with `--approve <$>` once they've agreed to it.

## 3. Render, look, iterate
1. `pushplay art-shots` renders every shape as the build does (`cover.png`, `hero.png`, `banner.png`, `landscape.png`, plus `cover-thumb.png`) and prints their paths; `pushplay check` renders them too, in the build.
2. **Open all of them** and judge them:
   - Shrink test: does the cover still read at ~216×150 (`cover-thumb.png`)? Is the title legible?
   - Does it look like *this* game, in its palette, and not a generic placeholder?
   - Do the banner and the landscape still show the key visual whole, not cut off at a side or the top?
   - Is the lower left of the hero, banner and landscape dark and empty enough for a light title? No text in any of them?
   - Did the check warn that any of them is over 6 MB?
3. Fix and re-run until all of them look good: usually by enlarging the hero, simplifying the background and strengthening contrast.
4. Commit (`<Name>: cover and hero art`) and push. Bump `version` if the game was already released.

## 4. Screenshots and the clip
A game's page shows up to 8 screenshots and, before them, a short clip: what playing is like, where the cover and hero sell the idea. The rules are under [Screenshots and clip in the build guide](https://github.com/Visual-Zone-Development/pushplay-kit/blob/main/docs/pushplay-build.md#screenshots-and-clip): 1920×1200 pictures (the build fits any other size to that, and warns when it crops or scales one up), a `.webm` clip of up to 15 s and 8 MB, listed as `art.screenshots` and `art.clip`. For a web game, `pushplay screenshots` takes them by playing the game from a shot list.

1. **Pick the moments.** Read `DESIGN.md` and play the game (`pushplay dev`). Choose 4–6 that each show something different: the core verb in action, a later level or another place, a boss or a crowded moment, a big win, and at most one screen that isn't play (an upgrade or level select). Not the title (the cover does that), not a pause menu or a wall of tutorial text, not two of the same.
2. **Write `art/shots.json`** in the game's folder: each moment named, with the steps a player takes from the title to reach it. The last step, or a `snap`, is when the picture is taken:
   ```json
   [
     { "name": "first-wave", "steps": [{ "press": "a" }, { "wait": 5000 }] },
     { "name": "boss", "steps": [{ "press": "a" }, { "stick": "left", "x": 1, "y": 0, "ms": 4000 }, { "hold": "rt", "ms": 800 }, { "snap": true }] },
     { "name": "clip", "record": 12000, "steps": [{ "press": "a" }, { "wait": 1500 }, { "roll": true }, { "stick": "left", "x": 1, "y": 0, "ms": 3000 }, { "hold": "rt", "ms": 2000 }, { "stick": "left", "x": -1, "y": 0.5, "ms": 3000 }] }
   ]
   ```
   Steps: `press` a button (`a` `b` `x` `y` `lb` `rb` `lt` `rt` `select` `start` `ls` `rs` `up` `down` `left` `right`), `hold` one for `ms`, push a `stick` (`left` or `right`, `x` and `y` from -1 to 1) for `ms`, a keyboard `key` (`ms` to hold it), `wait` ms, `snap`, and `roll` to start the clip's recording. Each entry starts from a fresh copy of the game. The one entry with `record` (ms, up to 15000) is the clip: make it the core loop with input happening the whole time, so put `roll` after the steps that get into play. **Times are wall-clock**, and with no GPU the headless browser runs a heavy (3D) game slower than real time: give waits more than a player needs, then shorten them once the pictures are right. A game with a debug hook that jumps to a level or seeds a run can be reached with a `key` it reads, but never make the game behave differently because it is being screenshotted.
3. **Run `pushplay screenshots --yes`** (with the id in a workshop). It saves `art/screenshots/<name>.png` at exactly 1920×1200 and `art/clip.webm`, and with `--yes` lists them in `pushplay.json`'s `art` in the file's order (without it, it prints what to add). The clip needs the video encoder `pushplay setup` installs with the browser.
4. **Open every picture and judge it**: real play, the hero and the threat in view, a clean HUD, nothing half-loaded or mid-fade, and the set different from one another. A flat or wrong frame means the steps didn't get there: wait longer, or change the inputs, and run it again. Watch the clip if you can, or at least check its size: the check refuses one over 8 MB (shorter, or less moving at once).
5. **Write `howToPlay`** while you are at it: the page's How to play card, a line per action a new player needs (see `howToPlay` in [manifest.md](../pushplay-rules/references/manifest.md)).
6. Commit `art/shots.json`, `art/screenshots/`, `art/clip.webm` and `pushplay.json` (`<Name>: screenshots and clip`).

**When the command can't take them:** a game with no web build, or one played only by touch or mouse (the steps drive a controller and the keyboard), takes them in the game itself at 1920×1200 (1280×800 at 1.5×) and lists them in `art.screenshots`. A phone game laid out upright shows bars at the sides in these 16:10 pictures; that is expected.

### The check's own screenshot
The build also opens the game at 1280×800, presses confirm (A) on the title up to three times while `state.screen` is still `title`, waits until about 3 s have passed and saves that frame as `screenshot.png`. The cover and the wide shapes are made from it when the game has no art of its own, and a game without screenshots of its own shows it as its only one. A phone game is captured by the phone pass instead, touch only at phone size in its own orientation, on-screen controls included (a landscape phone game's 1280×720 frame gets bars in the 1280×800 shot); its title's first tap must start play.

Run `pushplay check` and open the `screenshot.png` it prints. It should show **real gameplay**: the hero, the world, a threat or goal, and a clean, readable HUD.

| Shows | Fix |
|---|---|
| The title screen | A on the title must start play (or open a menu whose first item, chosen by A, starts it) |
| An empty field, a black or loading screen | spawn the opening scene immediately; draw before assets finish loading |
| A wall of tutorial text | teach by doing (the `game-ui` skill): one short in-world prompt instead |
| A countdown "3, 2, 1" over a blank arena | show the arena and players behind the countdown, or shorten it |
| A character select screen | default to the last pick and start; put selection in a menu item |

Start with something happening: the first enemies or obstacles already on screen, the hero mid-motion, a pickup in view. That makes the first seconds better for players too, and the shot list's steps shorter. **Never detect the check** (no special case for headless browsers or `__kitCheck`): the screenshot must be what a player really sees.

**Shots to share elsewhere** (a store page, a post): the pictures `pushplay screenshots` takes are a good start. For more (a phone game at phone size, a GIF), write a scratch capture script (never in the game folder) from the repro script in [debugging.md](../pushplay-runtime/references/debugging.md) and save the results where the user can open them (the session's scratch directory, or a `media/` folder listed in the game's `.pushplayignore` so it isn't shipped).
