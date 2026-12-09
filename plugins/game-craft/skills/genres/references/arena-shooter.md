# Arena shooter

A starting point, not a rulebook: the game's own `DESIGN.md` and its references win.

*Halo, Quake Arena, Splitgate, Unreal Tournament.*

## Loop

Spot an enemy → strafe, slide or take cover → strip their shields and land the finishing shot → break off to recharge
or push → win the round or the score race → rematch.

## Fun

Challenge, Sensation, Fellowship (team play and versus).

## Controls

Left stick moves, right stick aims, right trigger fires, left trigger aims down sights or zooms, A jumps, B crouches
or slides, X reloads or interacts, Y swaps weapons, a bumper throws a grenade, clicking the right stick does a melee.
Mouse and keyboard need the same verbs with no extra steps; touch needs a fire button that also aims.
Players expect their own controller settings, not one look-speed slider: look speed across, up and down (a
share of across, about 0.75, at its default) and while zoomed, look acceleration (Off / Low / Normal / High), stick
dead zone and aim assist. Set every default to the tuned feel, so nothing changes until a player moves one, and keep a
single old look-speed setting as the across speed so saved settings carry over.

## v1

One small symmetric map, two weapons and one pickup, shields that recharge after a few seconds out of damage, bots
that fill empty slots, rounds or a score limit, a results screen and a one-press rematch.

## Stretch

More maps and weapons, grenades, online play, a power weapon that appears partway through a round, career stats,
an announcer.

## Skills that help

- **fps-viewmodel**: the arms and gun on screen, recoil, reload and the sights.
- **enemy-ai**: bots that see in front, hear gunfire, take cover and break off to recharge.
- **level-design**: lanes, high ground, sightlines and layout rules as tests.
- **game-feel**: firing, hit markers and the shield break.
- **online-netcode**: a host that runs the match and its bots while each player moves their own soldier.
- **lighting-pass**: an arena that reads well and stays cheap.

## Lessons

- **High ground needs at least three ways up per side** (a ramp, a climb or clamber, a bridge), or whoever holds it
  can't be challenged and rounds stall there.
- **Break long sightlines on high ground** with staggered head-high blocks rather than full walls: players keep
  moving between them, and no single spot covers a whole lane.
- **Mirror the map for team modes** and have the map builder refuse a plan that isn't symmetric, so neither side's
  start is better.
- **Test the layout rules in code** (sightlines, reachability, ways up, lane spread), as the `level-design` skill
  describes, so moving one block can't quietly break them.
- **A mode with respawns has no fixed spawn: score every spot each time.** When someone respawns, rate every spawn
  spot on the map (both teams share them) against where the enemies are right then: a spot an enemy can see, or with
  a live grenade by it, is out; an enemy within about 14 m costs more the closer they are, walls or not; near where
  the player just died or a spot used in the last few seconds costs a little; a teammate nearby adds a little. Pick
  at random among the best few so it can't be predicted. A team pinned at one end then spawns elsewhere, and there is
  no base to camp. Add 2–3 s of invulnerability that ends the moment the player shoots, swings or throws, and show it
  on the soldier.
- **Give a respawn mode its own map shape: a ring, not two bases.** Three lanes between two bases let whoever holds
  the middle watch a base's exits. A loop round an exposed centre, with many spots (about two per player) in several
  walled or roofed pockets that each have two ways out, keeps a safe spot available. Measured in a 4v4 with bots: on
  the ring map no respawn in a 40-kill match was in an enemy's sight, against about a third of them on a two-base
  map using the same scoring; with four enemies placed at random, a spot none could see or stood near existed over
  98 % of the time, against under 40 %. Test it as layout rules: no spot sees a spot in another pocket, no place on
  the map sees more than a quarter of the spots, and that safe-spot percentage.
- **Tell players their shield is gone by sound** as well as on the HUD: a quiet two-tone beep about three times a
  second until the recharge starts, so they know to break off without looking down.
- **Rebalance a weapon by time to kill.** When fire rate or magazine size changes, change damage per shot so the
  shots to kill and the time to kill stay where the design wants them.
- **Aim assist works toward the body's upright line, not one chest point.** A pull toward the chest drags a
  head-high aim back down, and players feel the game aiming for them. Clamp the aim's own height to the span from
  the stomach to the middle of the head and assist toward that point: the pull then only brings the aim sideways
  onto the body, and moves it up or down only when it is above the head or below the stomach.
- **Give every weapon its own aim-assist range, and let a weapon with none get no assist.** Friction, pull and
  bullet magnetism all stop at that weapon's range; a weapon that needs no help (a rocket weapon whose shots you lead, a
  scoped rifle when unscoped) gets 0. Look the range up with a default of none, never a default distance: a fallback
  range quietly gives assist to the next weapon added. Test that every weapon has an entry, and that assist is there
  just inside each range and gone just past it. Make the same range the one where the reticle turns red over an enemy,
  as Halo does, so players can see where help stops. Keep it well short of the map: a pistol assisted to 50 m (and red
  out to its full damage range) could be used across most of a 40–90 m map, and felt too long. Starting ranges from a
  Halo-paced 4v4: 10 m for a shotgun, 18 m for an SMG, 30 m for a pistol, 40 m for a burst rifle, 70 m for a scoped
  rifle.
- **Adding a respawn mode to a round-based game: check everything that is cleared when a round starts.** A respawn
  mode is usually one long round, so whatever was only cleared at the next round (weapons and grenades dropped by
  the dead, scorch marks, pings) now piles up for the whole match, and anything in the replicated state is sent
  in every frame. Give each such thing its own lifetime in a mode with respawns (about 30 s for a dropped weapon)
  and test that it goes, in that mode, without waiting for a round.
- **Size a map by run time, not by a reference map's measurements** (they are rarely published). Compare your walk
  speed with the reference game's run speed, then set the base-to-base run in seconds: a medium 4v4 arena in the
  Halo 2 mould came out at about 96 m of path, 13–14 s at a 7 m/s walk and about 10.5 s at a 9 m/s sprint. Sprint
  shortens the trip, so a map sized for a game without sprint feels small: grow it until the *sprint* time is what
  the reference's run time was. Grow only the distances. Doors, ramps, cover blocks and room sizes stay, because
  fights are walked, not sprinted. Fill the longer gaps with more cover at the old spacing, and grow the central
  blocker so it still hides one base from the other. Then re-run the spawn sightline tests: on a bigger map, a door
  near a spawn room's corner sees much farther, out to the far corners. A head-high wall in the yard outside each
  side door fixed it.
- **Start points on an open roof can't also be hidden.** With waist-high railings round a raised start terrace and
  ramps opening onto it, the starts were in sight from 20–30 % of the map, and no placement of them on the roof
  brought that under the 8 % a walled spawn met: lines come over the railings from anywhere higher, and through each
  ramp's gap from the far corners. If the design wants an open top, say so to whoever owns it, then keep only two
  rules for the starts (each base's starts out of sight of the other base, and the spawn rating sends respawns
  elsewhere while they are watched) and apply the watched-spot rule to the come-back spots alone. If the starts
  must be hidden, a head-high screen behind each opening does it; moving the start points doesn't.
- **Lowering a wall between two raised places: measure eye heights first.** Asked to make part of the wall round
  a raised middle "half height" so its top could shoot toward a base, lowering it to the middle's waist-high rail
  (1.1 m over a 3.5 m floor) put its top at 4.6 m, just under the eyes of a player on a 3 m base roof (4.62 m), and
  opened an 80 m line from one base's roof to the other's. Chest height (1.25 m, top 4.75 m) still let the middle
  shoot over it and kept the roofs apart. Before lowering cover that stands between two raised places, work out the
  eye height on each, keep the wall's top above both, and test the long line as well as the new low wall's height.
- **Show the map in match setup with every pickup labelled where it sits.** Draw the chosen map's floor plan as
  large as the space allows, and put a label with the gun's silhouette and name beside each pad. A separate list of
  "on this map" chips makes players match names to dots. Place each label above its pad, else below, right or left,
  never over another label, a pad or a start point, and test that on every map at the smallest and widest screen.
  Choose the map on a row of the settings list like every other option, not on a second row of map tiles: two ways
  to pick the same thing reads as two different settings.

## In a web game

Lock the pointer on the first click into the game, and release it on pause and in menus.

The mouse wheel switches weapons, but count a burst as one switch. A trackpad or free-spinning wheel sends dozens
of wheel events per flick, and with two weapons each extra switch undoes the last, so the weapon you end on is
random. Switch on the first event, then ignore wheel events until the wheel has been still for about 0.15 s.
Listen only while the pointer is locked, with `{ passive: false }` so `preventDefault()` stops the page
scrolling. Take the request every frame even while the player is dead or the round isn't live, and drop it then,
so a flick made while dead doesn't fire on respawn.
