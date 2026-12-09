# Kickoff interview

The questions to settle before building a **new** game. Ask them in plain language, a few at a time (with a question tool if you have one, otherwise in chat), tailor every option to the idea, and put your recommendation first. The answers go into the **Kickoff** table at the top of `DESIGN.md`.

Rules:
- **Every topic marked *required* gets an answer before any code is written**: from the request itself, from the user, or (only when the user said "surprise me" / "you decide") from you as a recorded assumption. Never silently default a required topic.
- Don't re-ask what the request already settles. Show it in the round-1 recap instead ("Got it: a 2D frog platformer. A few quick questions…") so the user can correct it.
- At most **4 questions per round** and **3 rounds**. Each question has 2–4 options; the user can always type their own answer.
- Plain words, not jargon: "how should it feel?", not "pick an MDA aesthetic". Map answers to the frameworks yourself.
- Use option `preview`s to show what a choice means: a palette and mood for an art style, the camera and controls for a view, the core loop for a concept.

## Round 1: the shape of the game (required)

| Topic | Ask | Typical options | Notes |
|---|---|---|---|
| **Concept / genre** | "What kind of game?" | 2–4 genre loops from the `genres` skill's sheets that fit the idea | For a vague request ("make a fun game"), pitch **3 concepts** instead, each *familiar genre + one twist + theme*, each aimed at a different feel |
| **2D or 3D** | "Flat 2D or 3D?" | 2D canvas (Recommended unless the idea needs depth) / 3D with three.js | 3D means `--vite` and the budgets in [3d.md](../../pushplay-runtime/references/3d.md) |
| **Art style** | "What should it look like?" | styles from the `art-styles` skill's picker that suit 2D or 3D. 2D: lit vector, storybook gouache, comic halftone, watercolour, neon, pixel art. 3D: low-poly, toon, claymation, papercraft, voxel, retro 3D. Or the user's own reference | Preview the palette and mood |
| **Players** | "Who's playing?" | Solo / local 2–4 on one screen / online 2–N, one device each / party on a TV with phones | See [multiplayer.md](../../pushplay-runtime/references/multiplayer.md) and [party.md](../../pushplay-runtime/references/party.md) for what plays well |
| **Where will it be played?** | "Where will you play it?" | Deck, Legion Go and PC (Recommended: the 1280×800 default; also plays on a tablet with touch or a controller) / on a phone, held upright (portrait, `--phone portrait`) / on a phone, held sideways (landscape, `--phone landscape`; also fits the Deck and a tablet) / on a TV with phones as controllers (that's the party answer above) | See [phone.md](../../pushplay-runtime/references/phone.md). A phone game should still play with a controller and a keyboard where they fit; the answer sets the layout space, the text sizes and whether on-screen controls are needed. Preview: the shape of the screen and where the thumbs go |

## Round 2: how it plays (required, follow-ups from round 1)

| Topic | Ask | Typical options |
|---|---|---|
| **Feel** (multiSelect, up to 2) | "How should it feel?" | Tense, one-more-try / Crunchy and explosive / Calm and cozy / Clever aha moments / Exploring and secrets / Laughing with friends |
| **Camera / view** | 2D: "Which view?" 3D: "Where's the camera?" | 2D: side-on / top-down / isometric / single fixed screen. 3D: third-person chase / top-down / isometric / first-person / fixed arena |
| **Session and structure** | "How long is a play session, and how does it end?" | Quick 2–5 min runs with a high score / 10–15 min hand-made levels / roguelite runs with unlocks / long game with saves and a story |
| **Like which game?** | "Any game it should feel like?" | 2–3 references that fit; Other for their own |

Follow-ups that replace a round-2 slot when they apply:
- **Online:** how many players (`--players 2-4`), co-op or versus, quick match or friends only.
- **Party:** which phone controller: a shared layout (a gamepad: `classic`, `pad`, `twin`, `gamepad` or `dpad`; one thumb: `tap`, `swipe` or `slider`; pointing: `trackpad`; answers and votes: `choices`; tilt, turn or swing: `motion`; see [controllers.md](../../pushplay-runtime/references/controllers.md) and [motion.md](../../pushplay-runtime/references/motion.md)), or a custom phone screen (`--controller custom`) only for drawing, card hands or typed answers; player count.
- **Every other game:** "Should people be able to play with their phone as the controller?" Yes adds `--phones` (a "Connect a phone" screen; each phone is one more controller) and the layout that fits.
- **Local multiplayer:** co-op or versus, shared camera or one screen arena.
- **Phone:** one thumb or two (that mostly decides portrait vs landscape), stick and buttons or tap / swipe (`touch-controls` skill), and whether it should also play on the Deck (it must: ask what the controller form of each touch verb is).

## Round 3: details (ask only what's still open, plus Menus)

| Topic | Ask | Typical options |
|---|---|---|
| **Audience and difficulty** | "Who's it for?" | Me, I like a challenge / casual, anyone can pick it up / kids or family / selectable difficulty |
| **Assets** | "Do you have art or sound?" | None, draw it in code (Recommended) / I have files (then ask for the folder) / find free CC0 assets / generate painted art with my image API key (offer only if `OPENAI_API_KEY`, `GEMINI_API_KEY` or `REPLICATE_API_TOKEN` is set; mention the cost, [generated-art.md](../../pushplay-runtime/references/generated-art.md)) |
| **Sound and music** | "What should it sound like?" | Chiptune / synthwave / calm ambient / orchestral-ish / punchy arcade SFX, little music |
| **Theme and name** | "Any setting or name in mind?" | 2–3 themes or names that fit; Other for their own |
| **Progression** | "What keeps you coming back?" | Beat your best score / unlock characters or upgrades / new levels / daily challenge |
| **Inputs** | only if the idea leans on aiming or dragging | Controller and keyboard only / also playable by mouse and touch (Recommended; required for a phone game) |
| **Menus** (always ask, last) | "How should the menus look?" | The template the rule picks for this game (Recommended), 1–2 others that suit its look, and always **Draw our own** (start from a template and restyle it, or from scratch). The rule and the six templates are *Menu templates* in the `pushplay-rules` skill's [menus-and-exit.md](../../pushplay-rules/references/menus-and-exit.md); say in a few words what each looks like, and preview the layout if your question tool can |

## After the interview

1. Fill anything still open with sensible defaults and list them as **assumptions**.
2. Write the Kickoff table and the rest of `DESIGN.md` ([template](DESIGN.template.md)).
3. Show a compact summary (pitch, feel, loop, view, controls, look, players, v1 scope, assumptions) and ask **Build it / Change something**. That's the last question: after approval, build to the end.
