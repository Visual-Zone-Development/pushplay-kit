---
name: game-feel
description: Make the game in this repo feel responsive and satisfying ("juice") — movement acceleration and friction, jump tuning, hit-stop, screen shake, particles, squash and stretch, easing, impact sounds and rumble — aimed at the game's fun targets and honouring reduced shake. Use for "it feels floaty / stiff / weak", "hits have no impact", "make it juicier", "polish the feel", or the polish milestone of a new game. For animation cycles use animate-asset (if present).
---

# Game feel

Follow the project's own rules first (its `AGENTS.md` or platform guide): they decide the APIs, the screen size, the checks and how to finish a change. Read the game's `DESIGN.md` first: feel serves its fun targets ([framework.md](../game-design/references/framework.md)). Calm and cozy wants soft easing and gentle sound, not shake.

## 1. Find the core verb and test it alone
Pick the one action the player does most (move, jump, shoot, place, swing). Run the game (or drive it with a short script that presses the inputs and captures the result, see the `playtest` skill, or ask the user to play and describe it) and do only that verb for 30 seconds in an empty space. Write down what's wrong in plain words: *slow to start*, *slides too long*, *jump floaty*, *shot feels like nothing happened*. Keep a recording of it, made with a fixed sequence of inputs you can replay: it is the *before* that section 4 compares against.

## 2. Responsiveness first (before any effects)
Every number below goes in `TUNING`.
- **Input to motion within one frame.** Read the input at the top of the frame and apply it the same frame. No easing on the start of a move unless the design wants weight.
- **Movement:** acceleration and deceleration as separate values; ground vs. air control; a top speed; turnaround faster than starting from rest. A move that starts out of a held state (a slide out of a sprint) still starts for about 0.35 s after the state is let go: on a keyboard the two keys are often one finger's (Shift and Ctrl), so the press lands just after the release, and without the grace the move only works on a controller.
- **Jumps (platformers):** coyote time ~100 ms, jump buffer ~100 ms, variable height (cut upward velocity on release), heavier gravity on the way down (×1.5–2), a capped fall speed.
- **Aiming and shooting:** fire on press, not release; slight aim assist or snap for stick aiming; muzzle flash and recoil on the same frame as the shot. A press made while a semi-automatic weapon or an ability is still cycling is kept for about 120 ms and fires the moment it's ready, like a jump buffer: without it, fast tapping drops shots and the weapon feels unresponsive. In a browser, read each mouse button from `mousedown` and `mouseup`, not `pointerdown` and `pointerup`: with one button already held (aim or zoom), pressing a second sends only a `pointermove`, so a shot fired while aiming is never seen. Test it with both buttons down.
- **Menus:** every move has a sound and a visible change within one frame.

## 3. Feedback layers, biggest on the biggest moments
Build a small helper set in the game's own code and use it everywhere:

| Layer | How | Typical values |
|---|---|---|
| Hit-stop | freeze gameplay `dt` (not the UI) for a few frames | 40–80 ms on a hit, 120–200 ms on a kill or boss hit |
| Screen shake | trauma value 0..1 that decays; offset = trauma² × max × noise | max 6–16 px; **skip when the game's reduced shake / flash setting is on** |
| Flash | white or colour overlay on the hit thing, not the whole screen | 1–3 frames; **skip full-screen flashes when reduced shake is on** |
| Particles | pooled array with a hard cap (≤ 300 alive), spawned at the point of contact and thrown along the hit's direction, not from the middle of the object or the screen | 6–20 per hit, 30–60 per explosion |
| Impact frame | inside the hit-stop, the whole picture drops to two tones (thresholded or inverted) with spiky lines radiating from where the hit is on screen, not from the screen's centre; step it between states, don't ease it, then let streak particles and shake carry the energy out | 1–3 frames, on finishers, parries and critical hits only: on every hit it stops meaning anything. It is a full-screen flash, so **skip it when reduced shake / flash is on**, and never fire it in quick succession |
| Squash and stretch | scale x/y by ±10–30% on jump, land, hit; ease back | 80–150 ms |
| Easing | `easeOutBack` for UI pops, `easeOutCubic` for movement, never linear for UI | 120–250 ms |
| Sound | every action; pitch ±5–10% random per play; rising pitch on combos | via the game's audio layer (its SFX bus), changing the playback rate for pitch |
| Rumble | controller rumble, with a strong and a weak motor strength and a duration, skipped where the controller has none (in a browser: the gamepad's vibration actuator, see the last section) | 60–200 ms; strong only on big events |
| Numbers and text | damage numbers, "+100", combo counter that pops | ≥ 24 px × the game's text-size setting |

Rules:
- One impact = several layers at once (stop + shake + flash + particles + sound). That's what makes it feel heavy.
- A big effect has **stages**: gather → release → travel → impact → aftermath. When it feels flat, find the missing
  stage before adding particles or glow. A quick player action starts at release (see `animate-asset`).
- Give it a **direction**: the target is pushed and the attacker bounces back
  a little, sparks and numbers travel in arcs.
- **Leave evidence** that outlasts the hit (a burn, a crack, debris, mist), pooled and capped, the oldest fading
  first, and never so dense that it hides a threat.
- **Reveals** (a chest, a prize, an unlock) earn their burst with tension: a wobble that speeds up, a squash, then
  the pop, a few frames of freeze, and the shake after it. Follow with one quick burst and a slow glow. Shorten or
  skip it when the player sees it often.
- Scale effects by importance: a pickup gets a sparkle and a chime; a boss kill gets everything.
- Reward a good state **held**, not only single events: after a few seconds of full speed, a clean line or a
  long combo, ease the camera back and widen the view (see `camera`), make the controls a little heavier and
  let the music swell. Ease it all back when the player loses it.
- **Where the clock is shared** (an online match, split screen, anything in which other players keep moving), hit-stop can't freeze the game. Hold only the poses the attacker sees (their own swing, the target's flinch) for the same 40–80 ms while the simulation runs on, or leave hit-stop out and stack the other layers: a hit marker, a hit sound, a flinch on the target, and a separate, bigger confirmation for a kill.
- Hit-stop, shake and particles all freeze while paused and reset on Restart.
- An effect reads its numbers from `TUNING` every frame instead of copying them when it spawns: each instance stores only what was rolled for it (a seed, fractions from 0 to 1), and sizes, times and colours are worked out in its update, which also runs on a frame of zero length. Then you can pause on the frame of the impact and tune the effect against a still picture.
- Keep 60 fps at the target's full resolution: no per-frame blur or glow passes that cost a full-screen draw, pre-rendered glow sprites, reused particle objects.

## 4. Check and tune
1. Play the verb again for 30 seconds and compare with your notes from step 1. Tune one number at a time; live-tune `TUNING` through a debug hook the game exposes.
2. Record the verb again with the same inputs as the *before* from step 1 and put the two side by side (two clips, or the frames around the impact in two rows). If the difference isn't obvious at a glance, players won't notice it either: the change is too small or on the wrong layer, so go back to section 3. Show the user the pair, not a description of it.
3. Turn **Reduced shake** on in Settings: the game must still read well, with no shake, no full-screen flashes and no strobing.
4. Add a Changelog line to DESIGN.md (tick the *Feel* items in Definition of done), then run the project's checks and finish the change the way its rules say.
5. Tell the user what to notice: "the jump should now feel snappy; the dash freezes for a beat on a hit".

## In a web game
- **Rumble:** `navigator.getGamepads()[i]?.vibrationActuator?.playEffect('dual-rumble', { duration, strongMagnitude, weakMagnitude })`, guarded because many browsers and pads have no actuator.
- **Canvas cost:** no `shadowBlur` in the frame loop; pre-render glow sprites at 2× for DPR 2.
- **Trying the verb:** the project's dev server, or a short headless-browser script (Playwright) that presses the inputs and screenshots the result; live-tune `TUNING` from the dev console.
- **Before and after:** the same script, run once on the code before the change and once after, recording a video of the page (Playwright's `recordVideo`) or a screenshot every frame or two across the impact. A shake or a flash is over in under 200 ms, so one screenshot taken "after the hit" usually misses it.
