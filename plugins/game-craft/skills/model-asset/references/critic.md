# A critic who didn't build it

The agent that built an asset is a poor judge of it. It knows why every part is the way it is, so it explains
faults away instead of seeing them. A reviewer that has never seen the build sees only the result, as a player
does. Use one in section 5's rounds for any asset that matters, for a whole area of an environment, and for
anything the user will look at closely. Skip it for one small change to an existing asset.

## Who reviews

- A **subagent** with a fresh context, if the agent can start one; otherwise a **new session**; otherwise the
  **user**. Never the conversation that built the asset.
- Keep the same critic for every round on one asset, so its scores stay on one scale. Each round it gets the
  new captures and its own earlier reviews, never the builder's replies.
- The builder doesn't argue with the critic. When it thinks a point is wrong, it says so to the user and lets
  them decide.
- Several builder-and-critic pairs can work on different assets at the same time. They share `STYLE.md`, so
  only one writes to it at a time.

## What the critic gets

- The captures from section 5: the asset alone at play size and enlarged, in the running game next to its
  neighbours, the views that matter, and a **strip of frames** (or a short clip, if it can watch one) for
  anything that moves.
- The reference, or the concept the user picked.
- `STYLE.md`, and the lines of `DESIGN.md` that say what the asset must read as in play and what the game should feel like.
- The rubric and the brief below.

It never gets the code, the parts list, the build conversation or the builder's explanation of what it meant.

## The brief

Copy this, filling in the brackets:

```text
You are reviewing a game asset you did not make: <what it is, and where the player sees it>.
Be harsh. A polite review wastes a round. Most first builds score 2-4.

You have: <the captures>, <the reference>, the game's STYLE.md, and these lines from its DESIGN.md: <...>.

1. In one line, say what it looks like to a player at play size, as plainly as you can.
2. Score it 1-10 with the rubric, showing each part's score. A 10 could sit in the finished game next to
   the reference and nobody would notice it was made separately.
3. List the 5 biggest problems, biggest first (silhouette > proportions > big parts > colours > detail).
   For each one: what is wrong -> what it should be, and which capture shows it.
4. If following a STYLE.md or DESIGN.md rule makes the asset worse, name the rule and say why.
5. If it moves: does the strip of frames show motion with weight and timing, or a still pose that slides?

Do not suggest code. Do not soften.
```

The one-line description is often the most useful part. "A tidy round cake with a village on top" tells the
builder more about what's wrong with an island than a list of parts does.

## The rubric

Five parts, each scored 0, 1 or 2, giving a total out of 10:

| Part | 2 means |
|---|---|
| **Read at play size** | Recognisable from its silhouette alone, and it shows what it is for (danger, pickup, team, a place to go). |
| **Proportions and scale** | Matches the reference and `STYLE.md`'s table, and sits at the right size next to the assets around it. |
| **Forms** | No bare primitives. Parts overlap, thin things have thickness, and it has trim and an accent ([forms.md](forms.md)). |
| **Style** | Palette, outline, shading and materials follow `STYLE.md`. It looks like it belongs with the rest of the game. |
| **Identity** | It has something memorable, and it can't be mistaken for one of its siblings. |

Score motion separately, out of 10, when the asset moves.

## When to stop

- Agree a **target score** with the user before the first round and record it in `STYLE.md`'s *Review* table.
  The usual targets are 7 for the player, bosses and landmarks, 6 for enemies, vehicles and props seen up close,
  and 5 for background filler.
- Stop at the target score, when two rounds in a row gain less than one point, or after five rounds.
  Scores rise quickly from 2 or 3 to 5 or 6, then each point costs more than the last. Showing the user a 6
  with its gaps named is worth more than a ninth round.
- Then show the user the score after each round, the critic's last one-line description and top 5 problems,
  and before and after next to the reference.

## What a critic can't do

It judges pictures, and pictures hide timing. A creature can look right in every still and hang lifeless in
play. Strips of frames catch some of this. For motion, responsiveness and feel, ask the user to play it and
say what they see.

---

Technique source: the builder-and-critic pairs in Andrew Ireland's write-up of building a 3D pirate game in a
day, <https://andrewireland.co.uk/writing/building-a-pirate-game-with-ai>. The rubric, the brief and the rule
for when to stop are our own.
