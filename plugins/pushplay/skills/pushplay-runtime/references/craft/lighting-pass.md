# lighting-pass in a PushPlay game

The general `lighting-pass` skill covers baking, image-based light, post-processing and a low tier. This page gives the PushPlay side. The rules are in the `pushplay-rules` skill: [screens.md](../../../pushplay-rules/references/screens.md) for *Screens and scaling* and [verification.md](../../../pushplay-rules/references/verification.md) for the check.

- **The check plays the game in a headless browser with a software renderer.** The low tier must switch on there, and keep the game fast enough that the check's play passes reach gameplay. Confirm it with `pushplay check` and its screenshot.
- **Slow devices:** the Graphics setting is `settings.data.quality` (`'low'`, `'medium'` or `'high'`). It starts on `low` where the launcher or the app calls the device slow (every TV), and on `high` everywhere else, a handheld included. So `high` must keep the 60 fps budget on a handheld; if it can't, give the game a lower default with `createSettings(id, { quality: 'medium' })`. See *Quality* in [3d.md](../3d.md).
- **Resolution:** the 3D view may drop to half resolution in the low tier; the HUD stays on the 2D canvas at 1280×800 through `fitCanvas`, so text stays crisp.
- **Settings:** the settings screen built with `createSettingsScreen` already has the Graphics row (Low / Medium / High) and saves the player's pick. Map the general skill's tiers onto `settings.data.quality`; don't add a second item.
