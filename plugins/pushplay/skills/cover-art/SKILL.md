---
name: cover-art
description: Make or improve how the game in this repo looks in the PushPlay library — the 720×500 cover with the title (art/cover.svg or cover.html), the 3840×900 hero (art/hero.svg), the 3840×640 banner and 1920×1080 landscape the build draws from it (or from art of their own), and the library screenshot the build captures about 3 seconds into play — plus extra screenshots and short clips to share. Use for "make the cover", "the cover looks bad / generic", "new banner / hero", "the art looks cropped on a TV / ultrawide", the check's note about placeholder art or art over 6 MB, the art step of new-game, "the library screenshot is boring / shows nothing / is just the title", "make screenshots", "record a GIF / clip", or before announcing a game.
---

# Cover art and the library screenshot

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

Also: a full background to the edges (no transparency), 2–4 main colours from the game's palette plus a text colour, fonts only from the bundled ones or a font file in the game's repo (see *The title font* below; any other font fails the check), no external images or links (`data:` images are fine). Pixel-art games can use `art/cover.html` drawing with the game's own sprite code (set `"cover": "art/cover.html"`). **Phone games use the same shapes**: the cover and the wide shapes are landscape even for a portrait game (tiles and banners don't turn); compose the portrait game's hero object large in the frame rather than shrinking a tall screenshot into it.

**Best: draw both with the game's own art code.** If the game's drawing lives in one module (`art.js`, or the 3D model code), make `art/cover.html` and `art/hero.html` import it and compose a scene at the window's size (so the hero lays itself out again as the banner and the landscape), with the cover title as an HTML `<h1>` in a bundled font over a thick `-webkit-text-stroke` copy for the outline. The library art then always matches the game. Worked examples: [Arcade Sampler's `art/`](https://github.com/Visual-Zone-Development/arcade-sampler/tree/main/art) (cabinets drawn by each game's own `icon()`) and [Motion Lab's `art/`](https://github.com/Visual-Zone-Development/motion-lab/tree/main/art). Set `"art": { "cover": "art/cover.html", "hero": "art/hero.html" }`.

### The title font
Pick the title font **from the game's genre and look**, and write the choice in `DESIGN.md` (*Art direction*). Don't reach for the font the maker's other games use: look at their covers first (the library, or the other repos' `art/`), and reuse a font only when the games are a series. A library where every tile is the same face in a thick outline looks like one game repeated.

The bundled fonts need nothing in the repo: name one in `font-family`. One weight (400) unless weights are listed.

| The game is | Fonts (weights) |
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

- **Match the treatment to the face.** A thick outline suits the chunky cartoon faces; a serif, a script or a thin sci-fi face reads better with a drop shadow, a glow or a solid plate behind it. Condensed faces let a long title stay tall.
- **None fits?** Use the game's own font. If the game already ships one (in `fonts/` or `assets/fonts/`), or you add one whose licence allows it, declare it in the art file with `@font-face { font-family: '…'; src: url(../fonts/<file>.woff2) }` (a path relative to the art file, never a link to another site) and credit it in `assets/CREDITS.md`.
- **The check fails** (✗) on text whose first-named font is neither bundled nor loaded from the file's own `@font-face`. It names the file and the font; fix the name, or add the font file.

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

## 4. The library screenshot
The build opens the game at 1280×800, presses confirm (A) on the title up to three times while `state.screen` is still `title`, waits until about 3 s have passed and saves that frame as `screenshot.png`. It **replaces** `art.screenshots` in the shipped manifest with that one image, so listing your own files there has no effect: the way to a good library screenshot is a good first 3 seconds of play. A phone game is captured by the phone pass instead, touch only at phone size in its own orientation, on-screen controls included (a landscape phone game's 1280×720 frame gets bars in the 1280×800 shot); its title's first tap must start play.

Run `pushplay check` and open the `screenshot.png` it prints. It should show **real gameplay**: the hero, the world, a threat or goal, and a clean, readable HUD.

| Shows | Fix |
|---|---|
| The title screen | A on the title must start play (or open a menu whose first item, chosen by A, starts it) |
| An empty field, a black or loading screen | spawn the opening scene immediately; draw before assets finish loading |
| A wall of tutorial text | teach by doing (the `game-ui` skill): one short in-world prompt instead |
| A countdown "3, 2, 1" over a blank arena | show the arena and players behind the countdown, or shorten it |
| A character select screen | default to the last pick and start; put selection in a menu item |

Start with something happening: the first enemies or obstacles already on screen, the hero mid-motion, a pickup in view. That makes the first seconds better for players too. **Never detect the check** (no special case for headless browsers or `__kitCheck`): the screenshot must be what a player really sees.

**Extra shots and clips to share.** Write a scratch capture script (never in the game folder) from the repro script in [debugging.md](../pushplay-runtime/references/debugging.md): `?seed=` for a good run, `window.__game.jumpTo(...)` to reach the best moments (a boss, a big combo, a full level), `page.screenshot()` at 1280×800 and at DPR 2 for crisp images. For a phone game add a phone set (`viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, hasTouch: true`) with the `touch.js` controls visible; store-style shots of phone games are usually portrait. For a clip, Playwright's `recordVideo` option on the browser context records a `.webm`; trim it with `ffmpeg` if available (`ffmpeg -ss 2 -t 6 -i in.webm -vf "fps=30,scale=640:-1" out.gif`). Save the results where the user can open them (the session's scratch directory, or a `media/` folder listed in the game's `.pushplayignore` so it isn't shipped), keep files small, and show the user the best 3–5 with the moment each shows.
