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
- **Tell players their shield is gone by sound** as well as on the HUD: a quiet two-tone beep about three times a
  second until the recharge starts, so they know to break off without looking down.
- **Rebalance a weapon by time to kill.** When fire rate or magazine size changes, change damage per shot so the
  shots to kill and the time to kill stay where the design wants them.
- **Aim assist works toward the body's upright line, not one chest point.** A pull toward the chest drags a
  head-high aim back down, and players feel the game aiming for them. Clamp the aim's own height to the span from
  the stomach to the middle of the head and assist toward that point: the pull then only brings the aim sideways
  onto the body, and moves it up or down only when it is above the head or below the stomach.

## In a web game

Lock the pointer on the first click into the game, and release it on pause and in menus.
