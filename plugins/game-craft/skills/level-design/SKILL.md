---
name: level-design
description: Design and build the content of the game in this repo — hand-made levels, enemy waves, procedural or seeded generation, difficulty curves, pacing and boss or finale moments — so the game keeps introducing something new and ramps fairly. Use for "add more levels", "it gets boring after a minute", "too easy / too hard later on", "a level file format", "add procedural maps", or the content part of a new game. For feel use game-feel; for a page where the owner drags and paints a level to show what they want, use level-editor.
---

# Level design

Follow the project's own rules first (its `AGENTS.md` or platform guide): they decide the APIs, the screen size, the checks and how to finish a change. Read the game's `DESIGN.md` (fun targets, session and structure, core loop) and the code that spawns or loads content.

## 1. Map the curve before building
Write a short **pacing table** in DESIGN.md under *Scope* (or a new *Content* section): one row per level, wave or minute of play.

| # / time | New thing introduced | Threat level (1–10) | Breather? |
|---|---|---|---|
| 1 / 0:00 | core verb only, impossible to fail | 1 | |
| 2 / 0:30 | first hazard, telegraphed | 2 | |
| … | | | |

Rules of thumb ([definition-of-done.md](../game-design/references/definition-of-done.md), the genre's sheet in [genres](../genres/SKILL.md)):
- **Something new every 30–60 s** of play: an enemy type, a hazard, a mechanic, a music layer, a visual change.
- **Teach, test, twist:** introduce a thing safely, then test it, then combine it with something already known.
- **Saw-tooth difficulty:** ramp, peak, breather, higher ramp. Never a flat line, never a cliff.
- **Early wins:** the first minute is nearly impossible to lose.
- **An ending or a moment:** a boss (build it with the `boss-design` skill), a finale wave, or a milestone (every 5 waves) with a bigger reward.
- **Readability at the smallest target screen:** the whole threat fits the game's view, or is telegraphed before it enters it.

## 2. Pick the content format
- **Hand-made levels:** data, not code. For a grid game use the levels-as-text format of the `environments` skill (rows of characters such as `#..^..G` with a legend, and a reachability check that the exit can be reached) rather than a second format; otherwise small arrays or the engine's own level files. Keep them in one place next to the game's code (a `levels` module or folder, say), one entry per level with its name and parameters. Easy to add, easy to read in a diff.
- **Layout rules as tests:** when a map has rules that matter to its play (every raised area has several ways up, no long unbroken sightline, lanes spread across the map, every spot can be reached), write each as a check over the level data: the share of sample points that see each other, reachability over walkable surfaces including jumps and climbs, the number of routes onto each raised area. Run them with the project's tests, so an edit that breaks a rule fails at once instead of in a playtest.
- **When the owner wants to show a layout rather than describe it** ("let me move things myself"), build them a markup page with the `level-editor` skill, read their changes back and apply them to these files.
- **Waves:** a list of `{ at, spawn, count, pattern }` entries, or a budget system (each wave gets `budget = base + growth × n` points to spend on enemies with costs).
- **Procedural:** a seeded RNG (e.g. mulberry32) so a given seed (`seed=123`) replays the same run. Generate from hand-made **chunks** stitched together, not pure noise, and validate each result (reachable exit, with the same reachability check as hand-made levels; no unavoidable damage) and regenerate if it fails.
- **Daily seed** (stretch): seed from the date so everyone's run is the same that day; save the day's best.

All difficulty knobs (spawn rates, speeds, budgets, growth) go in `TUNING`. A difficulty setting multiplies them; add it to the game's Settings screen if the kickoff asked for selectable difficulty.

## 3. Build and verify the curve
1. Build the content in the format above, level by level or wave by wave.
2. Add a debug hook (a `jumpTo(n)` the game exposes behind its debug mode, say) so any level or wave can be reached instantly.
3. Drive the game with a scripted or bot playthrough (the `playtest` skill) that presses the inputs and captures screenshots at each level or at 10 s, 60 s, 3 min, or ask the user for screenshots, and read them: is each stage visibly different? Is anything unreadable or overcrowded?
4. If a bot or replay is practical, also measure where runs end (the `playtest` skill).
5. Progress goes in the game's save data (unlocked levels, best per level); saved on every level clear and on pause.
6. Update DESIGN.md (pacing table, Changelog), then run the project's checks and finish the change the way its rules say.
7. Tell the user where the new content starts and what to watch for ("does wave 6 feel like a spike?").

## In 3D: blockout layouts

- **A curved ramp in a format of boxes and straight ramps:** build it of 1 m cells along the arc. For each cell, read
  the height the curve should have at the middle of each of its four edges (from the angle round the centre), make
  the cell a straight ramp rising along whichever axis changes more, on a block up to its lower edge, and a flat
  block where the curve is level. Neighbouring cells then disagree by less than a step: measured on a band 3 m wide
  between radii 3 and 6 m climbing 3.5 m over about 110°, every link a bot walks along it was a plain walk. It reads
  as stepped from above, like any round shape made of boxes.
- **Draw round pieces smooth over their collision cells.** Boxes can only step round a circle, and every box drawn
  with its own bevel makes a round deck or a curved ramp look lumpy. Keep the cells for collision and have the
  renderer or bake draw the true shape instead: a list in the plan of rings (radii, heights, the arcs where cells
  are) and curved ramps (radii, start and end angle, height), with the cells they stand for left out of the drawn
  model. With 1 m cells the stepped outline strayed 0.5 to 0.7 m from the circle, which you notice at a deck's edge
  or a wall you shoot over; 0.5 m cells (centres on whole multiples of the cell, so a walking grid on odd whole
  metres still lands inside cells) kept it within about 0.3 m. Test it: sample points along each drawn shape and
  check that collision agrees there, inside the tolerance. That test also found a hole: the deck's cut-outs for
  two curved ramps were mirrored to the other half with the rest of the map, but the ramps are each other's half
  turn, so one side's deck had gaps where it had no ramp. Build any piece that makes room for others with the
  same symmetry as those others.
- **After moving or removing a structure, check what was placed for it.** Cover in front of a door that is gone, or
  a crate on the spot a ramp now covers, stays behind. Test both in the plan: no block overlaps a ramp's footprint
  unless the plan says so, and every walkable place joins the rest of the walk graph. A waist-high block left across
  the mouth of the space between two ramp side walls closed it into a pocket the pathfinder couldn't leave, and bots
  stood in it for 40 s of a test match.
