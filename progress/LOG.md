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
