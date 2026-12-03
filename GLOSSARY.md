# Glossary

Domain vocabulary for the PushPlay build kit and its skills. This is a single-context repo: one glossary, one `docs/adr/`. Use these terms in issues, tests, docs and code, and avoid the listed synonyms. Terms are added when they are settled; this file starts with phones as controllers (ADR 0001, ADR 0002).

## Phones as controllers

**Controller layout**
What a phone shows when it is a controller: a screen of controls that sends input to the game. Either a *shared layout* or a *custom phone screen*. Avoid: "skin", "template" (a starter file is a template; a layout is not copied).

**Controls settings**
What a game may change about a shared layout without making its own: which layout, `labels`, `hide`, `pause`, the layout's own fields (`prompt`, `choices`, `card`, `picked`, `vertical`, `spring`, `speed`, `btn`, `cfg`) and `theme`. Set from the game with `party.controls(settings, id?)` or `phones.controls(...)`; they reach the phone as `public.controls` and `mine.controls`, the player's own winning. Avoid: "config", "options".

**Custom phone screen**
A game's own `controller.html`: one file, everything inline, for what no shared layout does (a hand of cards, a drawing pad, a typed answer). A party game uses either shared layouts or a custom phone screen, never both. Avoid: "custom controller" for a shared layout with settings changed.

**Direct link**
A WebRTC data channel between a phone's join page and the game, opened through the relay where both can, that carries the phone's input (only input) faster than the relay. The relay copy always goes too; the first to arrive wins. `party.players[i].link` is `'direct'` or `'relay'`. Avoid: "P2P mode", "LAN mode" (it also works across networks with STUN).

**Join page**
The page a phone opens from the QR code or the address and room code (`/j/<CODE>` on the relay). It joins the room and runs the controller layout in a sandboxed frame with no network. Avoid: "lobby" (the lobby is the TV's screen).

**Knock**
A sharp fingertip tap on the phone's edge, read from its motion sensors, that a shared layout with `knocks` on turns into one press of a button (by default LT/RT on `twin` and `gamepad`, LB/RB elsewhere). A press only, never held. Avoid: "side tap" in code, "squeeze" (phones can't sense one).

**Party game**
A game that runs on the machine plugged into a TV while everyone plays from a phone or a plugged-in controller (`--party`, `"party": true`, `party.js`). Avoid: "TV game", "Jackbox game".

**Phone pad**
A phone acting as one more controller in a game that isn't a party game, through `phone-pads.js`: it is a pad in `input.pads`, read like a plugged-in controller. Avoid: "virtual gamepad" (that is the browser automation used in tests), "remote".

**Press count**
How a layout sends presses: a running count per button (`c: { a: 3 }`), so a press that went down and up between two messages still reads as one frame of `pressed`, and none is counted twice. Avoid: "event", "tap message".

**Room code**
The four letters (no I or O) a phone types on the join page to reach a game. The QR code holds the same room in a link. Avoid: "PIN", "party code".

**Shared layout**
One of the kit's controller layouts (`classic`, `pad`, `twin`, `gamepad`, `dpad`, `tap`, `swipe`, `slider`, `trackpad`, `choices`, `motion`, `camera`) in `controller-layouts.js`. A runtime file: the same in every game on a kit version, kept current by `update-runtime`, never edited or forked in a game. Avoid: "stock pad", "default controller".

## Devices

**Device hint**
What the launcher and the mobile app tell a game about the device it runs on, before its scripts run: `window.<slug>.device = { kind, performance }`. Absent outside them and in older versions of them; absent means normal performance. Avoid: "device profile", "capabilities".

**Graphics quality**
The setting `settings.data.quality` (`low`, `medium` or `high`), shown in Settings as Graphics. Its default follows the device hint; what the player picks is saved and always wins. Avoid: "detail level", "preset".

**Low-performance device**
A device whose hint says `performance: 'low'`: every TV, and any device where this game was measured slow. The runtime files render one device pixel per CSS pixel there and start the graphics quality on `low`. Avoid: "TV mode" (it isn't only TVs), "weak device".

## Labels

**Plays on**
The list of screens a game plays on: Phone, Tablet, TV, PC & handheld. Worked out from the manifest and the check's passes, never typed in. Avoid: "Handheld & controller", "Desktop", "Party" as labels (the old single list, which mixed screens with controls).

**Plays with**
The list of controls a game is played with: Controller, Keyboard & mouse, Touch, Phones as controllers, Motion. Earned the same way. A game plays on a device when its Plays on has the device's screen and its Plays with has one of the controls the device has. A TV remote is not one of them. A game picks the controls that suit it: a motion game may be played with phones alone, lists `"inputs": ["phones", "motion"]`, and still plays on a TV, a tablet or the launcher, which can all host phones. `inputs` names ways to play; Plays with is the label a player sees. Avoid: "inputs" (that is the manifest field the labels are partly worked out from).

**TV label**
The Plays on label for a TV. Earned in the TV pass, never typed into the manifest. Avoid: "TV support", "TV mode".

## The check

**Earned pass**
A pass of the check whose result decides a label and nothing else: failing it never fails the check or the build. The TV pass is the only one. Every other pass is required. Avoid: "optional pass" (it always runs), "soft fail".

**Slow-session rule**
The mobile app's line for a game running slowly on a TV: under 24 frames a second on average over 30 seconds of play, after the first 20 seconds. The TV pass applies the same frame rate to its own, shorter play, for 2D games only. Avoid: "frame budget", "performance target" (it promises no frame rate).

**TV pass**
The earned pass that decides the TV label, run for every web build that has passed the rest of the check: at 960×540 CSS px and 2×, with the device hint saying TV. Its result is `pass`, `fail` or `skipped`, written to the release index as `passes.tv`; an index with no `passes.tv` reads as skipped. Its frame-rate condition is report-only for a game that draws with WebGL: measured and printed, not judged, because the build server draws WebGL with a software renderer. Avoid: "TV check" (it is one pass of the check), "TV certification".
