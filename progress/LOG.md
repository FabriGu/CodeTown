# Revamp log

One line per step. Each step folder has `before.png` and `now.png`.

- **00-before**: captured `snapshot` and `watch --browser` for CodeTown, auto_podcast and openDevices on unchanged `main` (b225de2). Added `scripts/shoot.py` (stills) and `scripts/demo.py` (live recording).
- **01-first-frame**: kept. The camera now starts as near as keeps every building, warehouse and Town Hall in frame, instead of centring on the lectern with the town cut off at the top-right. Checked on all three repos. Still rough: Town Hall sits across an empty park, which pulls the frame wider than the skyline needs.
- **02-status-bar**: kept. The 140 px band across the top is now a small card (repo and what the agent did) with the key legend as a strip at the bottom, so nothing covers the skyline. Also fixed "1 agents" and "1 worktrees" in the status line.
- **03-labels**: kept. Every district carries its folder name (the root district carries the repo name), the 16 tallest buildings carry their file names once the camera is within about 50 tiles, and a label that would cover a more important one is dropped (`uncrowded` in `web/live.js`, with a node test). Before this nothing in the town was named.
- **04-claude-figure**: kept. The figure is a third bigger, grows with distance so a wide shot never loses it, carries a spinning orange marker drawn over everything (a tower in the way no longer hides it), and its label is orange, bold and sits above the marker instead of on the body.
- **05-edit-event**: kept. A building blinks pale three times as its first edit lands (`pulseAmount`, node-tested), and scaffolding is thicker and 30% brighter than the scarf colour. `scripts/demo.py` now saves a still at each edit. Honest gap found here and carried to step 06: the camera follows the figure, so the building that just changed can be off-screen when it flashes.
