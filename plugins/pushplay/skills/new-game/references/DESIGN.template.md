# <Game Name>: design brief

> One-line pitch: what you do and why it's fun.

*Status: draft / approved / shipped · Version: 1.0.0*

## Kickoff
Answers from the kickoff interview ([kickoff.md](kickoff.md)). Mark anything you decided yourself as *(assumed)*.

| Topic | Answer |
|---|---|
| Concept / genre | |
| 2D or 3D | |
| Art style | |
| Players | <solo / local 2–4 / online 2–N / party with phones> |
| Devices | <Deck and PC (1280×800) / phone portrait 720×1280 / phone landscape 1280×720 / any; which labels it earns: Plays on (Phone, Tablet, TV, PC & handheld) and Plays with (Controller, Keyboard & mouse, Touch, Phones as controllers, Motion)> |
| Feel | |
| Camera / view | |
| Session and structure | |
| Like which game? | |
| Audience and difficulty | |
| Assets | |
| Sound and music | |
| Progression | |
| Menus | <a template (console / marquee / storybook / party / cinematic / zen), or our own started from one; and why> |

## Fun targets
- **Primary:** <kind of fun>. <How the game delivers it, in one line.>
- **Secondary:** <kind of fun>. <How.>

See framework.md (in the `game-design` skill's `references/`). Each target must map to a mechanic or feedback below.

## Core loop
- **Moment-to-moment (seconds):** <verb> → <challenge> → <reward> → <growth>
- **Round (minutes):** …
- **Meta (across sessions):** …

### The choice the player keeps making
<The decision the core loop asks for again and again, where neither answer is always right: "shoot now, or hold for a stronger shot and risk being hit?" A game built on feel, rhythm or calm may not need one: say so here.>

### Main mechanics
One row for each mechanic the loop depends on, three or so.

| Mechanic | Build first | Trap | Test question |
|---|---|---|---|
| | <the smallest version that can be played> | <what would be built too early, or how it goes wrong> | <what a player does if it works, answered by watching them> |

## The 8 formal elements
| Element | This game |
|---|---|
| Players | |
| Objectives | |
| Procedures | |
| Rules | |
| Resources | |
| Conflict | |
| Boundaries | |
| Outcome | |

## Controls
Keyboard, mouse and touch equivalents come from `input.js` (see the controls table in the `pushplay-rules` skill); list the game's actions by `input` button.

| Input | Action |
|---|---|
| Left stick / d-pad (`x`, `y`) | |
| `a` | |
| `b` | <gameplay action, or "back" in menus only> |
| `x` / `y` | |
| `lb` / `rb` | |
| `lt` / `rt` | |
| Right stick (`aimX`, `aimY`) | |
| `menu` (Start / Esc / on-screen button) | Pause |

- **Inputs** (`pushplay.json` → `inputs`): <which of gamepad, keyboard, mouse, touch, phones, motion suit this game, and why any are left out. What does the title screen say?>
- **Touch scheme** (phone games, [phone.md](../../pushplay-runtime/references/phone.md)): <virtual stick + buttons via `touch.js` / tap-to-move / swipe / drag; one-handed or two; what each touch verb is on a controller>
- **Players:** <1 / 2–4 local via `input.pads[i]`, join by press>

## Inspirations
| Game | Borrow | Why it's fun (the feeling, not the feature) | Change / avoid |
|---|---|---|---|
| | | | |

## Art direction
- **Style:** <a sheet from the `art-styles` skill, a variant of one, or the game's own>
- **Palette:** `#……` background, `#……` hero, `#……` accent, `#……` danger, `#……` text
- **Font:** <bundled font for art, and in-game>
- **Menus:** <template, or our own (ejected from which); theme tokens if not the template's: logo, radius, panel, texture, focus>
- **Rendering:** 2D canvas / three.js (`--vite`)
- **Online:** no / yes: host runs the game, `net.js` syncs it ([multiplayer.md](../../pushplay-runtime/references/multiplayer.md))
- **Assets:** procedural / user-supplied (`assets/`, credits in `assets/CREDITS.md`) / CC0
- **Cover idea:** …
- **Hero idea:** …

## Audio
- **SFX:** …
- **Music:** …

## Scope
**v1 must-haves**
- …

**Stretch**
- …

## Definition of done
Tailored from [complete-game.md](complete-game.md). Keep the fixed items; add the game's own under *Play* and *Feel*.

**Play**
- [ ] Onboarding by doing (prompts from `input.label`), clear goal, ending or score to beat, difficulty curve, fair failure, retry in one press, progression or variety
- [ ] <game-specific>

**Feel**
- [ ] Feedback for every action; juice on the big moments; rumble where available
- [ ] <game-specific>

**Audio**
- [ ] SFX and music through `audio.js`, following the Settings sliders; unlocks on first input

**Screens and flow**
- [ ] Title (start + pause hints via `input.label`, best score), pause on `menu` with Resume / Restart / Settings / Quit to title, game over with one-press retry
- [ ] Auto-pause via `input.onPause`; no F10 / Start+Select / held-Esc binding; no quit of its own
- [ ] Every menu on `menu.js`, works with every input `inputs` lists
- [ ] Settings via `settings.js` from title and pause: master / music / SFX, reduced shake, text size <+ game items>
- [ ] Saves via `save.js` under `<id>-save-v1`, saved on pause and `onPause`
- [ ] Cursor hidden only during gameplay; `state.screen` + `window.__game` exposed

**Accessibility**
- [ ] Colorblind-safe, no mashing, reduced shake honoured, text ≥ 24px scaled by `textScale`, no hard-coded button names

**Scaling and inputs**
- [ ] `fitCanvas` (letterbox colour, DPR ≤ 2, integer for pixel art); right at 1280×800, 1920×1200 / 2560×1600 at DPR 2, 1920×1080, small windows
- [ ] Manifest `tags` + `inputs` correct; verification matrix done (each listed input alone, DPR 2)
- [ ] Phone games only: manifest `phone.orientation`; HUD and tap targets inside `fit.safe` and out of the thumb zones; text ≥ 32px; on-screen controls hidden with a controller; `visibilitychange` pauses; phone pass green

**Under the hood**
- [ ] `TUNING`, rules apart from drawing (bigger games), clamped `dt`, `?debug` overlay, runtime files unedited, 60fps, no `tools/` / `mockups/` / `*.py` shipped, `pushplay check` green

## Open questions / assumptions
- …

## Changelog
- 1.0.0: First version.
