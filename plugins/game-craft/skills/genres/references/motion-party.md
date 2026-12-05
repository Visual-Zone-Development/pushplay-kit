# Motion party (phone as the controller)

A starting point, not a rulebook: the game's own `DESIGN.md` and its references win.

*Wii Sports, WarioWare: Smooth Moves, motion bowling and batting games.*

## Loop

A cue on the shared screen (a pitch, a beat, a corner, the pins) → a physical motion with the phone → an instant
verdict with juice → the next try or the next player.

## Fun

Sensation, Fellowship (everyone watches the swing), Challenge (timing, the hook).

## Controls

The phone's motion sensors: tilt (tray, lean), a steering wheel, swings, flicks, shakes, grip-and-release, plus
one big phone button. Gravity-based inputs and timed events work; **pointing at the screen doesn't**. It needs a
way for phones to join the game on the big screen, which the project's platform has to provide. Add stick,
keyboard, mouse and touch stand-ins where the game still makes sense with them (a stick tilts, a button swings),
and leave them out where the fun is the motion itself.

## v1

3–6 short stations or one sport with turns; calibration in each countdown; on the shared screen, each phone's
status (joined, calibrated, lost) and a meter showing how hard the last motion was; best scores per player. Tune
with fake sensors, then real phones.

## Stretch

Per-player timing calibration, a sensor test screen that shows each phone's live readings, tournaments across
stations.

## Skills that help

- **local-multiplayer**: turns, slots and players dropping out.
- **game-feel**: the verdict after every motion.
- **accessibility-audit**: a seated or one-handed way to play.

## Lessons

None yet.

## In a web game

Browsers only give motion data to an https page, and iOS asks the player's permission from a tap first.
