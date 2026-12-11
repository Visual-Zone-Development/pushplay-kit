# game-ui in a PushPlay game

The general `game-ui` skill covers the audit questions, HUD rules, onboarding by doing, and menu and results-screen design. This page gives the PushPlay side: how to do it with the runtime files. The rules are in the `pushplay-rules` skill: [menus-and-exit.md](../../../pushplay-rules/references/menus-and-exit.md) (*Menus*), [screens.md](../../../pushplay-rules/references/screens.md) (*Screens and scaling*, *Settings*) and [controls.md](../../../pushplay-rules/references/controls.md) (*Input hints*).

## Input

- Every prompt comes from `input.label()` / `drawPrompts`, never a literal "A" or "Space".
- Teach each action the first time it's needed, with an in-world prompt (`` `${input.label('a')} to jump` ``) that disappears once the player has done it. Build prompt strings every frame, so they switch when the player changes device.
- No prompt row along the bottom (*Input hints* in the `pushplay-rules` skill's [controls.md](../../../pushplay-rules/references/controls.md)): a control is taught once, next to the thing it acts on, and never on touch or mouse.
- Everything that isn't one of the resources the player acts on goes on the pause screen or the `select` (Tab) overlay.
- Keep the top-right or top-left corner clear for the ≥ 56×56 on-screen pause button the starter draws.
- A custom grid (level select, upgrade tree) uses `input.navX` / `input.navY`, A to choose, B to go back, and `input.pointer` taps on each cell, with a visible highlight. `menu.rect(i)` only knows its column or row, so for items the game lays out itself (a grid, a row of faces, a side rail beside cards) keep a `createMenu` for the items and update it with an input whose arrows and pointer are taken out (a `Proxy` over `input`): it still does A, B, the phones' taps and Quit to library. The game keeps a rect per item, moves the focus with `menu.select(id)` to the nearest item whose centre lies in the arrow's direction (counting a step across that direction about twice a step along it; up and down stay among items of the same column, such as a side rail or the page beside it), takes clicks and taps on its rects when `input.pointer.released` (the same moment `createMenu` chooses; a press would change the screen and let the release choose on the next one), and only inside the visible area for items that scroll, and hands the check an object whose `rect(i)` returns them (as `window.__game.titleMenu` for the title).

## Menus

- Every menu is `createMenu()` from `menu.js`: title, pause, settings, game over, level select, shop. That gives controller, keyboard, mouse and touch for free.
- The screens are `ui.js` with `createMenu(items, { style: 'console' })` (*The standard screens* in the `pushplay-rules` skill's [menus-and-exit.md](../../../pushplay-rules/references/menus-and-exit.md)), in whichever template the game uses.
- **The look of the menus, in this order** (stop at the first that gives the game its look):
  1. **A template that fits** the game: `createUI({ template })`, one of `console`, `marquee`, `storybook`, `party`, `cinematic`, `zen` (*Menu templates* in the `pushplay-rules` skill's [menus-and-exit.md](../../../pushplay-rules/references/menus-and-exit.md); `pushplay menus` suggests one from `pushplay.json`).
  2. **The theme**: its colours and fonts, and the look tokens `logo`, `radius`, `panel` (`flat` | `paper` | `glass`), `texture` (`grain` | `paper` | `scanline` | `none`) and `focus` (`bar` | `soft` | `ring` | `line`); then the game's own art through the screens' callbacks: the title's `art`, the pause `stats`, the results `stats`, `line` and `aside`. The settings screen and the lobbies follow the same template and theme (pass them `ui`).
  3. **The template made the game's own**: `pushplay eject-menus <template>` writes its drawing code into the game's `menus.js`, to restyle freely (panels on the game's material, headers on a brush stroke, the selection in the hero colour). `update-runtime` leaves that file alone.
  4. **Menus of the game's own from scratch**, drawn from `menu.items`, `menu.selected`, `menu.hovered` and `menu.rect(i)`, keeping everything in *Menus of your own* in [menus-and-exit.md](../../../pushplay-rules/references/menus-and-exit.md).
- The pause menu stays exactly **Resume, Restart, Settings, Quit to title**.
- Menus that end at the bottom leave room for the launcher's extra "Quit to library" row.
- Focus never moves or resizes an item, and an accent bar marking it is straight and only on a square shape: a rounded item shows focus with a ring or a fill (`ui.focusMark()` draws the theme's).

## Settings

- Every piece of text is ≥ 24 px × `settings.data.textScale`, and all sizes scale with `textScale`. Test at the largest setting: nothing clipped, nothing overlapping.

## Saves

- Track in `save.data` which first-time tutorial prompts the player has completed, so returning players don't see them.

## Touch

- In a phone layout the bottom third (portrait) or the lower two-thirds of each side (landscape) belong to the thumbs and the `touch.js` controls: no HUD there.

## Screen and scaling

- Design screens to read on a 7–8" handheld (the Deck, the Legion Go) at 1280×800.
- In a phone game (manifest `phone`): text ≥ 32 px, and margins measured from `fit.safe`, not the canvas edge.
- Phone layouts ([phone.md](../phone.md)): the HUD is a read-only band at the top, inside `fit.safe`. Portrait menus start at about y = 560 so the items sit in reach; items are ≥ 56 px tall and 12 px apart.

## Debug hooks and the check

- For the audit, run `pushplay check` and view the screenshot; capture more states (title, gameplay at 60 s, pause, game over) with a repro script (see [debugging.md](../debugging.md)).
- Run the verification matrix from the `pushplay-rules` skill ([verification.md](../../../pushplay-rules/references/verification.md)) for every screen you touched: controller, keyboard only, mouse only, touch (DevTools device mode), 1920×1080 and DPR 2. For a phone game add 390×844 / 844×390 at DPR 3 with touch only; the check's phone pass measures text under 32 px.
- Tick the *Screens and flow* items in DESIGN.md.
