# Studio round (2026-12-22, branch studio/level-up)

Six chairs (one Claude session taking each in turn) looked at the running town on CodeTown, rsvpnano and auto_podcast. Ranked by how much
a user gains for the size of the change.

| # | Chair | What is wrong, as seen | Change |
|---|---|---|---|
| 1 | Power user | rsvpnano says "14 agents" when nobody is working: every worktree that differs from main counts as active the moment watch starts | A worktree is as recent as its newest changed file; an agent quiet for 5 minutes is "quiet", not at work |
| 2 | Perf | Most of a many-worktree startup goes into working out the unbuilt files again for each changed file | Look up only the module, which is all that loop uses |
| 3 | Data viz | A burning building doesn't say why | The inspector shows the failure's own line; the status names what burns |
| 4 | Power user | No way to find a file in a town of 200 buildings | `/` finds a building, selects it and flies there |
| 5 | Product | Age, fire, amber and scaffolding are explained only in the README | `?` opens a key to the town |
| 6 | Data viz | Age is drawn but never stated | The inspector says "old: last commit 200 days ago" |
| 7 | Environment artist | The first frame makes room for the empty corners of a box, so the island fills half the screen | Fit the real tiles and roofs: about 90% of the width |
| 8 | QA | Labels draw over the status card and the inspector; the browser never got the files inside a multi-file building | Panels above labels; the server sends them, so `/` finds `App.cpp` in `App.h`'s building |

All eight are done. Pictures: `progress/studio/`.

Not now:

- Tests piped through `tail` exit 0, so their failures don't burn. Reading success output for
  failures would bring false fires back.
- One figure per subagent in the main checkout. Its session's figure stands for it.
- Two sessions mid-turn at once in the main checkout share the newest's figure until one names
  its file.
