# level-editor in a PushPlay game

The general `level-editor` skill builds a page where the owner marks up a level (drag, paint, add, notes) and you read their changes back. This page gives the PushPlay side.

## Where things go

- The script that turns the game's level source into the editor input lives in the game's `tools/` folder (`tools/level-editor.mjs <level>`, say), so the editor can be rebuilt from the current level at any time. It writes to a scratch folder, never into `src/` or `public/`: the editor is a tool for the owner, not part of the game, and it must not ship in the build. The walkthrough page and a proposal's scratch copy of the level go in the same scratch folder.
- Kinds and colours come from the game: tile and team colours from the theme or STYLE.md, jump numbers and the walkthrough's body and movement numbers (`config.walk`) from `TUNING`.

## Sharing the page

- In a session that can publish artifacts, publish the built page with owner-only saved data and give the owner the link; republish to the same artifact each round. Otherwise send the HTML file and ask for the Copy JSON text.

## After the owner saves

- Apply the change to the level source, add a level test for what they asked, and run `pushplay check`. A changed level is a patch `version` bump (a new level is a minor one); update the level's description in DESIGN.md.
