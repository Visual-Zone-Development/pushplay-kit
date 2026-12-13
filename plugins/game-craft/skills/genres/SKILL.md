---
name: genres
description: What works in each game genre, in any engine - one sheet per genre (arcade score-attack, arena shooter, platformer, top-down action and roguelite, puzzle, racing, rhythm, cozy sim, party, motion party, camera fitness) with its core loop, the fun it delivers, a controller mapping, a v1 you can build in one sitting, stretch features, the skills that matter most, and lessons from building real games of that genre, plus a template for a genre not listed. Use for "what makes a good platformer", "what should a first racing game have", "controls for a rhythm game", picking a genre for a new game, or working on a game of a listed genre and wanting what is known to work. Not for writing the design brief itself (use game-design) or a full design doc (use design-doc).
---

# Genres

Follow the project's own rules first (its `AGENTS.md` or platform guide): they decide the APIs, the screen size, the checks and how to finish a change.

This is a craft skill. A **genre sheet** says what a game of one genre is made of, in words that hold in any
engine: the loop, the fun, the controls, a one-sitting v1, what to add next, which skills matter, and what
building such games has taught. Browser notes are under *In a web game* at the end of each sheet.

**A sheet is a starting point, never a fence.** The game's `DESIGN.md` and its references win. A great small game
is often a **familiar genre + one twist + a theme**: "a Breakout where the ball is a cat", "a racing game where you
build the track while driving".

## 1. Pick the sheet

| Genre | Like | Fun | Sheet |
|---|---|---|---|
| **Arcade score-attack** | Pac-Man, Geometry Wars | Challenge, Sensation | [arcade-score-attack.md](references/arcade-score-attack.md) |
| **Arena shooter** | Halo, Quake Arena | Challenge, Sensation, Fellowship | [arena-shooter.md](references/arena-shooter.md) |
| **Platformer** | Celeste, Mario | Challenge, Sensation, Discovery | [platformer.md](references/platformer.md) |
| **Top-down action / roguelite** | Vampire Survivors, Hades | Challenge, Expression, Sensation | [top-down-action.md](references/top-down-action.md) |
| **Puzzle** | Tetris, Baba Is You | Challenge, Discovery | [puzzle.md](references/puzzle.md) |
| **Racing** | Mario Kart, Trackmania | Sensation, Challenge, Fellowship | [racing.md](references/racing.md) |
| **Rhythm** | Rhythm Heaven, Beat Saber | Sensation, Challenge, Submission | [rhythm.md](references/rhythm.md) |
| **Cozy sim / management** | Stardew Valley, Mini Metro | Submission, Expression, Discovery | [cozy-sim.md](references/cozy-sim.md) |
| **Party / local multiplayer** | Overcooked, TowerFall | Fellowship, Sensation | [party.md](references/party.md) |
| **Motion party** (phone as the controller) | Wii Sports, Smooth Moves | Sensation, Fellowship | [motion-party.md](references/motion-party.md) |
| **Camera fitness** (a camera counts your moves) | Ring Fit Adventure, Fitness Boxing | Sensation, Challenge, Submission | [camera-fitness.md](references/camera-fitness.md) |

A game that mixes two genres reads both sheets and takes the loop from the one the player spends most time in.
For a genre with no sheet, write one from [_sheet-template.md](references/_sheet-template.md) and add its row here.

## 2. Use it

- **Starting a game:** take the sheet's loop, controls and v1 into the design brief (the `game-design` skill), then
  add the twist and the theme. Put the sheet's *Stretch* in `DESIGN.md`, not in v1.
- **Working on a game:** read the sheet's *Lessons* before changing what they cover, and load the skills its
  *Skills that help* names for the job.

## 3. Scope a v1

- **v1 = one sitting.** The core loop, the game's definition of done (the `game-design` skill's
  [definition-of-done.md](../game-design/references/definition-of-done.md)) and enough content for about ten
  minutes of fun.
- **Stretch goes in `DESIGN.md`**, to be picked up later.
- If a v1 needs more than about 3 distinct systems (movement + combat + inventory + crafting + dialogue, say), cut
  until it doesn't.

## 4. Add a lesson

A lesson goes in a sheet's *Lessons* when it held in a real game of that genre and would hold in another one in a
different engine: the behaviour or number, the condition it was measured under, and why. A lesson that holds for
every genre belongs in the skill for its topic instead (`game-feel`, `camera`, `enemy-ai`…), and one that holds
for a single engine in that engine's skill. Never name the game it came from.

## 5. Finish

Run the project's checks and finish the change the way its rules say.
