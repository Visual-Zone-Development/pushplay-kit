---
name: progression
description: Add a meta loop to the game in this repo that brings players back — unlockable characters, ships or modes, upgrades bought between runs, a currency, achievements, a collection screen, daily seeded challenges and personal records — saved in the game's save data and balanced so runs stay fun. Use for "nothing to come back for", "add unlocks / upgrades / a shop", "add achievements", "add a daily challenge", "make it a roguelite", or the meta loop of a new game.
---

# Progression

Follow the project's own rules first (its `AGENTS.md` or platform guide): they decide how saves work, the APIs, the checks and how to finish a change. Read the game's `DESIGN.md` (core loop, especially the **Meta** line, fun targets and kickoff answer for progression).

## 1. Pick the meta loop that fits the fun
| Fun target | Meta loop that fits |
|---|---|
| Challenge | personal bests per mode, medals (bronze/silver/gold times or scores), a daily seed, a hard mode unlocked by beating normal |
| Expression | unlockable characters, ships, colours and hats; loadouts that change playstyle |
| Discovery | a collection or bestiary that fills in, secret levels, an achievement list with hidden entries |
| Submission | slow permanent growth: a garden, a town, a museum that fills as you play |
| Fellowship | unlockable arenas and modes for the group; a shared trophy shelf |

Pick **one main loop** and at most one small extra. More systems dilute each other.

## 2. Design rules
- **First unlock within the first run or two** (2–5 minutes). Then steady: roughly one new thing every 1–3 runs early, slowing later.
- **Sidegrades over raw power:** unlocks that change how you play (a ship that's faster but fragile) stay interesting, especially when a small one can beat a big one by using its weakness (a light fighter that wins by staying behind a heavy one); +10% damage forever makes the base game trivial. If upgrades add power, raise the ramp to match.
- **Show what's next:** locked items visible as silhouettes with their condition ("Reach wave 10").
- **Every run earns something**, even a bad one (currency, progress toward a goal), so a loss still moves the player forward.
- **Random rewards: roll the rarest tier first.** On a miss, roll the next tier down, and so on; then pick an item within the tier that hit. In one weighted list, every common item added makes the rare ones rarer; this way the top tier's rate only changes when you change it. Each lower tier's number is its chance *after* the misses above it, so show players the worked-out rate.
- **Daily challenge:** seed the RNG from the local date (`YYYYMMDD`), one attempt counted per day (more allowed for practice), today's best saved.
- **No real money, no timers that punish not playing, no grind walls.**
- All costs, rates and thresholds in `TUNING.progression`.

## 3. Build it
1. **Save shape:** add the fields to the defaults of the game's save data (`unlocks`, `currency`, `achievements`, `stats`, `daily`). If the save already exists, **bump the save version and migrate the old data** so existing players keep their best scores. Where the save keeps a log of runs, work out counts, levels, medals and records from that log instead of storing each as a counter of its own: a later version that adds a reward then gives old saves what they had already earned, and the migration only carries what can't be rebuilt (earned items with their dates).
2. **Award at the right moments:** at game over, level clear and achievement triggers; save right after every award, as well as on pause and when the game is paused for the player (lost focus, sent to the background).
3. **Screens:** a shop, collection or unlocks screen reachable from the title, built with the game's menu system (or a grid moved in steps with the d-pad or stick + pointer taps, see `game-ui`); back leaves it. Make a collection one page that scrolls, grouped under headings with each group's count ("8 of 25"), not tabs of numbered pages: give each item its whole name (two lines rather than cut off with an ellipsis), and let choosing an item open its card in the middle of the screen rather than a legend above the grid or a bar at the foot: when it was earned and in which run, how many times it has happened since, and the next one to earn in its group with a progress bar (for one not earned, its progress and how to earn it; a secret stays sealed). Work the card out from the saved run history, not new stats: replay the item's own unlock test over each past run to count the times. Stats that aren't the collection (a calendar, a body or skill map) go on a page of their own. Unlock moments get a popup with a sound and a sparkle (see `game-feel`), shown on the results screen rather than mid-action.
4. **Title screen:** show progress at a glance (e.g. "12/30 found", today's daily best).
5. Add a debug helper (an `unlockAll()` the game exposes behind the game's debug mode) to test every unlock quickly, and a demo save for screenshots and checks: a URL flag that loads a few made-up players under a save key of their own (so a real save is never touched), built by playing their runs through the game's own award code rather than writing the counts by hand, so every level, medal and unlock in it is one the rules would give, and a test checks the demo players show what the screens need (one well along, one just started).

## 4. Verify
1. A fresh save: is the first unlock reached in the first few minutes? (Use `playtest` for a measurement.)
2. An old save from the previous version still loads and keeps its data (test the `migrate`).
3. Every new screen works with controller, keyboard, mouse and touch.
4. Update DESIGN.md (Meta loop, Changelog), then run the project's checks and finish the change the way its rules say.
