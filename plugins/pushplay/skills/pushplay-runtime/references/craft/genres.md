# genres in a PushPlay game

The general `genres` skill has one sheet per genre: its loop, controls, a one-sitting v1, stretch features, the skills that matter and lessons from real games. It needs nothing PushPlay-specific beyond the `pushplay-rules` skill.

- A sheet's controller mapping is written by role. Draw every prompt with `drawPrompts` / `input.label()`, never literal key names, and check the mapping against [controls.md](../../../pushplay-rules/references/controls.md).
- Put the genre in `genres` in `pushplay.json`, using a word from the build guide's list ([manifest.md](../../../pushplay-rules/references/manifest.md)). The sheet's name is not always that word.
- Party and motion-party games: phones join through the launcher, as the `party-phone-screen` and `motion-controls` skills describe.
