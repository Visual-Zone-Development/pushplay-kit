# Rhythm

A starting point, not a rulebook: the game's own `DESIGN.md` and its references win.

*Rhythm Heaven, Crypt of the NecroDancer, Beat Saber.*

## Loop

Hear the beat → input on time → rated feedback (Perfect / Good / Miss) → the combo builds → the song ends with a
grade.

## Fun

Sensation, Challenge, Submission (flow).

## Controls

A/B/X/Y or d-pad directions as lanes. Keep it to at most 4 inputs on a small screen.

## v1

A generated or bundled track with a known BPM, hit timing taken from the audio clock (never from frame time), an
input latency calibration screen, 2–3 songs.

## Stretch

Difficulty charts per song, a visual theme per song, mid-song tempo changes.

## Skills that help

- **game-audio**: the music, and hit sounds that never drift from it.
- **game-feel**: the verdict on every hit.
- **accessibility-audit**: visual cues for every audio cue, and latency calibration.

## Lessons

None yet.

## In a web game

Time hits from `AudioContext.currentTime`, never from `requestAnimationFrame` timestamps.
