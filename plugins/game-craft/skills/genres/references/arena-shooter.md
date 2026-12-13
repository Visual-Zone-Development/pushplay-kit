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
- **A mode with respawns has no fixed spawn: score every spot each time.** Rate every spawn spot against where the
  enemies are right then: one an enemy can see is out, nearby enemies cost more the closer they are, and pick at
  random among the best few so it can't be predicted. Add 2–3 s of invulnerability that ends the moment the player
  attacks.
- **Give a respawn mode a ring, not two bases.** Whoever holds the middle of three lanes between two bases watches a
  base's exits. A loop round an exposed centre, with spawn spots in several walled pockets that each have two ways
  out, keeps a safe spot free. Test it as layout rules: no spot sees a spot in another pocket, and no place on the
  map sees more than a quarter of the spots.
- **Tell players their shield is gone by sound** as well as on the HUD, so they know to break off without looking
  down.
- **Rebalance a weapon by time to kill.** When fire rate or magazine size changes, change damage per shot so the
  shots to kill and the time to kill stay where the design wants them.
- **Aim assist works toward the body's upright line, not one chest point.** A pull toward the chest drags a
  head-high aim back down. Clamp the aim's own height to the span from the stomach to the middle of the head and
  assist toward that point, so the pull only brings the aim sideways onto the body.
- **Give every weapon its own aim-assist range, defaulting to none.** A fallback range quietly gives assist to the
  next weapon added. Test that every weapon has an entry and that assist stops just past it, and keep ranges well
  short of the map's long lines (about 30 m for a pistol on a 40–90 m map).
- **Adding a respawn mode to a round-based game: check everything that is cleared when a round starts.** A respawn
  mode is one long round, so dropped weapons, scorch marks and pings pile up for the whole match. Give each its own
  lifetime in that mode and test that it goes.
- **Size a map by run time, not by a reference map's measurements.** Set the base-to-base run in seconds from the
  reference game's run speed. Sprint shortens the trip, so grow the distances until the *sprint* time matches, but
  keep doors, ramps, cover and rooms at their size, and re-run the spawn sightline tests afterwards.
- **Cover between two raised places: measure eye heights first.** Lowering a wall can put its top just under the
  eyes of a player on a higher roof and open a long line across the map. Keep the top above the eye height on both
  sides, and test the long line. Start points on an open roof can't be hidden from higher ground; a head-high screen
  behind each opening hides them, moving the points doesn't.

## In a web game

Lock the pointer on the first click into the game, and release it on pause and in menus.

The mouse wheel switches weapons, but count a burst as one switch. A trackpad or free-spinning wheel sends dozens
of wheel events per flick, and with two weapons each extra switch undoes the last, so the weapon you end on is
random. Switch on the first event, then ignore wheel events until the wheel has been still for about 0.15 s.
Listen only while the pointer is locked, with `{ passive: false }` so `preventDefault()` stops the page
scrolling. Take the request every frame even while the player is dead or the round isn't live, and drop it then,
so a flick made while dead doesn't fire on respawn.
