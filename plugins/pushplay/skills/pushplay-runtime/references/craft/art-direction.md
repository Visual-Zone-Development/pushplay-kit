# art-direction in a PushPlay game

The general `art-direction` skill covers the look of the whole screen: materials, palette, textured backgrounds, UI that looks like part of the world, typography and a finishing pass. This page gives the PushPlay side: which kit calls the restyled UI keeps, the sizes to render at, fonts, and the library art. The rules are in the `pushplay-rules` skill: [menus-and-exit.md](../../../pushplay-rules/references/menus-and-exit.md) (*Menus*), [controls.md](../../../pushplay-rules/references/controls.md) (*Input hints*), [screens.md](../../../pushplay-rules/references/screens.md) (*Settings*, *Screens and scaling*) and the skill itself for *Art*.

## Input

- Prompts still come from `input.label()` / `drawPrompts`, never literal key names. Draw them on the game's material (an `inkBlot()` behind a button prompt, say).

## Menus

- **The look of the menus, in this order** (stop at the first that gives the game its look):
  1. **A template that fits** the game: `createUI({ template })`, one of `console`, `marquee`, `storybook`, `party`, `cinematic`, `zen` (*Menu templates* in the `pushplay-rules` skill's [menus-and-exit.md](../../../pushplay-rules/references/menus-and-exit.md); `pushplay menus` suggests one from `pushplay.json`).
  2. **The theme**: its colours and fonts, and the look tokens `logo`, `radius`, `panel` (`flat` | `paper` | `glass`), `texture` (`grain` | `paper` | `scanline` | `none`) and `focus` (`bar` | `soft` | `ring` | `line`); then the game's own art through the screens' callbacks: the title's `art`, the pause `stats`, the results `stats`, `line` and `aside`. The settings screen and the lobbies follow the same template and theme (pass them `ui`).
  3. **The template made the game's own**: `pushplay eject-menus <template>` writes its drawing code into the game's `menus.js`, to restyle freely (panels on the game's material, headers on a brush stroke, the selection in the hero colour). `update-runtime` leaves that file alone.
  4. **Menus of the game's own from scratch**, drawn from `menu.items`, `menu.selected`, `menu.hovered` and `menu.rect(i)`, keeping everything in *Menus of your own* in [menus-and-exit.md](../../../pushplay-rules/references/menus-and-exit.md).
- Restyling (step 3 or 4): `menu.js` keeps all the behaviour; draw the items with the selection in the hero colour, panels become `paperCard()` (or the game's equivalent material) and headers sit on a `brush()` stroke. Focus never moves or resizes an item, and an accent edge is straight and only on a square shape.

## Settings

- Every text size stays ≥ 24 px × `settings.data.textScale`. Use small caps with letter spacing (`ctx.letterSpacing`) for labels and italics for flavour lines.

## Screen and scaling

- Render the same screens as the reference and as your *before* shots, at 1280×800 and at DPR 2.
- **Pixel art look:** draw at a low internal resolution (e.g. 320×200 or 427×267) on an offscreen canvas, then scale up by an integer to 1280×800 with `ctx.imageSmoothingEnabled = false`. Snap positions to whole pixels. Sprites can be defined as string arrays in code (`'..XX..'`) and baked into canvases once at startup.
- **Low-poly 3D look** (faceted, flat-shaded, colourful): needs a `--vite` game and three.js; see [3d.md](../3d.md).

## Debug hooks and the check

- Capture the *before* shots at play size: title, gameplay after ~20 s, pause, game over and any custom screen. Use the `model-asset` skill's `scripts/shot.mjs`, or the `pushplay check` screenshot:

  ```sh
  PW_MODULE="$(pushplay where)/node_modules/playwright" node <model-asset skill folder>/scripts/shot.mjs <game folder> <scratch>/before \
    "index.html|title.png" "index.html|play.png|keys=Enter|wait=20000"
  ```

  In a PushPlay repo the game folder is `.` (one game at the root) or `games/<id>` (a workshop); `PW_MODULE` gives the script the kit's Playwright. Renders go to a scratch folder, never the repo.
- After the pass, measure frame time on gameplay with the overlay on. If it drops below 60 fps at DPR 2, use the `performance-pass` skill.
- Look at the check's screenshot before finishing, and update STYLE.md's Scene look.

## Art and tools

- **Fonts in art.** The cover and the other library art can use the bundled art fonts by name, or a font file from the game's own folder declared with `@font-face` in the art file. Any other font fails the check. Pick the title font for the game's genre (the `cover-art` skill has the guide), not the one the maker's other games use. The bundled fonts:
  - plain and friendly: `Rubik` (400, 700, 900), `Fredoka` (500, 700)
  - sporty and cartoon: `Bungee`, `Lilita One`, `Bangers`, `Russo One`
  - sci-fi and tech: `Chakra Petch` (600, 700), `Orbitron` (700, 900), `Audiowide`
  - military and gritty: `Black Ops One`
  - horror: `Creepster`, `Metal Mania`
  - fantasy and storybook: `Cinzel` (700, 900), `Pirata One`
  - retro arcade: `Press Start 2P`, `Silkscreen` (400, 700), `VT323`
  - elegant serif: `Playfair Display` (700, 900)
  - handwritten and brush: `Kaushan Script`, `Caveat Brush`
  - condensed: `Bebas Neue`, `Anton`, `Oswald` (500, 700)
- **The same fonts in the game.** The bundled fonts are available when the art is rendered, but not automatically in the game. Copy the font's `.woff2` from `$(pushplay where)/node_modules/@fontsource/<font>/files/` (e.g. `bungee-latin-400-normal.woff2`) into `assets/fonts/` and load it with `@font-face` or `new FontFace()`. They are OFL licensed, so note it in `assets/CREDITS.md`. Wait for `document.fonts.ready` before the first text draw, or text flashes in a fallback font.
- **Library art.** Match the cover and hero to the new look with the `cover-art` skill; an `art/cover.html` can reuse `texture.js`.
- **One art module.** Keep one art module that the game, `art/cover.html`, `art/hero.html` and an `art/gallery.html` contact sheet all import, so the library art can't drift from the game. (Battle Drones' HUD icons are renders of its models for the same reason.) `pushplay art-shots` renders them all, plus the cover at tile size.
- **Pixel art cover:** an `art/cover.html` that draws with the game's own sprite code keeps it pixel-perfect. Otherwise use SVG `<rect>` grids with `shape-rendering="crispEdges"`.
- **Low-poly 3D cover:** `art/cover.html` can render the actual scene with three.js, or draw the key model as flat SVG polygons in the same colours.
- **Worked examples.** A preset sets the palette; what makes it look finished is the light and depth treatment. [Star Courier's `art.js`](https://github.com/Visual-Zone-Development/arcade-sampler/tree/main/games/star-courier/art.js) in Arcade Sampler is a worked example of a lit vector look, and Arcade Sampler's other games show flat bold, paper and pastel, parchment, pixel art and neon side by side.
- **Painted surfaces with the user's own image key (optional).** If `OPENAI_API_KEY`, `GEMINI_API_KEY` or `REPLICATE_API_TOKEN` is set (environment or `.env`), painted backgrounds, terrain textures, key art and detailed props can also be generated:
  1. Write `art/prompts.json` with the Scene look as its `style`.
  2. Run `pushplay art --dry` and tell the user the cost. Wait for them to agree.
  3. Generate 2–3 with `--approve <$>` and look at the contact sheet.
  4. Tell them the cost of the rest and ask again before generating it (see [generated-art.md](../generated-art.md)).

  Bake them like any surface and keep the toolkit versions as fallbacks. With no key, skip this: the toolkit alone reaches the target quality.
