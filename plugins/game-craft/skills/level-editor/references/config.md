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
| `mirror` | | the level's symmetry. `"x"` or `"y"`: it mirrors about the middle of the bounds on that axis. `"turn"`: one side is the other turned half way round the centre of the bounds, so a piece at (x, y) from the centre has its copy at (−x, −y) and a ramp's copy rises the opposite way. Every edit is copied to the other side while "Copy to the other side" is on; a piece that sits on the mirror line (or, for a half turn, on the centre) is its own copy and stays centred |
| `mirrorKinds` | | `{ "wall-red": "wall-blue" }`: kinds that swap on the other side (either direction), for `"turn"` as for a mirror |
| `riseNames` | | words for the ways a ramp rises: `{ "+x": "toward Blue", "-y": "south" }` |
| `labels` | | big fixed text on the level: `[{ text, x, y, colour }]` |
| `levels` | | blocks only: height filters, `[{ id, label, h: [lo, hi] }]`. Pieces outside the chosen range are drawn faint and can't be picked |
| `emptyChar` | | tiles only: the character for an empty cell. Default `.` |
| `rules` | | turns on checks (below) |
| `walk` | | blocks only: the numbers for the first-person walkthrough page (below). The editor ignores it |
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

Every page also flags pieces outside the bounds and, with `mirror` (a half turn included), pieces with no copy on the other side.

### walk
For `walk/build.mjs`, which builds a first-person page of a `blocks` level from this same file. Every number is in the level's own units and seconds and should come from the game's tuning; the defaults are a person in a level measured in metres, so a level in other units must set them all.

| Field | Default | What it is |
|---|---|---|
| `radius` | 0.4 | the body's radius: how close it gets to a wall and how narrow a gap it fits |
| `height`, `eye` | 1.8, 1.6 | standing height (what it fits under) and the camera's height above the feet |
| `crouchHeight`, `crouchEye` | 1.1, 0.9 | the same while crouching |
| `stepHeight` | 0.4 | the tallest edge walked up without a jump |
| `walkSpeed`, `sprintSpeed`, `crouchSpeed` | 5, 7.5, 2.5 | units per second |
| `gravity`, `jumpVel` | 20, 7 | a jump rises `jumpVel² / (2 × gravity)`; `jumpVel: 0` for a game with no jump |
| `ledgeReach`, `pullTime` | 0, 0.5 | the highest ledge above the feet that the jump key pulls up onto while facing it, and how long the pull-up takes. 0 for a game without one |
| `fov` | 75 | the camera's vertical field of view, in degrees |
| `spawns` | every marker kind with "spawn" or "start" in its id or label, facing the centre | `[{ kind, label, facing }]`: the marker kinds to start from, one number key and button each, in this order (pressing a key again goes to that kind's next marker). `facing` is `"centre"`, `"+x"`, `"-x"`, `"+y"`, `"-y"` or degrees from +x toward +y |
| `floor` | the lowest `h0` in the level | the height of the ground the level stands on, drawn out past the bounds. `false` when the level has its own floor pieces everywhere and falling off should be possible |
| `skip` | none | kind ids left out of the walkthrough: zones and triggers that are not solid |
| `flipV` | the first view's `flipV` | which way the editor's plane faces, so the level is not mirrored: `true` when +y is drawn up the page (north up), `false` when it is drawn down |

A piece is a box from `h0` to `h1` (or its kind's `h`), a ramp when it has `rise`, in its kind's colour; a piece with no height is left out, and the build says how many. A marker can have an `h` when it does not stand on the lowest floor (a spawn on an upper deck). It is a look at the layout only: its collision is boxes and ramp tops against an upright body, simpler than any game's.

```json
"walk": {
 "radius": 0.35, "height": 1.8, "eye": 1.62, "crouchHeight": 1.2, "crouchEye": 1.0, "stepHeight": 0.45,
 "walkSpeed": 4.5, "sprintSpeed": 6.5, "crouchSpeed": 2.2, "gravity": 22, "jumpVel": 6.6,
 "ledgeReach": 2.2, "pullTime": 0.45,
 "spawns": [{ "kind": "spawn-red", "label": "Red spawn", "facing": "+x" }, { "kind": "spawn-blue", "label": "Blue spawn", "facing": "-x" }]
}
```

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
The full level is [examples/arena.json](../examples/arena.json). Were Blue's side Red's turned half way round instead of its reflection, `"mirror"` would be `"turn"` and Blue's wall would sit at x 17.5…18, z −7…−3.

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
