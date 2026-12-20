# Revamp report, 2026-12-20

Branch `revamp/2026-12`, off `main` at b225de2. Not pushed.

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
3. **Push.** Nothing is pushed. `progress/` adds about 19 MB of images and video to the repo.

## ~/codeTown (the older copy)

It is a checkout of the first commit only (5f448f2), clean, with no uncommitted changes. Every
tracked file in it exists here, in the same or a newer version. It has one thing this repo
lacks: `excalidraw.log`, 255 bytes, four log lines from an Excalidraw MCP server starting on
2026-10-05, gitignored there. Nothing worth bringing over. I didn't change or delete the folder.
