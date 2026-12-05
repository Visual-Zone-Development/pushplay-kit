# Editor input

An editor is built from one JSON file: `{ "config": { … }, "level": { … } }`. `config` says what the game is and what the editor offers; `level` is the level as it is now, converted from the game's own level source. `editor/build.mjs` checks both and says what is wrong.

Coordinates are the level's own, in its units. The editor draws `x` across and `y` down the page unless a view says otherwise.

## config

| Field | Required | What it does |
|---|---|---|
| `title` | yes | the page heading and browser tab |
| `shape` | yes | `tiles`, `blocks`, `objects` or `paths` (see SKILL.md) |
| `bounds` | yes | `{ x0, y0, x1, y1 }`: the level's edges. For `tiles` they are cells, `x1 − x0` columns and `y1 − y0` rows |
| `kinds` | yes | everything that can be on the level (below) |
| `id` | | a stable name for the browser draft; defaults to `title` |
| `intro` | | one or two lines under the title saying what the owner can do |
| `unit` | | shown after numbers: `m`, `tile`, `px` |
| `grid` | | the grid line spacing; also sizes text and strokes. Default 1 |
| `snap` | | snap steps offered, first is the default. Default `[grid, grid/2, grid/4]` |
| `axes` | | names of the two axes in the inspector, e.g. `["x", "z"]` for a 3D ground plane. Default `["x", "y"]` |
| `views` | | `[{ id, label, rotate, flipV, hint }]`. `flipV: true` puts +y up the page (a map with north up); `rotate` turns the view by 0, 90, 180 or 270 degrees; `hint` is shown with the pointer's position ("your left is north"). Several views give buttons |
| `dropAt` | | `{ viewId: [x, y] }`: where a clicked palette piece lands in that view (default: the middle of the view) |
| `mirror` | | `"x"` or `"y"`: the level mirrors about the middle of the bounds on that axis. Every edit is copied to the other side while "Mirror to the other side" is on |
| `mirrorKinds` | | `{ "wall-red": "wall-blue" }`: kinds that swap when mirrored (either direction) |
| `riseNames` | | words for the ways a ramp rises: `{ "+x": "toward Blue", "-y": "south" }` |
| `labels` | | big fixed text on the level: `[{ text, x, y, colour }]` |
| `levels` | | blocks only: height filters, `[{ id, label, h: [lo, hi] }]`. Pieces outside the chosen range are drawn faint and can't be picked |
| `emptyChar` | | tiles only: the character for an empty cell. Default `.` |
| `rules` | | turns on checks (below) |
| `storePath` | | where Save writes on a page host with saved data. Default `layouts/current` |
| `keyHelp`, `tip`, `selectHelp`, `savedText` | | wording for the key, the hint at the bottom of the level, the empty inspector and the saved message |
| `textSize`, `hair` | | text size and line width in level units, when the defaults (from `grid`) don't suit |

### kinds
Each kind is `{ id, label, colour }` plus what sort of thing it is. Use the game's own name as the `id`, so changes come back in its terms.

| Field | For | What it does |
|---|---|---|
| `tile: true`, `char` | tiles | a cell type and its character in the rows |
| `solid` | tiles | `false` for cells you pass through (spikes, water, ladders); default true |
| `deadly` | tiles | the cell kills: never a place to stand, and the jump overlay avoids it |
| `image` | tiles, swatches | a picture (a data URL or a path next to the page) drawn instead of the colour |
| `marker: true` | all | a point: start, exit, spawn, enemy, pickup |
| `symbol`, `r` | markers | `circle` (default), `square`, `diamond` or `flag`, and its radius in grid cells |
| `showLabel`, `labelled` | markers, pieces | draw the label under it; let the owner type a label per piece (e.g. which gun a pickup is) |
| `size` | pieces | `[width, depth]` of a new piece. A kind that is neither tile, marker nor path is a piece: a rectangle |
| `h` | pieces (blocks) | `[bottom, top]` height of a new piece |
| `rise` | pieces (blocks) | a ramp: `true`, or which way it rises (`"+x"`, `"-y"`…) |
| `slab` | pieces (blocks) | a deck or floor: drawn see-through so what's under it shows |
| `path: true`, `width` | paths | a path kind and the width of a new one |
| `locked` | all | drawn but can't be picked or added (outer walls, the board's frame) |
| `hidden` | all | not in the palette or key (a mirrored twin that appears by itself) |

### rules

| Rule | Shape | Check |
|---|---|---|
| `count: { kind: [min, max] }` | any | how many of a kind there must be |
| `noOverlap: [kind, …]` | any | pieces of these kinds may not overlap (in height too, for blocks) |
| `jump: { up, across, start, reach }` | tiles | `up`: cells a full jump rises; `across`: the gap of open cells it clears; `start`: the marker kind the player starts at; `reach`: marker kinds that must be reachable. Draws reachable ledges green, others red |
| `minWidth`, `minRadius` | paths | narrowest width and tightest turn radius allowed |

Every page also flags pieces outside the bounds and, with `mirror`, pieces with no copy on the other side.

## level

| Field | Shape | What it is |
|---|---|---|
| `items` | all | pieces `{ kind, x0, x1, y0, y1 }` (blocks add `h0`, `h1`, and `rise` for ramps) and markers `{ kind, x, y }`; any can have a `label` |
| `rows` | tiles | one string per row, top to bottom, one character per cell |
| `paths` | paths | `{ kind, pts: [[x, y], …], width, closed }` |
| `notes` | all | `{ x, y, text }`, usually empty; the owner adds them |

Ids are added by the editor when missing.

## What Save and Copy JSON give back

`{ savedAt, title, base, changes, warnings, level }`. `changes` is a list of plain-words lines ("Moved: Red wall, x −18…−17.5, z 3…7 → Red wall, x −19.5…−19, z 3…7 (both sides)"); `level` is the whole edited level in the same form as the input; `base` names the build it was made against; `warnings` are the checks failing at save. On a page host with saved data, `level` is stored as a JSON string, with the editor's own state beside it.

## Examples

### A side-view platformer (tiles)
From the game: 1 tile = 32 px; jump speed 520 px/s, gravity 1400 px/s², run speed 220 px/s. A full jump rises 520² / 2800 ≈ 97 px, 3 tiles; it stays in the air 2 × 520 / 1400 ≈ 0.74 s and covers 220 × 0.74 ≈ 163 px, 5 tiles, so it clears a gap of 4.

```json
{
 "config": {
  "title": "Level 1-2: Rooftops", "shape": "tiles", "unit": "tile",
  "bounds": { "x0": 0, "y0": 0, "x1": 40, "y1": 14 }, "snap": [0.5, 1],
  "kinds": [
   { "id": "ground", "label": "Ground", "tile": true, "char": "#", "colour": "#6b705c" },
   { "id": "spikes", "label": "Spikes", "tile": true, "char": "^", "colour": "#e63946", "solid": false, "deadly": true },
   { "id": "start", "label": "Start", "marker": true, "symbol": "flag", "colour": "#2b9348" },
   { "id": "exit", "label": "Exit", "marker": true, "symbol": "square", "colour": "#7209b7" },
   { "id": "coin", "label": "Coin", "marker": true, "colour": "#f4c430", "r": 0.35 },
   { "id": "mover", "label": "Moving platform", "size": [3, 0.5], "colour": "#4cc9f0" }
  ],
  "rules": { "jump": { "up": 3, "across": 4, "start": "start", "reach": ["exit", "coin"] }, "count": { "start": [1, 1], "exit": [1, 1] } }
 },
 "level": { "rows": ["…one string per row…"], "items": [{ "kind": "start", "x": 2.5, "y": 10.5 }] }
}
```
The full level is [examples/platformer.json](../examples/platformer.json).

### A top-down dungeon (tiles, no jump)
```json
{
 "config": {
  "title": "Crypt, floor 2", "shape": "tiles", "unit": "tile",
  "bounds": { "x0": 0, "y0": 0, "x1": 24, "y1": 16 }, "snap": [1],
  "kinds": [
   { "id": "wall", "label": "Wall", "tile": true, "char": "#", "colour": "#495057" },
   { "id": "water", "label": "Water", "tile": true, "char": "~", "colour": "#4dabf7", "solid": false },
   { "id": "door", "label": "Locked door", "tile": true, "char": "D", "colour": "#a0522d" },
   { "id": "stairs-up", "label": "Stairs up", "marker": true, "symbol": "flag", "colour": "#2b9348" },
   { "id": "stairs-down", "label": "Stairs down", "marker": true, "symbol": "square", "colour": "#7209b7" },
   { "id": "key", "label": "Key", "marker": true, "symbol": "diamond", "colour": "#f4c430" },
   { "id": "skeleton", "label": "Skeleton", "marker": true, "colour": "#d62828" },
   { "id": "chest", "label": "Chest", "size": [1, 1], "colour": "#bc6c25", "labelled": true }
  ],
  "rules": { "count": { "stairs-up": [1, 1], "stairs-down": [1, 1], "key": [0, 3] }, "noOverlap": ["chest"] }
 },
 "level": { "rows": ["…"], "items": [] }
}
```
The full level is [examples/dungeon.json](../examples/dungeon.json). A rule the core doesn't have, such as "every locked door has a key on the near side", goes in the `tiles` shape's `checks` in a copy of `editor/` kept with the game.

### A 3D arena seen from above (blocks)
The game's ground plane is x (Red to Blue) and z (south to north); height is y. The conversion writes z as the editor's `y` and height as `h0`/`h1`.

```json
{
 "config": {
  "title": "Courtyard", "shape": "blocks", "unit": "m", "grid": 1, "snap": [0.5, 0.25, 1], "axes": ["x", "z"],
  "bounds": { "x0": -16, "y0": -10, "x1": 16, "y1": 10 },
  "views": [
   { "id": "red", "label": "From Red's base", "rotate": 270, "flipV": true, "hint": "you look up the screen from Red's base; your left is north" },
   { "id": "north", "label": "North up", "flipV": true }
  ],
  "mirror": "x", "mirrorKinds": { "wall-red": "wall-blue", "spawn-red": "spawn-blue" },
  "riseNames": { "+x": "toward Blue", "-x": "toward Red", "+y": "north", "-y": "south" },
  "levels": [{ "id": "all", "label": "All levels" }, { "id": "ground", "label": "Ground", "h": [0, 2] }, { "id": "upper", "label": "Upper (3 m)", "h": [2.9, 99] }],
  "labels": [{ "text": "RED", "x": -15, "y": 0, "colour": "#d4503a" }, { "text": "BLUE", "x": 15, "y": 0, "colour": "#3a72d4" }],
  "kinds": [
   { "id": "outer", "label": "Outer wall", "colour": "#3b404a", "locked": true },
   { "id": "wall-red", "label": "Red wall", "colour": "#d4503a", "size": [0.5, 4], "h": [0, 2.5] },
   { "id": "wall-blue", "label": "Blue wall", "colour": "#3a72d4", "size": [0.5, 4], "h": [0, 2.5], "hidden": true },
   { "id": "deck", "label": "Upper floor", "colour": "#9db4d6", "size": [4, 4], "h": [2.8, 3], "slab": true },
   { "id": "ramp", "label": "Ramp", "colour": "#b8a88a", "size": [6, 2], "h": [0, 3], "rise": true },
   { "id": "pickup", "label": "Pickup", "marker": true, "colour": "#ffd166", "labelled": true, "showLabel": true }
  ],
  "rules": { "noOverlap": ["wall-red", "wall-blue"] }
 },
 "level": { "items": [{ "kind": "wall-red", "x0": -18, "x1": -17.5, "y0": 3, "y1": 7, "h0": 0, "h1": 2.5 }] }
}
```
The full level is [examples/arena.json](../examples/arena.json).

### A racing track (paths)
`minWidth` from the car's width and the overtaking room the design asks for; `minRadius` from top speed and grip (`v² / (grip × g)` at the speed the corner is taken).

```json
{
 "config": {
  "title": "Harbour circuit", "shape": "paths", "unit": "m", "grid": 5, "snap": [5, 2.5, 1],
  "bounds": { "x0": 0, "y0": 0, "x1": 300, "y1": 200 },
  "views": [{ "id": "top", "label": "North up", "flipV": true }],
  "kinds": [
   { "id": "track", "label": "Track", "path": true, "width": 14, "colour": "#495057" },
   { "id": "grid", "label": "Starting grid", "marker": true, "symbol": "flag", "colour": "#2b9348" },
   { "id": "barrier", "label": "Barrier", "size": [20, 2], "colour": "#e5383b" }
  ],
  "rules": { "minWidth": 10, "minRadius": 25, "count": { "grid": [1, 1] } }
 },
 "level": { "paths": [{ "kind": "track", "closed": true, "width": 14, "pts": [[40, 100], [150, 20], [260, 100], [150, 180]] }], "items": [] }
}
```
The full level is [examples/racer.json](../examples/racer.json).
