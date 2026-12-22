# Revamp report, 2026-12-20

Branch `revamp/2026-12`, off `main` at b225de2. Pushed since (2026-12-20); `visual/island` and
`visual/ports` build on it and carry it.

Look at `progress/FINAL.png` (before on top, after below, same three repos) and
`progress/demo.mp4` (39 s). The demo is a real `claude -p` session editing three files in a
scratch clone of auto_podcast: the figure walks to each building, hammers, and returns to Town
Hall. Step-by-step images and one line per step are in `progress/` and `progress/LOG.md`.

## What changed

Judged against the eight targets in `progress/TARGET.md`.

| # | Target | Result |
|---|---|---|
| 1 | A good first frame | Done. The camera starts as near as keeps every building, warehouse and Town Hall in frame. Before, the town was cut off in the top-right corner. |
| 2 | A status bar that explains instead of covering | Done. A small card top-left and a key strip bottom-left replace the 140 px band. "1 agents" and "1 worktrees" fixed. |
| 3 | You can read whose repo it is | Done. Districts carry folder names, the root district carries the repo name, the 16 tallest buildings carry file names when the camera is near. Covered labels are dropped. |
| 4 | Claude is easy to spot | Done. Bigger figure, grows with distance, a spinning orange marker drawn over everything, an orange label above it. |
| 5 | An edit is an event | Mostly. The building blinks as its first edit lands and scaffolding is brighter. A second edit to a building already under scaffolding shows nothing new. |
| 6 | The camera follows the action and keeps the city in shot | Done. It frames the figure together with where it is heading, tightens as it arrives, and returns to the whole town when the figure is home. |
| 7 | Claude goes home | Done. Town Hall is a pavilion with an orange flag. The figure visits each changed building in turn (up to 3 waiting), hammers 1.5 s, and walks home after 8 quiet seconds. |
| 8 | It records cleanly | Mostly. The recording is sharp at about 50 frames a second and the dither is subtler. The GIF is still 5.8 MB. |

Behaviour changes in Python (`crowd.py`, so the terminal view gets them too):

- Edits no longer redirect the figure mid-walk; they queue. Two tests that pinned the old
  behaviour were rewritten, five added.
- A commit seen mid-walk no longer stops the walk.
- A figure at a building walks back to Town Hall after 8 quiet seconds (`HOME_AFTER`).

One independent review pass ran on the diff (a worker CLI, read-only). Fixed from it: a crash
when a figure leaves the 3D town (introduced in step 4), a queue that could stall behind a file
with no building, a commit cancelling a visit, and three smaller ones. Not fixed, listed below.

## Tests

```
$ python3 -m unittest
Ran 846 tests in 92.695s
OK (skipped=201)

$ .venv/bin/python -m unittest
Ran 846 tests in 101.530s
OK (skipped=1)

$ node --test web/
ℹ tests 29
ℹ pass 29
ℹ fail 0
```

Baseline on `main` was 842 Python tests and 25 node tests, all green. The suite ran green
before and after every step.

## Run the demo

```bash
python3 scripts/demo.py ~/Projects/auto_podcast progress/demo            # real Claude session
python3 scripts/demo.py ~/Projects/auto_podcast /tmp/try --editor script  # scripted edits, no Claude
python3 scripts/shoot.py ~/Projects/auto_podcast /tmp/shots               # stills only
```

It needs the `playwright` Python package (in system `python3`), `ffmpeg`, and `claude` on the
path. It clones the repo into a temporary folder, adds a worktree there, and deletes both
afterwards. The real repo is only read by `git clone`. The Claude session runs with
`--permission-mode acceptEdits --allowedTools Read,Edit` inside that scratch worktree.

To watch live yourself: `python3 towncode.py watch PATH --browser`, then work in a **worktree**
of PATH.

## Still rough

- **A session in the main checkout isn't drawn.** Watch only draws agents in worktrees, by
  design. For the pitch "that figure is Claude working on my repo right now" this is the
  biggest gap: most people run Claude in the checkout itself. See "Needs you".
- **The first edit can take 10 s to show** (`watch.HIDDEN_POLL`), and edits made in that window
  land together. The demo cuts this wait from the clip; it waited 21 s in the final take
  (Claude starting up plus the poll).
- **Visit order is file-list order, not edit order**, when several edits land in one poll.
- **Town Hall is far from the skyline** on CodeTown and openDevices, across an empty park, so
  the first frame is wider than the buildings need.
- **The grown figure overlaps buildings** next to it in wide shots.
- Review findings left alone: creating a second new file while the figure walks to the first
  can move the first site under it; a re-survey restarts a finished figure's hammer and wait;
  the "whole town" shot isn't recomputed after a merge adds buildings or the window is resized.
- "Fire when a test fails" from the brief doesn't exist: fire means code that won't parse. I
  didn't touch it and none of the three repos has one burning.
- `smoke_web.py` hangs on this machine: it wants `~/.codex/skills/playwright/scripts/playwright_cli.sh`,
  which isn't installed. I didn't change it. `scripts/shoot.py` and `scripts/demo.py` use the
  playwright Python package instead.

## Needs you

1. **Main-checkout sessions.** Do you want a session that edits the main checkout drawn as a
   figure too? It is a real feature in `watch.py`, not polish, so I left it.
2. **Taste calls to confirm or revert**, each one value: `HOME_AFTER = 8.0` in `crowd.py` (it was
   "never"), `DITHER.levels: 32` in `web/look.js` (was 12), `CLAWD.voxel: 0.11` (was 0.08).
3. ~~**Push.**~~ Done: this branch, `visual/island` and `visual/ports` are on origin. `progress/` adds about 19 MB of images and video to the repo.

## ~/codeTown (the older copy)

It is a checkout of the first commit only (5f448f2), clean, with no uncommitted changes. Every
tracked file in it exists here, in the same or a newer version. It has one thing this repo
lacks: `excalidraw.log`, 255 bytes, four log lines from an Excalidraw MCP server starting on
2026-10-05, gitignored there. Nothing worth bringing over. I didn't change or delete the folder.

# Round 2, 2026-12-20: main-checkout sessions

Owner decisions on round 1: draw main-checkout sessions (this round); keep `HOME_AFTER = 8.0`,
`DITHER.levels 32` and `CLAWD.voxel 0.11`; pushing `progress/` media is approved.

## What changed

| Step | What | Where |
|---|---|---|
| Cause | Watch skipped the main checkout everywhere (`wt.path == self.repo_root: continue`), the transcript tail kept only `Read` calls, and the crowd moved no non-orchestrator on a read. A session in the main checkout made no events. | `progress/LOG.md` 10 |
| Main checkout | A Claude transcript in the repo's own `~/.claude/projects/<cwd slug>/`, written in the last 15 min, means a session is at work there. While one is, the main checkout's files are checked every second and each change is drawn as that session's figure, labelled "main checkout" (team `main`, an implementer with no worktree). With no session, an edit there (an editor) isn't drawn. Worktrees work as before. | `watch.py`, `transcripts.py`, `watch_ui.py` |
| Latency | New transcripts are found every 1 s poll, not every 10 s rescan, and a worktree's own session waking it on an edit means it's polled at 1 s too. Walks to a changed building take at most 1.5 s (`crowd.WALK_BUDGET`): a far one is a run, and the browser follows each figure's own `step_time`. | `watch.py`, `crowd.py`, `web/live.js` |
| Edit order | Same-poll changes come in mtime order, not `git ls-files` order. | `observer.py` |
| Repeat edits | A building edited again while already scaffolded blinks once, softer and shorter (`PULSE_REPEAT`). | `crowd.py`, `townjson.py`, `web/town3d.js`, `web/look.js` |
| Proof | `scripts/demo.py --where main` runs the Claude session in a scratch clone's main checkout and prints the time from the first file change to the figure standing at its building. `scripts/latency.py` measures edit-to-event and CPU. | `scripts/` |

Found on the way: Claude Code appends to its transcript once per API round, so three Edit calls
in one round arrived together, 5 s late (the first take: 6.8 s to the building). That is why
edits come from the files and the transcript only says who is at work. Its `api-request-blob`
lines repeat every tool call, which doubled every read in the event stream; they're skipped.

## Latency (`scripts/latency.py .` on this repo, 4 trials each, edit to event)

| | Main checkout | Worktree | CPU, idle, watch + git |
|---|---|---|---|
| Round 1 (b5aba95) | never seen | mean 3.9 s, worst 6.4 s (10 s by design) | 3.0% |
| Round 2 | mean 1.3 s, worst 2.2 s | mean 2.1 s, worst 2.3 s | 4.1% while a session is live |

End to end in the real demo (`progress/demo-main.mp4`, `claude -p` in auto_podcast's scratch
main checkout): first file changed at 14.2 s, figure at `main.py` at 16.7 s, **2.6 s** (recorded before the review fixes, which only move the main-checkout poll later in the same 1 s poll).
`progress/FINAL-2.png` puts round 1's code on the same kind of session (an "agent" stuck at Town
Hall from its reads, nothing scaffolded) next to round 2's arrival frame.

## Tests (last commit)

```
python3 -m unittest           Ran 858 tests ... OK (skipped=201)
.venv/bin/python -m unittest  Ran 858 tests ... OK (skipped=1)
node --test web/              tests 31, pass 31, fail 0
```

New: `test_transcripts.MainCheckoutSessionTest` (main only, worktree only, both, an editor
with no session isn't drawn, the edit shows on the next poll, request-log lines don't repeat
calls, an old transcript isn't replayed), `test_observer` edit order, `test_crowd` main-checkout
walk within the budget plus the repeat count, node `repeatEdits` and per-figure `step_time`.
One old test pinned "a session reading main-checkout files is a plain agent"; it now expects the
main-checkout implementer.

## Still rough

- **Fixed after the round (progress/LOG.md 17): Maestro tabs.** A tab started in another project
  that edits this repo logs under that project's Claude folder, so it was never a main-checkout
  session and nothing moved. Any transcript naming an edit here is now that session. Left: a
  *relative* edit path in a transcript from another project would resolve against this repo
  (Claude's Edit and Write tools only take absolute paths, so this doesn't happen with Claude).
- **Two sessions at once in the main checkout share one figure** (the newest transcript's). Their
  edits can't be told apart from the files.
- **The main checkout is checked every second for 15 minutes after its session's last
  transcript write**, editor changes included: while Claude is at work there, your own edits are
  drawn as Claude's.
- **A far building is a run**: capping the walk at 1.5 s makes a cross-town visit a fast dash.
  `WALK_BUDGET` is one number to raise if that reads badly.
- The status line reads "main agent:e821e9bc edited main.py"; the figure's label says "main
  checkout", but the line doesn't yet.
- The main checkout now costs one `git ls-files` plus a stat of every file every 10 s even with
  no session (every 1 s with one). Fine on these repos; on a very large one this is the first
  thing to change (a filesystem watcher, or poll only the files the transcript names).
- Only Claude Code's transcript folder layout is known for the main checkout; a Cursor or Codex
  session there isn't drawn.
- The perf commit (f975e93) holds only `scripts/latency.py`: the worktree wake-up code landed
  in the commit before it, because both live in `watch.py`.
- Review (one adversarial pass, Codex, 10 findings). Fixed: a site in a town with no buildings
  crashed the simulation (`watch_sites.layout_sites`, also hit by worktrees); a session that
  started and edited just before the main checkout's 10 s poll could lose that edit (the main
  checkout is now polled after transcripts are found); a main session that had also read a
  worktree file counted each main edit twice; a finished main session's figure never left (it
  leaves 15 min after its transcript goes quiet). Left: a relative `file_path` in a worktree
  session's transcript doesn't wake that worktree (Claude writes absolute paths); an edit logged
  only in a subagent transcript doesn't wake one either; a human save just before a session
  starts can be drawn as the session's; a new file that is committed and resurveyed still walks
  to its old site; same-poll order holds within one checkout, not across main and a worktree; a
  resurvey mid-walk keeps the old step time; a repeat edit while the first blink still runs
  gets no second blink.
- Round 1's rough edges not touched this round still stand (Town Hall far from the skyline,
  the grown figure overlapping its neighbours, the review findings listed above).

## Round 3: the floating island (branch `visual/island`)

Look at `progress/BEFORE-AFTER-island.png`: CodeTown and rsvpnano, current look (`revamp/2026-12`)
on the left, this branch on the right, same command (`scripts/shoot.py`). `progress/ISLAND.png`
shows both islands side by side; `progress/ISLAND-codetown.png` and `progress/ISLAND-rsvpnano.png`
are the after frames full size. Step shots are in
`progress/10-before-island` to `progress/21-cores`. Plan and locked decisions: `PLAN.md`;
ticks: `PROGRESS.md`.

What changed, all in the browser view unless it says Python:

- **Island in the sky.** The sea is gone. Land reaches only as far as what is built (3 tiles
  plus a blocky wobble, gaps between districts filled), so the coast is irregular and empty
  margins vanish. Rock hangs under the outline, deepest in the middle. Canals and the river
  pour off the edges as waterfalls with spray and mist. Clouds drift, small rocks float, and
  the sky is a dithered gradient.
- **A river** (Python, `townmap._river`) runs from the harbor to the front down the clearest
  column, under plank bridges where streets cross it.
- **A real town.** Cobbled streets with kerbs, a stone plaza at Town Hall, lamps, fences
  round each district, a grass tint per district, benches, crates and barrels. Big open grass
  becomes a park with hedges and a pond. Streets that serve no building are grass. Eighteen
  townsfolk walk the used streets. The orange "crop field" was the new-file sites; they are
  now dug foundations, and sites past the land get their own yard with rock under it.
- **District cores** (Python, `plat.core_out`): within each line of a district, the bigger lots
  go in the middle, so a neighbourhood rises to a centre instead of piling towers at one end.
- **Age** (Python, `repo.last_touched`, `townjson.age_stage`): days since the newest commit to
  any of a building's files. Under 30 days fresh, 30–180 weathered, 180–365 old, 365+
  crumbling. Uncommitted changes count as fresh. Old buildings desaturate and darken and
  gather cracks, moss, missing bricks and rubble.
- **Fire** (Python, `transcripts.error_paths`, `watch._broken`): a file burns if it won't
  parse (as before), or if a tool result in a watched Claude session came back as an error and
  names it. It goes out when the session edits it again, or after 10 minutes. The flames are
  pixel cubes up the walls and over the roof, with smoke.
- **Scaffolding only on live edits** (Python, `crowd.recent_scaffold`): a live edit in the
  last 5 minutes, at most 3 buildings per team. A branch's older changes no longer scaffold.
  Steel poles, rails in the team colour, plank decks, zig-zag bracing, a crane with a hook,
  and two workers.
- **Chunkier pixels**: 2 px dither cells and 20 shades a channel (`DITHER` in `web/look.js`).


### Still rough (round 3)

- Review (one adversarial pass, Grok, 5 findings). Fixed: an error naming `../x.py` or
  `.hidden.py` lit the wrong file (dots were stripped; paths must now stay inside the repo); a
  site yard at the left edge drew off the map. Left: a `plat.json` saved before this branch
  keeps its old order, so district cores show only on a fresh survey dir (delete
  `.survey/plat.json` to repack); a failure whose traceback names only a test file lights
  nothing, because tests are not buildings; the land fill closes small bays along a row or
  column, which is what joins districts into one island but flattens some of the coast.
