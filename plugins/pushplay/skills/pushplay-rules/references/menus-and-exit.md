# Menus, leaving the game, pause and flow

For a JavaScript game built on the runtime files.

## Menus (`menu.js`)

- `createMenu(items, opts)`; items are `{ id, label, disabled? }` or value items `{ id, label, type: 'toggle' | 'range' | 'choice', value, min, max, step, options, onChange }`.
- Each frame: `const action = menu.update(input, dt)` returns the chosen item id, `'back'` (B or `menu`) or `null`; then `menu.draw(ctx)`. Read values with `menu.value(id)`; `menu.select(id)`, `menu.selected`, `menu.items` for custom drawing.
- It moves with d-pad, stick, arrows and WASD; chooses with A, Space, Enter, click or tap; goes back with B, Backspace, Esc/Start or right-click; highlights on hover; left/right, LB/RB, the arrow buttons and taps change values.
- Use it for **every** menu: title, pause, settings, game over, level select. A custom menu must do all of the above, including touch.
- Inside the launcher, a menu with a `resume` item (the pause menu) gets **Quit to library** added at the end by itself (see below). Don't add your own.

## The standard screens (`ui.js`)

A template lays out the title, pause and results screens; the game's theme dresses them. Every game uses one of the kit's templates (*Menu templates* below), one made its own, or menus of its own.

- `const theme = createTheme({ accent, info, … })` (colours over PushPlay's; `display`, `body`, `mono` name other fonts if the game bundles its own; `logo`, `radius`, `panel`, `texture`, `focus` if the template's own don't suit) and `const ui = createUI({ fit, input, settings, theme, template, name, tagline, minText: PHONE ? 32 : 0 })`.
- `template` is the layout: `'console'` (the default, described below), `'marquee'` (arcade: a big centred name, chunky buttons), `'storybook'` (the key art full screen, the menu on a paper card), `'party'` (big tiles in a grid, the players along the bottom: pass `players`, `slots`, `join` to `ui.title`), `'cinematic'` (the scene full screen, a text-only menu low on the left) or `'zen'` (centred, quiet). The calls below are the same in every template; only the console draws the button beside the focused item, the others show the buttons along the bottom.
- Menus are `createMenu(items, { style: 'console' })`. Items can carry `description` (up to two lines, shown under the rows while the item is focused; the rows themselves never move), `chips` (`['60 sec', { text: 'Best 340', accent: true }]`), `verb` (the word beside the button, default Select) and `secondary: true` (Settings and the like, smaller, under a rule). Use getters for text that changes (a best score, `input.label('a')`).
- Each frame, by screen: `ui.title(ctx, { menu, art: drawKeyArt, status })`, where `drawKeyArt(ctx, rect)` draws the game's key art (what the game is about, large, in its colours) into the right side, or the top on a tall screen; `ui.pause(ctx, { menu, title, stats: [{ label, value, accent }], status })` after drawing the game; `ui.results(ctx, { menu, score, badge: 'New best', line, stats, aside })`, with the results menu `createMenu(items, { style: 'console', direction: 'row' })` and an item `{ button: 'b' }` for the one B does. `aside(ctx, rect)` draws something of the game's on the right (a chart, the map).
- Settings: `createSettingsScreen({ settings, audio, style: 'console', name, extra })`; give each extra item a `section` (default 'Game') and a `description`, and draw it with `settingsScreen.draw(ctx, { ui })`: it follows the template and theme.
- Lobbies: `createLobby(net, input, { title, ui })`, `createPartyLobby(party, input, { title, ui })` and `drawJoinBadge(ctx, party, x, y, { ui })` wear the same look. Their own options (`accent`, `ink`, `quiet`, `panel`, `font`) still win over the theme.
- The screens place their menus and follow the screen's shape (side by side on a wide screen, stacked on a tall one), so the game needs no menu layout code. The on-screen pause button: `ui.pauseButton(ctx, rect)`.
- No prompt row along the bottom: the button that does the focused thing is drawn beside it, for a controller or a keyboard only.

## Menu templates

| Template | Looks like | Suggested for |
|---|---|---|
| `console` | PushPlay's own look: a list down the left, the key art on the right | Anything; the default |
| `marquee` | Arcade: a big centred name, chunky buttons, scanlines | `pixel-art`, `retro`, `neon`; arcade, platformer, racing, rhythm |
| `storybook` | The key art full screen, the menu on a framed paper card, a serif title | `cozy`, `wholesome`, `hand-drawn`, `story-rich`; adventure, RPG |
| `party` | Big coloured tiles in a grid, the players along the bottom | Everyone on one screen: a party game, `phones`, `local-versus` or `local-coop`, 3+ local players; party, sports |
| `cinematic` | The scene full screen, a text-only menu low on the left | `spooky`; horror, survival |
| `zen` | A centred title, a small centred menu, a lot of space | `minimalist`, `relaxing`; puzzle, card & board, educational, trivia & word |

- **Which one to suggest**, first match wins: everyone plays on one screen (`party: true`, a `phones`, `local-versus` or `local-coop` mode, or 3+ players in a game that isn't online) → `party`; then the first of the game's tags with a template (in the manifest's order); then its first genre with one; otherwise `console`. `pushplay menus` applies this to `pushplay.json` and says which field chose; `pushplay new-game --menus <template>` starts a game on one. It is only a suggestion: any template suits any game, and nothing checks it.
- **Three ways in.** Use a template as it is (one word in `createUI`; the runtime keeps it up to date). Make one the game's own: `pushplay eject-menus <template> [id]` writes its drawing code into the game's `menus.js` and points `createUI` at it (`template: menus`); change anything there, and `update-runtime` never touches it. Or draw the menus from scratch.
- **The theme's look tokens** (each the template's own when left out): `logo` (an image or a function `(ctx, rect)`, drawn in place of the game's name), `radius` (corners), `panel` (`flat` | `paper` | `glass`), `texture` (`grain` | `paper` | `scanline` | `none`), `focus` (`bar` | `soft` | `ring` | `line`: how a list marks its focused entry; with a `radius` above 0, `bar` is drawn as `soft`).

## Menus of your own

An ejected template, or menus drawn from scratch, keep these whatever they look like:

- Every menu is a `menu.js` menu, placed with `menu.place({ x, y, width, look })` or drawn where `menu.rect(i)` says, so every input works and the check finds the items. Items laid out freely (a row of faces, a side rail and cards) are still one, with the game placing them: see the custom grid in the `pushplay-runtime` skill's [game-ui.md](../../pushplay-runtime/references/craft/game-ui.md). Draw from `menu.items`, `menu.selected` and `menu.hovered`.
- `window.__game` keeps `state`, `titleMenu`, `pauseMenu` and `pauseButton` (see *Flow*).
- The pause menu keeps Resume (id `resume`), Restart (if the game has one), Settings and Quit to title, in that order.
- Text at least 15 px (32 in a phone game; menus read best from 24 px up) through `ui.px()` / `ui.font()`, so the Text size setting applies; everything inside `fit.safe`.
- Focus never moves or resizes an item, and an accent edge is a straight line on a square shape: a rounded item shows focus with a ring or a fill.
- **Settings too.** Ejecting a template or drawing menus from scratch doesn't change the settings screen: `createSettingsScreen` draws its own look and the theme only recolours it, so beside pages of the game's own it is the one screen that looks like another game. Draw it as one of the game's pages: the same values in `settings.data` (`master`, `music`, `sfx`, `textScale`, `quality`, `reducedShake`, and the game's own) with the same steps and words, `audio.setVolume` and `settings.save()` on each change, reachable from the title and the pause menu, and its rows a `menu.js` menu (placed where they are drawn), so every input, the arms or hand gestures and the phones' pause menu still reach them.

## Leaving your game

Players must always be able to get back to their library, including people who never read a hint. There are two ways out, and a game on the runtime files has both without writing any code:

- **The game's own pause menu.** Inside the launcher, `menu.js` ends the pause menu (any menu with a `resume` item) with **Quit to library**. Choosing it asks the launcher to close the game, so `game.js` never sees it, and it isn't there outside the launcher (in a browser, `pushplay dev`, the game's normal release). Keep the item id `resume` for the pause menu and you get it. A pause menu without `resume` can ask for it with `createMenu(items, { quitToLibrary: true })`; a game that really can't be left mid-way (rare) can opt out with `{ quitToLibrary: false }`.
- **The launcher's menu.** Holding Start+Select, F10, holding Esc for 1 s, or the ≡ button the launcher draws for mouse and touch open the launcher's own menu (Resume, Restart game, Quit game) over any game. It pauses the game first (`input.onPause`). The launcher shows how at launch and again whenever the player presses the game's pause.

So:
- **Don't build an "exit to launcher" of your own** and never bind F10, Start+Select or a held Esc.
- **"Quit to title" stays inside the game** (to the title screen). Name in-game exits by where they lead ("Back to the arcade", "Quit to title"); the library exit is the runtime's.
- **A pause menu not built with `menu.js`** (a custom menu, a game ported from another engine) adds the same item itself, shown only inside the launcher: `if (window.pushplay?.quit) items.push({ id: 'library', label: 'Quit to library' })`, and on choosing it calls `window.pushplay.quit()`. Always use `?.`: outside the launcher `window.pushplay` is undefined.

## Exit and pause

- **The launcher owns quitting.** The game's own Quit to library and the launcher's menu are the only ways out.
- **Launcher contract:** `window.pushplay?.{ version, gamingMode, inputMode, quit(), restart(), onPause(cb), onResume(cb) }` plus window events `pushplay:pause` / `pushplay:resume`. `input.js` already wires these: use `input.onPause(cb)` and `input.paused`.
- **Auto-pause:** `input.onPause(cb)` fires when the launcher overlay opens, the window loses focus or is hidden (`visibilitychange`: a phone's screen lock, a call, switching apps), or all controllers disconnect. The callback must switch to the pause screen and save (see [saves-and-audio.md](saves-and-audio.md)); `audio.js` mutes on its own. Never auto-resume: the player presses Resume.
- **Pause menu = Resume, Restart, Settings, Quit to title**, in that order, built with `menu.js` (inside the launcher it then shows Quit to library last, on its own). `menu` (Start / Esc / P / on-screen button) opens it from gameplay and `'back'` resumes. Quit to title goes to the title screen, not out of the game. The game is fully frozen while paused (no timers, physics or spawns advance).
- **On-screen pause button:** a ≥ 56×56 px button in a corner during gameplay that calls `input.requestMenu()`; it's how mouse and touch players pause. The starter has one; keep it.
- Never use `alert()`, `confirm()`, `prompt()`, `window.open()` or new tabs; they block every input. Draw confirmations in-game.

## Flow

- Screens: `title` → `playing` ↔ `paused` → `gameover`, plus `settings` (and `lobby` between `title` and `playing` in an online or party game). Keep the current one in `state.screen` with exactly those names, and expose `window.__game = { state, TUNING }` (the check presses Start and expects `'paused'`).
- The check's touch pass taps the title menu through `window.__game.titleMenu` (the starter exposes it), so keep that getter if you move the title menu.
- The title screen is the first thing drawn, and its menu is how the game starts. Game over shows score, best and retries in one press.
- A game that opens on a profile picker ("who's playing?") makes the picker the title (its menu is `titleMenu`) and the screen a profile opens the one the check waits for (`lobby` in an online or party game, else `playing`). On a save with no profiles yet, its first item must still start the game with one OK: put a guest profile first, made when it is picked, ahead of New profile, which needs a name typed.
- Restart (from pause or game over) resets everything the run touched: timers, particles, audio loops, RNG seed if seeded.
