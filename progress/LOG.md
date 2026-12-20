# Revamp log

One line per step. Each step folder has `before.png` and `now.png`.

- **00-before**: captured `snapshot` and `watch --browser` for CodeTown, auto_podcast and openDevices on unchanged `main` (b225de2). Added `scripts/shoot.py` (stills) and `scripts/demo.py` (live recording).
- **01-first-frame**: kept. The camera now starts as near as keeps every building, warehouse and Town Hall in frame, instead of centring on the lectern with the town cut off at the top-right. Checked on all three repos. Still rough: Town Hall sits across an empty park, which pulls the frame wider than the skyline needs.
- **02-status-bar**: kept. The 140 px band across the top is now a small card (repo and what the agent did) with the key legend as a strip at the bottom, so nothing covers the skyline. Also fixed "1 agents" and "1 worktrees" in the status line.
- **03-labels**: kept. Every district carries its folder name (the root district carries the repo name), the 16 tallest buildings carry their file names once the camera is within about 50 tiles, and a label that would cover a more important one is dropped (`uncrowded` in `web/live.js`, with a node test). Before this nothing in the town was named.
- **04-claude-figure**: kept. The figure is a third bigger, grows with distance so a wide shot never loses it, carries a spinning orange marker drawn over everything (a tower in the way no longer hides it), and its label is orange, bold and sits above the marker instead of on the body.
- **05-edit-event**: kept. A building blinks pale three times as its first edit lands (`pulseAmount`, node-tested), and scaffolding is thicker and 30% brighter than the scarf colour. `scripts/demo.py` now saves a still at each edit. Honest gap found here and carried to step 06: the camera follows the figure, so the building that just changed can be off-screen when it flashes.
- **06-follow-camera**: kept. Following now stands 26 tiles back instead of 18 and, while the figure walks, aims halfway to its destination from far enough back to hold both in shot, tightening as it arrives (`followShot`, node-tested). With nobody to follow, the camera eases back to the first frame. Found here, fixed in step 07: when edits arrive faster than the figure walks it is redirected mid-walk and never reaches the first building.
- **07-town-hall**: kept. Python: an edit seen while the figure is on its way to an earlier one now waits its turn (up to 3 waiting), the figure hammers for 1.5 s where it arrives, and after 12 quiet seconds it walks back to Town Hall. Before, fast edits redirected it mid-walk so it never arrived, and it stood at the last building forever. Two crowd tests that pinned the old behaviour were rewritten and three added. Browser: Town Hall is an open pavilion with an orange flag instead of a brown box, and the camera pulls back to the whole town once the figure is home.
- **08-records-cleanly**: kept. The ordered dither now steps between 32 shades per channel instead of 12, so flat water and grass are no longer a crosshatch (a taste call in the designer's file: `DITHER.levels` in `web/look.js`, one number to put back). `scripts/demo.py` records the page's own frames at about 50 a second instead of Playwright's low-bitrate video, stops once the figure is home, and cuts the wait before the first edit. Not reached: the GIF is still several MB, because the camera is always moving.
- **live proof, take 1**: reverted nothing, but it failed the brief. A real `claude -p` session made its three edits inside one 10-second poll, so they arrived together and the figure walked only to the newest. Fixed in `crowd.py`: edits that land in the same poll queue too (the test that pinned "go to the most recent" was rewritten to "visit them in turn").
- **live proof, take 2**: worked, 43 s, but 12 of them were the figure standing still before going home. `HOME_AFTER` lowered from 12 s to 8 s.
- **live proof, final**: `demo.mp4` and `demo.gif`, 39 s. A real Claude session edits `Arduino/CompletePuppetController/CompletePuppetController.ino`, `main.py` and `src/stereo_tts.py` in a scratch clone of auto_podcast; the figure walks to each, hammers, and returns to Town Hall. `demo-edits-land.png` is the frame where the edits show.
- **09-after**: the same three repos as `00-before`, same command. `FINAL.png` is before on top, after below.

## Round 2: main-checkout sessions

- **10-cause** (before any change): a Claude session in the main checkout produces no events
  at all, for three reasons. (1) `watch.Watch` skips the main checkout everywhere: every loop
  in `poll`, `state`, `_recompute_derived` and `_site_teams` starts with
  `if wt.path == self.repo_root: continue`, so its `Observer` is never created and no edit is
  ever seen there. (2) `transcripts.TranscriptTail` does read the session's JSONL, but
  `_steps_from_line` keeps only `Read` tool calls, so the `Edit`/`Write` calls in it are thrown
  away. (3) The reads it does emit go to an agent with role `agent`, and `crowd.Crowd.apply`
  only moves a figure on a read when its role is `orchestrator`. On top of that, a session that
  starts after watch waits up to `TRANSCRIPT_RESCAN` (10 s) before its JSONL is even opened.
- **11-main-checkout**: kept. `TranscriptTail` now keeps `Edit`/`Write`/`Delete` calls as well
  as reads, and reports the ones in the main checkout (inside the repo, not in a worktree) as
  edits by an `implementer` on team `main` with no worktree, labelled "main checkout". A change
  it sees in a worktree it reports only as "touch" (step 12), so a worktree's observer stays
  the one source for its edits and nothing is drawn twice. Watch looks in the repo's own Claude
  folder (`~/.claude/projects/<cwd slug>/`) every poll, and reads a transcript born after watch
  started from its first line. Tests: main only, worktree only, both, and an old transcript is
  not replayed (`test_transcripts.MainCheckoutSessionTest`). One test that pinned "a session
  reading main files is a plain agent" now expects the main implementer.
- **12-latency**: kept. Measured with `scripts/latency.py .` on this repo (scratch clone and
  scratch HOME; a fake one-line Claude transcript then the edit, at a random point in the
  10 s hidden cycle, polling once a second like `watch --browser`; 4 trials each place).
  Round 1 (b5aba95): main checkout never seen; worktree mean 3.9 s, worst 6.4 s (up to 10 s by
  design). Round 2: main checkout mean 1.1 s, worst 1.1 s; worktree mean 2.0 s, worst 2.3 s.
  CPU of watch plus its git children while idle: 3.0% before, 3.1% after. How: the repo's own
  Claude folder and each worktree's are globbed every 1 s poll instead of every 10 s rescan, and
  a transcript edit in a worktree marks it active so its observer runs on the next poll. Edit to
  event only; the browser then draws it on its next tick. Walks to a changed building now take
  at most `crowd.WALK_BUDGET` = 1.5 s (a far building is a run, with the browser following the
  record's own `step_time`), so the figure stands at its building about 3 s after the edit.
- **13-edit-order**: kept. `Observer.poll` returns deletes first, then creates and edits sorted
  by mtime, instead of `git ls-files` order, so edits that land in one poll queue in the order
  they were made. A main-checkout session's edits already come in transcript order. Test:
  `test_observer.test_changes_come_in_edit_order_not_file_order`.
- **14-repeat-pulse**: kept. `Crowd` counts the changes it sees per building (`edit_counts`),
  sent as `edits` in the live message. A building whose count rises while it is already
  scaffolded gets `PULSE_REPEAT` in `web/look.js`: one 0.6 s blink at about half the first
  edit's strength (`repeatEdits` in `web/live.js`). Tests: crowd count, node `repeatEdits`.
- **15-transcript-batching**: fixed, found by the first real take. Its figure reached the first
  building 6.8 s after the file changed, and all three edits showed at once. Cause: `claude -p`
  appends to its transcript once per API round, and Claude made its three Edit calls in one
  round. Now the transcript only says a session is at work in the main checkout (written in the
  last 15 min, `watch.MAIN_LIVE`); the main checkout's own `Observer`, polled every 1 s while one
  is (every 10 s otherwise, to keep its baseline), reports each change as it lands. Claude's
  `api-request-blob` lines, which repeat every tool call, are skipped (they doubled every read).
  Re-measured: main checkout mean 1.3 s, worst 2.2 s; worktree mean 2.1 s, worst 2.3 s; CPU
  4.1% while a session is live (3.0% in round 1, which never polled the main checkout).
- **16-review**: one adversarial pass (Codex). Fixed four (no-building site crash, startup
  race, double count after reading a worktree file, finished main session never leaving), each
  with a test; the six left are listed in `REVAMP-REPORT.md` round 2 "Still rough".
- **live proof, main checkout**: `demo-main.mp4` and `demo-main.gif` (3.5 MB), 30 s.
  `scripts/demo.py ~/Projects/auto_podcast progress/demo-main --where main`: a real `claude -p`
  session in a scratch clone's main checkout edits `main.py`, `src/stereo_tts.py` and the
  Arduino `.ino` in one API round. First file changed at 14.2 s, the figure stood at `main.py`
  at 16.7 s: 2.6 s. Each edit showed on its own (three edit stills), then it walked home.
  `demo-main-arrived.png` is that frame. `FINAL-2.png`: round 1's code on the same kind of
  session (an "agent" standing at Town Hall from its reads, nothing scaffolded) next to it.
- **17-maestro-tabs**: fixed, found live in the owner's setup ("no figure moves"). A Maestro
  tab is launched in one project folder and edits another repo by absolute path (today's
  transcripts: 96 of 133 edits from tabs started in `ai-learning-videos` landed in
  `cinzia-venture`). Claude names the transcript folder after the launch folder, and watch only
  counted a transcript in the watched repo's own folder as a main-checkout session, so the
  observer's changes were dropped as an editor's and only reads showed (no figure moves on a
  read). Now any tailed transcript that names an edit in the main checkout is that session; a
  change the observer saw first waits up to 60 s (`watch.UNCLAIMED_KEEP`) for a transcript to
  name it; any transcript born after watch started is read from line 1. Live, with a real
  `conductor delegate --agent claude` tab started in `~/Projects/CodeTown` editing a scratch
  clone: 513ff0f gave two reads and no edits; now each edit showed within 1 s of the file
  changing. Test: `test_transcripts.MainCheckoutSessionTest.test_a_tab_started_in_another_folder_is_drawn`.
