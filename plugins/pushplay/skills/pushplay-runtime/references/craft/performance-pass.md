# performance-pass in a PushPlay game

The general `performance-pass` skill covers measuring and fixing frame rate, stutter, load time and memory. This page gives the PushPlay side: the target and where to measure. The rules are in the `pushplay-rules` skill: [screens.md](../../../pushplay-rules/references/screens.md) (*Performance*, *Screens and scaling*).

## Screen and scaling

- The target is a steady 60 fps on a Steam Deck and a Legion Go at DPR 2.
- Fill cost at DPR 2: use fewer full-screen layers and alpha overlays. `fitCanvas` already caps DPR at 2.
- A TV box or a streaming stick has a phone's GPU. Where the launcher or the app calls the device slow (every TV), `fitCanvas` renders at DPR 1 and `settings.data.quality` starts on `low`. Make `low` cut what the profile shows is expensive, and measure it too: pick Graphics: Low in Settings. For a 3D game see *Quality* in [3d.md](../3d.md).

## Debug hooks and the check

- Reach the worst case with `window.__game.jumpTo(...)`, or by raising spawn counts in `TUNING`.
- Measure headlessly with a repro script (see [debugging.md](../debugging.md)) at **1280×800 DPR 1** and **1280×800 DPR 2** (the Legion Go case). Record the worst 1 s average and the worst single frame.
- A performance pass is a patch `version` bump; put the numbers in the Changelog line.
