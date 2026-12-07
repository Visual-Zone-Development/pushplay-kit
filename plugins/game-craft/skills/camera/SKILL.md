---
name: camera
description: Build and tune the camera for the game in this repo, 2D or 3D — smooth follow with dead zones and look-ahead, room or screen locks, framing several players or a boss, zoom, bounds, shake that respects reduced shake, and in 3D third-person, top-down, isometric or fixed cameras that avoid walls and keep the action readable on a small screen. Use for "the camera is jerky / makes me sick", "I can't see what's coming", "the camera goes through walls", "zoom out for co-op", "frame the boss", or a new game's camera.
---

# Camera

Follow the project's own rules first (its `AGENTS.md` or platform guide): they decide the logical resolution, the scaling layer, the checks and how to finish a change. Read the game's `DESIGN.md` (kickoff answer for **camera / view**). The logical screen is a fixed size (`W`×`H` below, the game's logical resolution); the camera decides which part of the world maps onto it. Sections 1–5 hold in any engine; the code-level notes for canvas and three.js are in the last section.

## 1. Decide what the player must see
- What's the most important thing to see **ahead**: the next platform, incoming enemies, the track?
- How much of the world fits at once (world units per screen) so things stay readable at the smallest target screen: characters at least ~48 px tall, threats visible ~1 s before they arrive.
- A **single fixed screen** is the easiest to read on a small screen. Only scroll if the design needs it.

## 2. 2D camera recipe
Keep a camera with a position and a zoom (`x`, `y`, `zoom`); draw the world translated so the camera position lands at screen centre and scaled by the zoom, and draw the HUD afterwards in screen space, untouched by the camera.
- **Dead zone:** the camera only moves when the target leaves a box around screen centre (e.g. 160×120 px). Stops small movements from jiggling the view.
- **Look-ahead:** offset the target by velocity (platformers: 120–220 px in the facing direction; vertical look-ahead only when falling).
- **Smoothing:** frame-rate-independent lerp, `cam.x += (target - cam.x) * (1 - exp(-k * dt))` with k ≈ 5–10. Never smooth so much that the player leaves the screen.
- **Platformers:** move vertically only when the player lands on a new height (platform snapping), not on every jump.
- **Bounds:** clamp to the level edges so the view never shows outside the world.
- **Rooms:** lock the camera to a room and slide (250–400 ms ease) when the player crosses into the next.
- **Several targets** (local co-op, a boss): frame the bounding box of all targets with padding; zoom out up to a limit, then push players back or teleport the straggler.
- **Pixel art:** round the final camera offset to whole pixels at the game's internal resolution to avoid shimmering.

## 3. 3D camera recipe
- **Third-person chase:** a target point slightly above the character; the camera sits behind at a fixed distance and height, follows with damping, and turns with the right stick with sensible limits on pitch. Recentre behind the player after ~1.5 s with no stick input.
- **Wall avoidance:** raycast from the target to the desired camera position; if it hits, move the camera in front of the hit point. Fade or hide objects between camera and player instead if raycasts are too costly.
- **Top-down / isometric:** fixed angle, follow with damping, optional slight look-ahead; usually the most readable choice on a small screen.
- **Seeing through walls (top-down, isometric, fixed cameras):** the camera can't move round a wall, so the wall gives way. A round cutout in whatever stands between the camera and the player (soft-edged, about 1.5–3 m across at the player) suits single walls, pillars and trees. Inside a large building it shows only a couple of metres round the player, and players keep turning the camera to understand the room. There, fade or hide the whole wall facing the camera and the roof once the player is inside, and switch back on the way out. Which to use is a design choice: a tactics game needs the whole room in view, while horror or stealth may want the tight bubble.
- **Field of view:** 50–65° for third-person; a small FOV kick (+3–5°) on boosts reads as speed.
- **Reward held speed:** when the player holds top speed or a good line for 2–3 s, ease the camera back by
  10–20% and widen the FOV by 5–8° over about a second, and ease both back when they lose it. Together with
  heavier steering it says "flying" without a number on screen. Keep the change slow; under the game's reduced
  shake / flash setting, halve it.
- **Motion comfort:** avoid camera roll, constant bobbing and fast automatic spins; keep the horizon level.

## 4. Shake and effects
- Apply shake as an offset **after** following, from a decaying trauma value (see `game-feel`), and **skip it when the game's reduced shake / flash setting is on**.
- Zoom punches on big moments (+5–10% for 200 ms) are fine; keep them out of reduced shake too if they're sharp.

## 5. Verify
1. Play the hardest moving part of the game: can you always see what's coming? Never lose the player off screen?
2. Check at the game's logical resolution and in a window of another shape (the scaling layer letterboxes, the camera itself doesn't change).
3. Pause freezes the camera; Restart snaps it to the start (no slide from the old position).
4. All camera numbers in `TUNING.camera`.
5. Add a Changelog line to DESIGN.md, then run the project's checks and finish the change the way its rules say.

## In a web game (canvas and three.js)
- **Canvas 2D:** draw the world with `ctx.translate(W / 2 - cam.x * zoom, H / 2 - cam.y * zoom)` and `ctx.scale(zoom, zoom)` inside `save()`/`restore()`, then the HUD after `restore()`.
- **three.js:** budgets and scene setup are in [3d.md](../threejs-models/references/3d.md); wall avoidance uses a `Raycaster` from the target to the desired camera position.
