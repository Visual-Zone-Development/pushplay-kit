# Camera fitness (a camera counts your moves)

A starting point, not a rulebook: the game's own `DESIGN.md` and its references win.

*Ring Fit Adventure, Fitness Boxing, Just Dance, Kinect Sports.*

## Loop

Copy a move shown on screen → the camera sees and counts each rep → a pop per rep and a reward for the set → the
next set, a longer streak, a harder effort.

## Fun

Sensation (moving, the pop of each counted rep), Challenge (finishing the set), Submission (a routine that feels
good to repeat), Fellowship when two play side by side.

## Controls

The body, read by body tracking on the device that films it (a webcam, or a phone propped up facing the player),
which gives points for the head, shoulders, hands, hips and feet. A rep counts when the body covers enough of the
move's range and comes back. Menus stay on a controller, keyboard, mouse or touch (a few raised-hand gestures can
help), and every set keeps a way to finish without the camera ("count it myself") for when tracking fails.

## v1

A handful of moves the camera reads well (squats, presses, jumping jacks); sets of a target count with short
rests; the move to copy shown by a guide figure; a big counter; and the player's own picture or tracked body with
a bar for the rep in progress (see Lessons). Tune the counting with recorded or simulated bodies first, then with
real people at living-room distance.

## Stretch

A body map of what was worked this week, workouts the player builds, two players side by side, rewards for
showing up rather than for speed, holds (plank, wall sit) timed in position.

## Skills that help

- **game-feel**: the pop when a rep lands, and nothing that punishes a slow rep.
- **game-ui**: a set screen readable from across the room.
- **accessibility-audit**: easier versions of each move, a seated way to play.

## Lessons

- **Show the rep in progress, and make the player the big thing on screen.** A counter that only changes when a
  rep lands leaves players unsure whether the camera sees them mid-move. Give each player a tall bar beside their
  picture that fills live from the tracker's 0–1 progress through the rep, marked where the rep starts to count
  and where it is clean, and turning to the success colour once it counts (for a hold: marked at the way in and
  the way out). Give the biggest panel to the player's own camera picture, mirrored, with the tracked bones over
  it, and shrink the demo figure to a side card with the move's name and cue. Seen in a camera workout game whose
  owner asked for exactly this after playing with a laptop webcam: the earlier screen gave most of the space to
  the demo figure and showed only a progress bar for the whole set.

## In a web game

Body tracking runs in the page (MediaPipe's pose landmarker, for example) with its model and WebAssembly bundled
with the game; frames never leave the device. `getUserMedia` needs a secure page (https or `localhost`). Stop the
camera's tracks in menus so its light goes out.
