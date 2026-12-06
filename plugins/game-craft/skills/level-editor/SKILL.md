---
name: level-editor
description: Build a visual editor for the levels or maps of the game in this repo, so its owner can drag, paint and add pieces to show what they want instead of describing it, then read their changes back and apply them to the game's own level source. Reads the game first (genre, camera, how levels are stored, units, rules such as jump reach or symmetry, what can be placed) and gives the tools that fit it, such as tile painting with jump-reach checks for a platformer or grid game, boxes with heights, ramps, mirroring or half-turn symmetry, spawn views and a first-person walkthrough page for a 3D arena, free placement for props and waves, and editable paths for tracks and routes. Use for "let me edit the map myself", "make a level editor", "I want to drag things around to show you", "mark up the layout", "the level should look like this", "let me walk around it first", or any layout change that is easier to show than to describe. Not for designing levels or their pacing; use level-design.
---

# Level editor

A one-page editor, built for this game, that shows a level as the owner thinks of it and lets them change it with the mouse: drag and resize pieces, paint tiles, add things from a palette, leave notes. Every change comes back as data with a plain-words list, so nothing is lost in description. An owner who would rather talk can describe changes instead and watch the same page change ([section 9](#9-the-proposal-loop-changes-described-in-words)), and a level made of boxes also gets a page to walk through in first person. `<skill-dir>` is the folder this file is in.

Follow the project's own rules first (its `AGENTS.md` or platform guide): they decide where tools live, the checks and how to finish a change. The editor is a markup tool. The game's own level source stays the only source of the level; the editor is rebuilt from it each round.

## 1. Read the game
Find these before writing anything. Most live in the design doc (`DESIGN.md` or similar), the tuning or constants file, and the code that loads levels.

| Find | Why | Usually in |
|---|---|---|
| Genre and camera (side view, top-down, isometric, 3D seen from above) | picks the shape and which way is "up" on the page | the design doc |
| How a level is stored (rows of characters, an object list, boxes in a build script, a spline, a board) | the editor's level data is converted from it, and its changes go back into it | the level files and their loader |
| Units and grid (tiles, metres, pixels) and the level's size | snap steps, bounds, labels | the loader, the tuning file |
| The rules a level must keep: jump height and gap reach, mirror symmetry, one start and one exit, team spawns, a minimum track width, keys before doors | the checks that run while the owner edits | the tuning file, the design doc, existing level tests |
| What can be placed: tile types, enemies, pickups, spawns, checkpoints, moving platforms, triggers, props | the palette | the level legend, entity lists |
| What the owner can't move (outer walls, the frame of the board) | locked kinds | the design doc, or ask |
| The game's look: team colours, tile colours or sprites | swatches the owner recognises | the art or theme files |

When something on the list is unclear, ask the owner with a recommended answer rather than guess. A wrong rule in the editor (a jump that is too short) makes every check lie.

## 2. Pick the shape
| Shape | For | The owner gets |
|---|---|---|
| `tiles` | 2D platformers, top-down RPG and dungeon maps, roguelikes, puzzle grids, anything stored as rows of characters | paint and erase cells with the game's own tiles (its sprites as swatches when there are images), markers and pieces on top, and a jump-reach overlay when the game has jumping |
| `blocks` | 3D arenas and levels made of boxes or brushes, seen from above | move and resize boxes, bottom and top heights, ramps with the way they rise, height levels that grey out what's above or below, spawn views, mirroring or a half turn, and a first-person walkthrough of the same level |
| `objects` | free placement on a plane: props, physics puzzles, shoot-'em-up waves, spawn points | rectangles and markers placed anywhere, turned in quarter turns |
| `paths` | racing tracks, tower-defence routes, patrol routes, rails | drag the points of a path, insert points, set its width, open or loop |

A grid game that writes levels as text (the format the `environments` skill describes, rows such as `#..^..G` with a legend) maps straight onto `tiles`: each legend character is a tile kind.

Every shape shares the same core: select, drag and resize; a palette from the game's kinds; notes the owner can type on the level; undo and redo; copying each edit to the other side when the game is symmetric (mirrored, or turned half way round); the original outline of anything moved; a changes list in plain words; checks; Save and Copy JSON.

## 3. Write the editor input
The editor is built from one JSON file, `{ "config": …, "level": … }`. [references/config.md](references/config.md) has every field and a filled-in example for a platformer, a top-down dungeon, a 3D arena and a racing track; [examples/](examples/) has all four, built and tested.

- **Convert, don't copy by hand.** Write a small script in the game's repo (next to its other tools) that reads the game's level source and writes the editor input, so the editor always opens on the current level. Converting axes is normal: a 3D game's ground plane (x, z) becomes the editor's (x, y), and height becomes `h0`/`h1`.
- **Kinds use the game's names and colours.** A kind's `id` is the name the game uses, so the changes read back in its terms. Team pieces get team colours; a mirrored twin of a team piece is listed under `mirrorKinds` so Red's wall mirrors to Blue's.
- **Say which symmetry the level has.** Two are common in a competitive map, and they are not the same level. Mirrored (`"mirror": "x"` or `"y"`): one side is the other's reflection, so what is on Red's left is on Blue's right. Turned (`"mirror": "turn"`): one side is the other turned half way round the centre, so each team sees the same map from its own end and what is on Red's left is on Blue's left too. Check which one the level source keeps (its symmetry test, or two matching pieces) before choosing: with the wrong one every edit is copied to the wrong place.
- **Numbers come from the game.** Jump reach is worked out from the game's tuning, not guessed: a full jump rises `h = v² / 2g` and spends `t = 2v / g` in the air, covering `d = runSpeed × t`. In cells, `up = floor(h / cell)` and `across = floor(d / cell) − 1` (the gap of open cells it clears, with a cell of margin for the player's width). Try one such jump in the game to confirm.
- **Views match how the owner talks about the level.** For a competitive map, add a view from each side's spawn ("From Red's base", with a hint that says which way is left); for a side-view level, the plain view is enough.
- **Lock** what the owner can't move, and **hide** kinds the owner shouldn't add directly (a mirrored twin appears by itself).
- **Rules** turn on the checks: `count` (one start, one exit, two spawns), `noOverlap`, `jump`, `minWidth` and `minRadius`. A rule the core doesn't have (keys before doors, a line of sight) goes in the shape's `checks`: copy the `editor/` folder into the game's tools and add it there; each check returns `{ msg, at: [x, y] }` and shows on the level.

## 4. Give it the tools this game needs
Turn on what fits the genre; leave out what doesn't, because an unused tool is clutter.

| Game | Turn on |
|---|---|
| Platformer | `rules.jump` (green ledges are reachable from the start, red ones aren't; hovering a ledge draws the jump), `count` for one start and one exit, spikes and pits as `deadly` tiles, the targets that must be reachable (`jump.reach`: exit, coins, keys) |
| Top-down dungeon, RPG map, puzzle grid | `count` for start and exit, `noOverlap` for solid pieces; a check for keys and doors when the game has them; no jump |
| Competitive arena | `mirror` (`"x"` or `"y"` for a mirrored map, `"turn"` for one whose sides are each other turned half way round) with `mirrorKinds` for team pieces, a view from each spawn, height `levels`, `noOverlap` for walls and cover, `labels` for each base, and `walk` with the game's body and movement numbers for the walkthrough |
| Racer, tower defence, rails | `paths` with `minWidth` and `minRadius` from the game's handling numbers, markers for the start grid and checkpoints |
| Anything | the outside-the-level check (always on), `count` for anything there must be a set number of |

## 5. Build, check and share the page (it runs in a web browser)
The editor is plain HTML, CSS and JavaScript with no dependencies, so it works for a game in any engine. The walkthrough (step 4) is one page too, and needs only three.js.

1. Build: `node <skill-dir>/editor/build.mjs editor-input.json out/level-editor.html`. It checks the input first and says what is wrong in sentences.
2. Test: `node <skill-dir>/scripts/selftest.mjs out-dir editor-input.json`. With Playwright installed it opens the page headless, drags a piece, undoes, adds from the palette, paints a tile (tiles shape) and copies the JSON, and prints PASS or FAIL; it saves a screenshot next to the page. Without Playwright it only builds, and says so.
3. Look at the screenshot: the level fills the view, labels read, and the Checks box is empty at load. A check at load means the config or the conversion is wrong, or the level really breaks a rule: fix the first, tell the owner about the second.
4. For a `blocks` level, build the walkthrough from the same input: `node <skill-dir>/walk/build.mjs editor-input.json out/walkthrough.html`. It is a first-person page of the level in the kinds' colours: walk, sprint, jump, crouch, pull up onto a ledge if the game has that, fly, a corner map, a key for each side's spawn, and a timer and distance from the spawn (how long is the run to the middle?). The view from above hides what this shows: whether cover is tall enough, what a doorway frames, how far a ledge really is.
   - Give it the game's numbers in `config.walk` (body radius and height, eye height, step height, speeds, gravity, jump speed, ledge reach, which markers are spawns and which way they face; [references/config.md](references/config.md) lists them). The defaults are a person in metres, and a walkthrough at the wrong eye height or speed misleads.
   - It is never mirrored: what is on your left in the editor's first view is on your left in 3D. Check it once from a spawn against the game.
   - Tell the owner what it is each time you share it: **a look at the layout only**. Flat blocks, no enemies, art or lighting, and simpler collision than the game's, so "I got through that gap here" does not mean the game allows it.
   - The page draws with three.js loaded from a CDN. Where the page host can't reach it, pass a local copy as a third argument (`… out/walkthrough.html path/to/three.min.js`, r128) and it is put in the page.
   - The self-test builds it too and, with Playwright and three.js reachable (or `THREE_MIN_JS` set to a local copy), walks it: forward from a spawn, a step left, and up a ramp.
5. Share it:
   - **Where pages can be published with saved data that only the owner can write** (a Claude artifact with a database whose rule is read `view`, write `owner`, for one), publish it and give the link. The page finds the store through `window.claude.use('db')`; Save writes the document at `config.storePath` (default `layouts/current`), and you read it back from there. Republish to the same page each round, so the link stays the same.
   - **Otherwise** send the HTML file. Save then copies the JSON; ask the owner to paste it into the chat.
   - Share the walkthrough the same way, as a second page with its own link.
   - Tell the owner in two lines what they can do: drag, resize, add from the right, leave a note, then Save; or walk it and say what feels wrong.

Drafts are kept in the browser between visits, and a draft or save made against an older build is not loaded once the level changes, so a rebuilt editor always opens on the current level.

## 6. Read back and confirm
The saved data is `{ savedAt, title, base, changes, warnings, level }`: `changes` is the plain-words list, `level` the whole edited level, `base` which build it was made against, `warnings` the checks that were failing at save.

1. Read `changes` first, then `level` for exact numbers and the notes.
2. Say each change back in the game's own words ("the Red spawn walls move 1.5 m back toward the spawn; Blue's mirror"), grouped by area.
3. Ask about anything open, each with a recommended answer:
   - a lopsided edit on a mirrored or turned map (copy it to the other side, or keep it lopsided?)
   - pieces that float, overlap, run into a wall or block a route
   - a piece moved without the pieces that go with it (railings with a deck, lights with a wall, a ramp with what it leads to)
   - a warning that was showing at save
   - a note that could mean two things

## 7. Check the game can still find its way through it
A layout can look right from above and walk fine in the walkthrough and still be closed to the game's own path-finding. A person fits through a gap that the navigation grid, mesh or waypoint graph has no way along: cover staggered from side to side on a walkway 3 m wide left gaps a player slipped through, but on the game's 2 m navigation grid no cell along it stayed open, so the game's bots could never use the walkway. Nothing on either page shows that, and found late it costs a second round with the owner.

So run the game's own reachability check on the level as proposed, **before sharing a layout you changed yourself** (a proposal, section 9) **and again before applying any layout** (section 8):

1. Build the navigation data from the proposed level with the game's own code (the same grid, mesh or graph builder and the same agent size the game uses), not a copy of its rules and not the editor's checks.
2. From each spawn or start, ask the game's path-finder for a route to every pickup, objective, route waypoint and upper area, and back. For a symmetric level check both sides: a route that exists for one team must exist for the other.
3. Anything unreachable is fixed (widen the gap, move the cover, add the missing link) or told to the owner with what it would take, before they see or approve the layout. A change you make for this is said back like any other guess.
4. Keep it as a level test, so the next layout change runs it too.

A game with nothing that path-finds (no bots, no enemies that navigate, no placed route points) skips this; a game whose path-finding can't be run outside the game gets the same check by loading the proposed level in a test build and asking for the routes there. The `enemy-ai` skill has the path-finding itself.

## 8. Apply it to the game
1. Run the path check (section 7) on the level you are about to apply.
2. Change the level source the game reads (the level file, the map script), never generated output such as exported or baked files; regenerate those the way the project says.
3. Carry the linked pieces along, and keep the level's rules (symmetry, reach) true after the change. If keeping a rule needs a change the owner didn't draw (a gap widened so the bots' pathfinding still fits), make the smallest one and tell them.
4. Add a level test for what the owner asked for ("no gap behind the catwalk", "the exit can be reached"), and run the project's checks.
5. Show before and after in the game itself, from the same spot.
6. Rebuild the editor (and the walkthrough) from the new level and republish, so the next round starts from what's in the game.
7. Run the project's checks and finish the change the way its rules say.

## 9. The proposal loop: changes described in words
The owner never has to touch the mouse. Some would rather look at the level, walk it, and say what they want ("push the cover on the bridge back a bit", "that tower is too easy to hold, open its back"). Then you make the edits, and the pages are how they see and judge each one.

1. **Keep the proposal in a scratch copy** of the level source (a copy of the level file or map script in a scratch folder, or the editor input itself), not in the level the game reads. The game keeps working, nothing slow is rebuilt, and dropping the idea costs nothing.
2. **After each spoken change:** edit the scratch copy, run the level's rule checks and the path check (section 7) on it, rebuild the editor page and the walkthrough from it, and republish both to the same links.
3. **Say back what changed and what you guessed,** in the game's words and with numbers: "the bridge cover is 1.5 m further from the middle on both sides; you said 'a bit', I took 1.5 m; I also moved the pickup that sat behind it". Words are vague where a drag is exact, so every distance, side and "which one" you chose is a guess to name, with the piece's position in the view they use ("from Red's base, the left-hand one").
4. **The owner can still drag.** If they Save on the editor page, read it back (section 6) and fold their edits into the scratch copy before the next spoken change, or the rebuild loses them.
5. **Only when the owner approves the layout** does the real level source change (section 8), along with anything slow or costly that depends on it: a lighting bake, exported or generated files, art made to fit the layout. Doing those per round wastes minutes or money on layouts that get thrown away; doing them before approval means redoing them.

## Definition of done
- The owner got the layout they wanted the way that suited them: by showing it with the mouse, by describing it and judging each rebuilt page, or both. They never had to work out coordinates.
- Their changes came back as data, or were made in a scratch copy and said back; either way each one was confirmed in plain words, guesses included.
- The game's own path-finding reaches everything it should on the level that was applied.
- The level in the game matches what they approved, its rules still hold, and a test covers what they asked.
- The editor (and the walkthrough, if there is one), rebuilt, opens on the level as it is now.

## Files
| File | What it is |
|---|---|
| `editor/build.mjs` | checks an editor input and writes the one-file page |
| `editor/page.html` | the page's layout and styles |
| `editor/core.js` | the shared editor: view, pan and zoom, palette, selection, drag and resize, mirroring, notes, undo, checks, changes, save and copy |
| `editor/tiles.js`, `blocks.js`, `objects.js`, `paths.js` | the four shapes |
| `editor/reach.js` | which cells a player can reach with a given jump (pure; used by `tiles`) |
| `editor/mirror.js` | where a piece's copy sits on a mirrored or half-turn level (pure) |
| `walk/build.mjs`, `walk/page.html` | builds the first-person walkthrough page of a `blocks` level from the same editor input |
| `examples/*.json` | a platformer, a top-down dungeon, a 3D arena and a racing track |
| `scripts/selftest.mjs` | builds the examples (or your input) and uses each page headless, walking the walkthroughs |
| `references/config.md` | every config field, with examples |
