---
name: fps-viewmodel
description: Build or fix the first-person view of a 3D game, in any engine - the arms and gun on screen, hands that stay on the grips, fingers that move, reload and throw animations (a gun's own reload with its moving parts, judged from held frames), aiming down sights, muzzle flash, and tracers. Use when hands float, clip or splay off a gun, the hands look frozen, a reload or grenade throw looks wrong or cheap, the sights block the view, the muzzle flash or tracers start in the wrong place or lag while strafing, or tracers look like streaks of wire. Not for third-person character animation (use animate-asset) or general juice (use game-feel).
---

# First-person viewmodel

Follow the project's own rules first (its `AGENTS.md` or platform guide): they decide the engine, the frame budget and the checks.

The viewmodel is everything drawn in your hands: arms, gloves, gun, muzzle
flash. It's the one thing on screen the whole game, so small errors read as
"cheap". Work from **data** (where things go on each gun) and **pure
functions** (how things move over time), and check every **variant** by eye.

## 1. Rig layout

```
camera
└─ viewmodel root   own render layer drawn after the world, depth cleared, one uniform scale, its own field of view
   └─ gun holder    sway, bob, recoil, reload and throw offsets go here
      └─ gun        the model, swapped per weapon
         └─ points  grip, fore, mag, sight, muzzle (named nodes, per gun, from a data table)
```

- Keep one **grips table**: per gun, the local position of each point, read off
  renders of the gun (front, side, top) rather than guessed. Optional per-gun
  fields: `hip` (where the gun sits unzoomed), `oneHand`, `twist`, `reloadTilt`.
- Arms are meshes with the **palm at their origin**, parented to `grip` (right)
  and `fore` (left), so the hands are on the gun by construction.

- **Give the viewmodel its own field of view.** Drawn at the world's, the gun
  shrinks and stretches toward the screen's edges as a player widens their
  view, and every sprint or hit kick pulls it about. Either draw the layer
  with a second camera at a fixed view, or keep one camera and scale the
  viewmodel root across and up, not in depth, by
  `tan(worldFov / 2) / tan(viewmodelFov / 2)` each frame: that draws exactly
  what the second camera would, and costs nothing. Write the ratio as a pure
  function and test it. Fix the view at the one the grips table was tuned in,
  so the default looks as it did, and narrow it by the same zoom as the
  world's, so aiming still magnifies the gun. Read the muzzle from the scaled
  rig (§ 5), so shots leave the gun that is drawn. (In a 3D arena shooter with
  a 65–110° setting, a point on the gun landed on the same pixel across at
  65°, 82° and 110°.)

## 2. Hands on the gun

Pinning the palm isn't enough: a baked arm pose made for one gun points the
forearm wrong on the next, and arms sweep across the view.

- **Aim each forearm every frame** from the palm back to an **elbow anchor**
  (a fixed point in camera space, low and outside the view). Rotate by the
  shortest arc from the mesh's own forearm axis to that direction. Measure
  that axis from the mesh (the centroid of its far vertices from the palm);
  mirror x if the importer changes handedness.
- Rigged arms do better: two-bone IK to the same targets (Babylon
  `BoneIKController`, three.js `CCDIKSolver`, Godot `SkeletonIK3D`).
- **Pistols:** hold one-handed (the left hand waits below the view and comes
  up only to reload or throw), unless the art is built for a two-hand grip.
- **Roll** the hand about the forearm, per gun, until the fingers wrap the
  grip. Tune it by eye with a debug override, then store it in the table.
- During a throw, swing the elbow anchor back and out, so the forearm points
  forward like a real overhand throw.

### Fingers

Frozen hands look cheap the moment they move. Give each glove its own finger bones and blend named poses:

- **A hand with finger bones:** if the arm mesh has none, graft a rigged hand (a CC0 first-person arms rig has
  about 20 bones a hand) onto the arm, skinned to its own bones.
- **Named poses as data:** a curl per finger joint for each pose, stored with the model as one-frame clips:
  `grip` and `trigger` for the right hand, and `fore`, `open` and `grab` for the left.
- **Blend by weight from the gun's state:**
  - the trigger finger squeezes for about 0.12 s after each shot;
  - on a reload the left hand runs `fore` → `open` → `grab` as it travels to the magazine (weights
    `(1-t)²`, `2t(1-t)`, `t²`);
  - a `flat` weight lays the palm open to shove a part home.
- **Average the quaternions** per bone, keeping them on one side of the sphere, then normalise.
- **At rest the blend must equal the old pose exactly** (test it), so nothing pops when it ships.
- **Judge fingers with the gloves drawn light grey** for the screenshots: a black glove on a black gun hides
  every finger.

## 3. Reload and throw as pure functions

Write the choreography without the engine: `reloadPose(t)` and
`throwPose(t)`, with `t` from 0 to 1, returning numbers (gun roll, pitch,
drop, side; how far the hand has moved to the mag; hand offset; whether a
grenade is held). The viewmodel turns them into transforms.

- **Reload beats:** tilt toward the camera, hand to the mag, mag out, new
  mag in with a shove, chamber or slap, settle. A **beats** table (`magOut`
  at 0.3, and so on) fires a sound as `t` crosses each one; put each beat
  where its motion starts, not after. Dipping the gun to hide the swap is
  fine for a quick shared reload, but a gun's own reload should keep the
  swap in view (below).
- **Throw:** grenade visible in the hand, cock back, release, follow-through,
  back to the gun. Spawn the hand's grenade in code; hide it on release.
- Fit the animation around the gameplay timing. If the projectile leaves on
  the button press, put the release in the first frames, and ask the owner
  before adding a wind-up delay, because that changes the gameplay.
- Scale the whole reload per gun (`reloadTilt`): a big roll that suits a
  rifle shows open fingers on a pistol.
- **Tests:** both poses rest (all zeros) at `t` = 0 and 1 and with no action;
  the beats fire once each, in order, across a frame-stepped run.

### A gun's own reload, as key-pose tracks

For a hero reload (a power weapon, or every gun once they're built with moving parts), write the pose as
**tracks of `[t, value]` keys** over the reload's 0 to 1, eased between keys (smoothstep) and held at the ends:

- the gun's yaw, pitch, roll, drop, side and push;
- the left hand's travel to the part, where on the part it holds, its turn there, a twist about the gun's
  long axis, an open palm and extra moves;
- each moving node's offset and turn in the gun's own axes, plus a stepped `show` track;
- the beats.

Because it's normalised, the clip stretches to the gun's reload time, and the springs, sway and bob stay on top.
**The hand holds what it moves:** its offset is the held part's own offset plus its extra moves, so it can't
drift off the part.

What took a rocket weapon's reload from 3 to 8 out of 10, each one a critic's fault first:

- **Keep the whole swap in view.** A swap that happens below the screen reads as cheap. Tip the gun so the
  worked end sits low and right of centre, never over the crosshair, and hold the spent part up a beat
  before it drops.
- **The part the hand works must face the camera.** A latch on the gun's far side can't be seen. Put a
  control on the near end, such as a twist handle the hand turns with it.
- **Unwind the gun's turns together.** If pitch returns before yaw, the gun stands upright halfway through.
- **No lunge at the end.** The push toward the screen reaches zero before the gun's final rise ends.
- **A shove reads as a shove:** an open palm, the gun kicking forward, then a small bounce of the hand.
- **Show what changed:** rounds visible in the gun leave as they're fired and come back with the fresh
  magazine.
- **Check each turn's sign on screen** after the first change: mirrored axes make a sign easy to get backwards.

Judge it from a **strip**: the reload held still at about 10 points, plus one at each beat, one frame each,
scored by a critic who didn't write it (the `model-asset` skill's critic). Fix the worst fault and score
again. At 8 with only small notes left, stop and let the owner judge the timing in play, because stills
can't show it. Tests: the clip starts and ends at rest, the beats are in order and each has a sound, and
every node the clip moves exists in the model.

## 4. Aiming down sights

Line up the **centre of the optic's window** with the eye (not the top of the
rail) at a comfortable distance, and screenshot every gun zoomed. If an optic
is a solid model, or the gun body still fills the view, do it Halo's way:
drop the gun and hide it past a zoom threshold, and draw the zoomed reticle
on the HUD.

## 5. Muzzle flash, shots and tracers

- **Parent your own muzzle flash to the muzzle point**, so it moves with the
  gun and inherits the viewmodel's scale. Size it in viewmodel units. Before
  disposing a gun on a weapon swap, detach pooled effects from its points.
- **Shots start at this frame's muzzle.** In most engines the camera's
  transform updates when the frame is drawn, so a world position read during
  the update is a frame old, and it trails behind while you strafe or turn.
  Take the muzzle's offset in camera space and apply it to the current eye
  position and aim.
- **Tracers are short bolts**, about 2–3 m long, that fly along the shot at
  speed, not a line drawn along the whole path. Pool them; one new mesh and
  material per shot causes hitches. Fade a bolt out within about 1.5 m of the
  camera, so shots at the player don't smear across the screen.
- Other players' tracers start at their gun (low and to the side of their
  eyes), not at their head. A projectile gun (one that fires rockets or grenades)
  draws no tracer: its shot is the projectile, plus a flash and backblast.
- **A projectile you fire appears under a metre from the camera**, so its
  additive flame and glow fill the screen for the first frames as a white
  blob. Fade them in with distance from the camera, from nothing at about
  1.5 m to full at about 4 m. Keep your own launch smoke small and drifting
  up, out of the aim line; the big backblast is for others' view of you.

## 6. Check every variant

Add a debug hook that can override the viewmodel's inputs (zoom, reload `t`,
throw `t`, speed), freeze the simulation, hide the HUD and slow effects. Then
capture a **pose sheet**: every gun at hip and zoomed, reload start, mid and
end, throw cocked and released. Look at each frame, and zoom in on the hands.
A debug hook that holds the reload at a chosen `t`, and a live table of the
clip's keys, let a key change show in the held frame without a restart.

Tune hand and gun positions with a live inspector behind the debug flag: a function that places the gun for a given yaw, pitch and distance, and a switch that hides the arms, so a number changes without a reload. Keep the table the third-person model uses too, so the two views can't drift apart.

Where a position can be computed two ways, compare them in code (for
example, the predicted muzzle against the rendered muzzle node). A check that
covers one gun of five covers one-fifth of the change.

Run the project's checks and finish the change the way its rules say.
