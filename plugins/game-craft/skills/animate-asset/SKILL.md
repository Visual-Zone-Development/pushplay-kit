---
name: animate-asset
description: Make motion in a game look natural, readable and consistent, in any engine or language, for character and creature cycles (walk, run, jump, attack, hit, death, idle), vehicles, projectiles, effects, pickups and UI, in any rendering style (sprite frames, procedural poses, skeletal rigs, tweens) and fitted to the game's own physics and rules. Use for "the run looks robotic", "the jump feels floaty", "attacks have no weight", "everything bobs in sync", "add a death animation", or animation consistency across a game. A canvas 2D game also loads canvas2d-assets, a three.js game with code-built models threejs-models.
---

# Animate an asset

Follow the project's own rules first (its `AGENTS.md` or platform guide): they decide the APIs, the screen size, the checks and how to finish a change. `<skill-dir>` is the folder this file is in.

Motion has two jobs: **feel good** (weight, snap, personality) and **tell the truth about the game**
(where things are, when an attack will land, how fast something moves). The second job comes from the
game's physics and rules, which differ in every game, so start there.

## 0. Read the game first

- `DESIGN.md`: the core verb, the physics (gravity, speeds, acceleration, friction, knockback), the camera,
  and the fairness rules (telegraph times, invulnerability windows, hitboxes). **Animation serves these.**
- `STYLE.md` → *Animation*: timing tokens (frame rates, cycle lengths, wind-up/recovery, squash amounts, eases).
  Match them; if this asset needs something new, add a rule for its whole class.
- How the game animates now: sprite frames, tweens, procedural poses, a skeletal rig, the engine's animation
  player or state machine. Extend that; don't add a second animation system.

## 1. Fit the motion to the physics

| Game motion | The animation must… |
|---|---|
| Ground movement | advance the stride at the speed the body actually moves (cycles/s ≈ speed ÷ 2 × step length): no foot sliding |
| Jumps and falls | follow the real arc: no crouch before a jump the player presses (an enemy or a cutscene can have one), stretch going up, hang near the apex, stretch falling, squash on landing scaled by fall speed |
| Acceleration / turning | lean into acceleration, skid or lean on turns; vehicles roll and pitch with their suspension |
| Enemy attacks and hazards | make the wind-up at least as long as the telegraph the rules give the player; the active frames match the hitbox's live time |
| Knockback and hits | recoil in the direction of the force, scaled by it; flash for the invulnerability window |
| Projectiles | orient along velocity; trail or stretch with speed |
| Floating / flying / swimming | slower, overlapping drift instead of steps; bank into turns |
| Turn-based / puzzle | snappy tweens with clear ends (ease-out, small overshoot); never block input on decoration |

If animation and simulation disagree, change the animation (or ask), not the physics, unless the user wants the feel changed.

## 2. Principles (what "natural" means)

1. **Anticipation**: a small opposite move before a big one (crouch before a jump, wind-up before a swing).
   It suits enemies, cutscenes and moves whose delay is part of the rules (a charged or heavy attack). **An action the
   player expects at once skips it**: within a frame of the press, snap to the drawn-back pose where the strike begins,
   a clear change of silhouette. Playing the whole clip faster instead loses the weight and still feels late.
2. **Timing**: fast actions, slower preparation and recovery. With a wind-up, strike ≈ 10–15 % of an attack, wind-up ≈ 35–45 %.
3. **Squash and stretch** (cartoon and 2D especially): keep volume; stretch along motion, squash on impact.
4. **Follow-through and overlap**: things attached to the body (hair, capes, tails, antennae, weapons) lag and
   settle; arms lag legs; the action overshoots and settles back.
5. **Easing**: almost nothing moves linearly; ease in/out, ease-out for snappy actions, overshoot for playful ones.
6. **Arcs**: limbs and thrown things travel in arcs, not straight lines.
7. **Weight**: heavy things accelerate slowly, bob deeper, take longer to stop; light things are quick and bouncy.
8. **Secondary action**: breathing, blinking, idle fidgets, dust on landing, sparks on hits.
9. **Variation**: desync crowds (per-instance phase and speed ±5–10 %), vary idle fidgets.
10. **Readability at play size**: exaggerate poses; one clear key pose per action (the "contact" or "strike" frame).
11. **Blending**: actions ease into each other; never snap from one cycle to another mid-stride. The exception is the
    player's instant action (principle 1).

## 3. Workflow

1. **Name the problem precisely** with the user ("feet slide", "landing has no impact") or from captures.
2. **Capture before changing anything**, the way model-asset's *Render and compare* says: a **strip of 6–12
   frames evenly spaced across one cycle**, the asset alone on a neutral background at play size and enlarged by
   a whole number, plus the motion **in the running game** at its real speed and camera. Take the strip from a
   viewer scene, the engine's frame capture or headless render, or the art tool's sheet export; otherwise ask
   the user for a short recording or screenshots at named moments. Watch it live too: a strip shows poses, only
   real time shows timing.
3. **Decide where the fix lives**: one asset's timing (its own data), a whole class (shared curves or timing tokens),
   or a new action (new frames/curve, documented in STYLE.md).
4. **Change one thing, re-capture the same strip, compare** frame by frame. Keep the before strip for the user.
5. **Check transitions** (idle → move → act → move) and **check fairness**: wind-ups still match telegraphs, hitboxes
   still match the visible strike. Where the tool can measure, **check by numbers** too: a planted foot does not
   travel (for a walk on the spot, it moves back at exactly the speed the game moves the character), nothing
   dips below the floor, and the last frame of a loop equals the first.
6. **Performance**: animation runs every frame for every instance; no allocations in the per-frame path, cap particle
   effects, and prefer shared curves over per-instance work.
7. **Update STYLE.md** (timing table, rules) and the DESIGN.md changelog.
8. Run the project's checks and finish the change the way its rules say.

## 4. Recipes

| Problem | Fix |
|---|---|
| Robotic walk | hip sway and bob twice per step, shoulders counter-rotate hips, arms lag legs, knees fold on the forward swing |
| Feet slide / moonwalk | tie stride rate to actual velocity; stop the cycle (ease to idle) when velocity is ~0 |
| Many legs, or ground that isn't flat (spiders, insects, mechs, quadrupeds) | step procedurally instead of playing a cycle: each foot stays planted on the ground until it is more than a step's length (about 0.5–1 leg length) from a rest point carried ahead of the body, then lifts and swings in an arc to the ground below a spot a little ahead of that point, so it is not left behind again at once; a leg may lift only when its neighbours are planted (alternate two groups, three and three for six legs, diagonal pairs for four); the body's height and tilt come from the average of the planted feet, so it climbs and leans without keys |
| Procedural motion looks robotic | break the rhythm: ±10–20 % random on each step's timing and length, and an occasional short pause; perfectly regular steps read as a machine |
| Sway looks like a metronome or a spring | drive it from a damped spring pushed by the body's own acceleration, not a sine; keep the damping high enough that it settles in one or two swings, and let it sway most while moving and settle when still |
| Feet float or sink on a slope or at an edge (a rigged 3D body) | plant them after the clip: move each foot by (the floor under it − the flat ground the clip assumed), bend the leg to it with two-bone IK, tilt the foot to the slope, and drop the pelvis only as far as the lower leg needs. Read the floor from the same collision the rules use, and expect the gap to be large: a body the rules stand at the highest floor under its footprint hovers radius × slope above a ramp's middle (0.46 m at one ankle on a 1:2 ramp with a 0.38 m radius). Ease **the floor's height under each foot**, not the foot's offset from the body: the offset changes as fast as the body climbs, so easing it makes a planted foot trail the ramp (about 12 cm at 1.75 m/s with a 70 ms ease), while the floor under a planted foot doesn't move. Run it before any upper-body aim or hand IK, since the pelvis moves the shoulders; leave a foot alone over a drop-off; skip it on flat ground, far away and on weak GPUs |
| Floaty jump | a stronger stretch at take-off, squash on landing, shorter apex hang, dust puff; match gravity (don't fake the arc) |
| Attack feels weak | longer wind-up (enemies and heavy attacks only), a more extreme first pose, faster strike with an ease-out, a 2–4 frame hold on impact, screen shake/hit-stop (honour reduced shake) |
| Player's attack or jump feels late | cut the wind-up frames (even 5–6 frames, under 0.2 s, are felt); keep the strike and follow-through at full length |
| Weapon swing has no trail, or a stiff one | sweep a strip along the path of the tip, reaching most of the way to the grip; fade the tail to nothing; scroll a mask over a streak texture so it flows with the swing |
| Lightning or energy looks flat | a jagged line, thick at the bends and thin between; under it a wide faint glow and a narrower bright one; a sharp near-white core on top. Swap 3–4 versions every couple of frames, brightest first, then thin it and break it apart; about 0.25 s for a strike. With reduced flash on, hold one version and fade it |
| Heavy thing feels light | slower acceleration, deeper bob, delayed settle, bigger impact effects |
| Everything moves in sync | per-instance phase/seed, ±5–10 % speed variation |
| Snapping between actions | blend weights or cross-fade frames over ~0.1 s; don't reset cycle phase on state change |
| Stiff cloth / hair | attach it to a lagging element (spring or delayed follow) that trails velocity |
| A character blinks out, or flashes up at the middle of the map, for a frame | something left its root at the world origin for that frame. The usual cause: code that stands the rig at the origin in its rest pose to measure a hand or socket (to seat a new weapon or prop) and doesn't put it back, so every weapon change or respawn draws one frame there. Save the root's position and turn before measuring and restore them in the same call; test that a weapon change leaves the root where it was. To find it, log each frame where the drawn root is against where the game state puts the character: a frame at (0, 0, 0) is the tell |
| Deaths pop out | finish the motion (fall, impact, settle), then fade or sink before removing |

## In a web game

- Canvas 2D: the **canvas2d-assets** skill (eased keyframes, springs, squash, sprite clips). three.js models
  built in code: the **threejs-models** skill (its rig).
- Frame strips: `node <skill-dir>/../model-asset/scripts/shot.mjs <game-dir> <scratch> "gallery.html?asset=<id>&anim=run&frames=8|run.png"`
  renders the gallery or viewer page with `frames=<n>` (one cycle laid out as a strip); for the game itself take
  several shots at different `wait=<ms>` offsets. Watch it live in the project's dev server too.
