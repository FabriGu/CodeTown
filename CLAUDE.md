# CodeTown

Draws a git repository as an isometric town, in the terminal and live in 3D in the browser.
**Status: active** (polish; about 60 test files). The newest look is on `visual/ports`, which holds
`revamp/2026-12` and `visual/island`; on top of it, in order: `fix/live-signals`, then
`studio/level-up`. `main` is behind all of them until Fabri OKs the merge.

## Run

All from the repo root. No package manager: stdlib Python, vendored Three.js, no build step.

```bash
python3 towncode.py watch PATH --browser      # live 3D town at http://127.0.0.1:8765
python3 towncode.py view PATH                 # terminal town
.venv/bin/python towncode.py ...              # same, reading non-Python languages in full
```

`.venv` holds tree-sitter only (`requirements.txt`); see README "Languages" to create it.

## Verify (all three, before every commit)

```bash
python3 -m unittest             # about 2 minutes; 201 skips without the venv are expected
.venv/bin/python -m unittest    # the same with tree-sitter: 1 skip
node --test web/
```

By hand, when the look changes (need the `playwright` Python package, in system `python3`, not
the venv; `ffmpeg` for the demo):

```bash
python3 scripts/shoot.py REPO OUT_DIR
python3 scripts/demo.py REPO OUT_BASE [--editor script]
python3 scripts/portshot.py REPO OUT_DIR [--index 0,5]   # same-camera port close-ups (PLAN-ports.md)
```

## Hard constraints

- **Read-only toward the repo it draws.** Watch writes only `watch.json`, in `.survey/` (or
  `TOWNCODE_SURVEY_DIR`), never inside the surveyed repository. towncode refuses to write there.
- Stdlib and what's installed. Ask before adding a dependency.
- The server binds 127.0.0.1 only, GET only, strict CSP. Don't loosen it.
- Python sends meanings, `web/look.js` holds every colour and size. Don't put colours in Python
  or magic numbers in `web/town3d.js`.

## Gotchas

- AVOID surveying CodeTown itself with the default `.survey/`: it sits inside the repo, so
  towncode refuses. Set `TOWNCODE_SURVEY_DIR` to a folder outside (`scripts/shoot.py` does).
- AVOID headless Chromium without `--use-angle=metal` on macOS: WebGL falls back to software at
  about 5 fps and every recording stutters. `shoot.launch()` sets it.
- AVOID Playwright's `record_video`: its low-bitrate WebM turns the town to mush.
  `scripts/demo.py` records CDP screencast frames instead.
- `*.png` is gitignored except under `progress/`.
- `smoke_web.py` needs a playwright-cli wrapper (`PWCLI`) this Mac doesn't have, and says so and
  stops. Use `scripts/shoot.py` instead.
- A main-checkout session is known from its Claude transcript: one in the repo's own
  `~/.claude/projects/<cwd with non-alphanumerics as ->/`, or one in any folder that named an edit
  here in the last 2 min. AVOID assuming the tab's cwd is the repo: a Maestro tab starts in one
  project and edits another (2026-12-20, "no figure moves"). Its edits come from the main
  checkout's files, as they land. AVOID timing edits from the transcript: Claude appends once per
  API round, seconds late.
- Whose a main-checkout change is: the session (or its subagent) that names the file, else the one
  in the middle of a turn (`transcripts.turn_state`). Between turns it is the user's editor's, and
  not drawn. AVOID claiming by "transcript written recently": it took every save by hand.
- Claude keeps subagents in `<project>/<session-id>/subagents/`, a workflow's in
  `subagents/workflows/wf_*/`, and the tool is called `Agent`, once `Task` (2026-12-22). When they
  vanish from the town, look at a real transcript before the code: the format moves.
- Fire: only what `transcripts.FAILURES` matches in a command that ran ("Exit code N"). Most
  `is_error` results are refusals and misuse. AVOID `^\s*` there: over blank lines it is quadratic.
- A quiet worktree is polled every 10 s (`watch.HIDDEN_POLL`) unless its own Claude transcript
  names an edit, which wakes it for the next 1 s poll. Measure with `scripts/latency.py REPO`.
- Walks to a changed building take at most `crowd.WALK_BUDGET` (1.5 s): a far one is a run.
- AVOID `conductor open` from a non-orchestrator tab: it refuses. `conductor delegate` only
  targets a known project folder, and a new scratch clone stops on Claude's "trust this
  folder?" prompt, which an agent may not answer. For the demo, run `scripts/demo.py
  --editor external --tmp <folder inside a project>` and have an orchestrator open the tab
  (2026-12-21).
- A `.survey/plat.json` saved before district cores (round 3) keeps its old order; delete it
  to repack.
- The island's look (land mask, falls, rock, parks, folk) is browser only, in `web/island.js`
  with its tests; age, fire and scaffold choice are Python (`townjson`, `watch`, `crowd`).
- `python3 -m unittest` prints a BrokenPipeError traceback and two "wrote ...png" lines and
  still ends `OK`; that is normal.

## Deeper docs

- `README.md`: usage, keys, what each thing in the town means.
- `docs/superpowers/specs/2026-10-02-towncode-watch-3d-design.md`: the browser view's design.
- `docs/superpowers/specs/2026-10-01-towncode-watch-design.md`: watch, agents, events.
- `progress/TARGET.md`, `progress/LOG.md`, `REVAMP-REPORT.md`: the 2026-12 polish round.
- `PLAN-ports.md`, `PLAN-studio.md`: the boathouses; the studio round, ranked, with what was left.
