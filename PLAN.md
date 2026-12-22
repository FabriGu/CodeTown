# Round 3: the floating island (done, 2026-12-21)

Kept for its locked decisions. The ports round after it is `PLAN-ports.md`.

Worktree `~/Projects/CodeTown-island`, branch `visual/island` off `revamp/2026-12` at 513ff0f.
Goal: the browser town is obviously different at first glance. Look first, smallest diffs, no
rewrites of working logic. Ticks live in `PROGRESS.md`.

## Locked decisions

- **Where things live.** New signals (age, broken, scaffold choice, river) are Python, sent as
  meanings in `town.json` / `watch.json`, one test each. Every colour, size and count of the new
  look is in `web/look.js`; `web/town3d.js` gets no magic numbers. Sky, clouds, rocks, mist,
  lamps and townsfolk are decoration: browser only, no data.
- **Island.** The outer sea ring is no longer drawn as water: the land slab ends at the town's
  edge and hangs over a tapered, rocky underside (stacked shrinking dithered boxes, earth on top,
  stone below, ending in a point). Sky is a vertical gradient with drifting pixel clouds and a
  few small floating rocks. No sea anywhere.
- **Water.** The harbor rows become a lake along the back edge; where water meets the island's
  edge it pours off as a waterfall (falling animated cubes, white spray and mist at the lip,
  fading into the void below). Warehouses keep their docks, now on the lake's edge, beside the
  falls. One river (Python, `townmap`) runs from the lake to the front edge through grass and
  park tiles only, never through a lot, and falls off the front too. Where a street crosses it
  the tile is a `bridge` (walkable, drawn as planks with rails).
- **Old = git age.** Per building, days since the newest commit that touched any of its files:
  one `git log --name-only --format=%ct` pass in `repo.py`, like `churn`. Untracked or dirty =
  0 days. Sent as `age_days`. Thresholds (Python constants): under 30 days **fresh** (bright),
  30-180 **weathered** (slightly desaturated), 180-365 **old** (darker, cracks, moss), 365+
  **crumbling** (missing bricks, rubble at the base, moss). Repo without git: everything fresh.
- **Broken = on fire.** Two real signals, both cheap: (1) the file won't parse (the existing
  `won't parse` problem, kept); (2) live: a tool result in the watched Claude session marked
  `is_error: true` whose text names a file in the repo (e.g. a failing test traceback, a
  compiler error). That building burns until the session's next successful edit of it, or 10
  minutes (`BROKEN_FOR = 600`), whichever is first. Parsed in `transcripts.py`, sent as live
  `broken: [module]`. Nothing else sets fire.
- **Scaffolding = being worked on now.** A building is scaffolded only if a live edit touched it
  in the last 5 minutes (`SCAFFOLD_FOR = 300`), at most the 3 most recent per team. Older
  branch changes no longer scaffold; they come down by themselves when work moves on. The
  filter sits on `crowd.effective_scaffold`'s output, so watch's bookkeeping is untouched.
- **Scaffolding look.** Corner poles, plank decks every few floors, X cross-bracing on the two
  visible faces, a small hoist/crane arm on top with a swinging hook, and 1-2 tiny workers on
  the planks. Team colour stays on the planks' edge, not the whole frame (wood and steel now).
- **Fire look.** Pixel flames: stacked flickering cubes in 3 colours from the roof and windows,
  grey smoke cubes rising and widening, an orange light tint on the walls.
- **A real town.** Streets get paving with kerbs, avenues a centre line; the park tiles next to
  Town Hall become a plaza; lamp posts every few street tiles (lit glow); low fences on each
  district's box edge so folders read as neighbourhoods, each district's grass a slightly
  different tint; benches/barrels/crates as scattered props; 6-12 ambient townsfolk (small
  voxel people, not Clawds) walking streets at random, never labelled.
- **Pixel look.** Keep the ordered dither and make it chunkier: `DITHER.pixel` 1 -> 2,
  `levels` 32 -> 20, tuned once by eye on the recording; one-number revert.
- **Proof is real.** Stills with `scripts/shoot.py`; final demo is `watch --browser` on a
  scratch clone with a real interactive Claude tab from
  `conductor open --agent claude <scratch clone> "<small edit task>"`, recorded by
  `scripts/demo.py` into `progress/demo-island.mp4` plus a GIF under 4 MB. Never the real repo.
- **Not doing:** new dependencies, a terminal-view restyle, a layout rewrite, bloom/shaders
  beyond the existing dither pass.

## Owner feedback, 2026-12-21 (locked)

From a screenshot of `~/Projects/rsvpnano` on the current look:

- **The orange "crop field" goes.** It is the grid of construction sites (`site` tiles: files a
  worktree is creating), laid out in rows past the town's front edge on bare grass. It keeps its
  meaning but gets a real look and place: each is a dug foundation (dirt, stakes, string, a
  small pile of planks) and the rows sit inside the island's outline, not on a slab of empty
  grass. No flat orange tiles anywhere.
- **Organic, compact island.** The browser draws only land within reach of something built: a
  tile is land if it is within `ISLAND.reach` tiles (plus noise) of a building, warehouse, site,
  Town Hall or a street serving one. That crops empty margins and gives an irregular
  coastline. Water meeting the void spills as falls; the rock underside is built under that
  outline, deepest in the middle, so it tapers to a point from any shape.
- **Streets serve buildings.** A street or avenue tile with no building, warehouse, site or
  Town Hall within `STREETS.serve` tiles is drawn as a grass footpath, not paving; the crowd
  still walks it (layout untouched).
- **Parks are deliberate.** A large patch of open grass becomes a park: hedge edge, clumps of
  trees, a pond, benches. Small leftover patches stay plain grass.
- **Height falls off from each district's core.** Within each district, lots are handed out
  tallest-first from the district's middle outward (Python, `plat`), so every neighbourhood
  has a centre and towers are not crammed in one corner. One test.
- **Proof on the owner's repo.** Stills of `~/Projects/rsvpnano` as well as CodeTown, before
  and after.
- **Merge `origin/revamp/2026-12`** (c2035ae, the Maestro detection fix) before the demo.

## Steps (in order; each visible step: shoot, suites green, commit)

1. **Sky and island.** Gradient sky, clouds, floating rocks; drop the sea ring; rocky tapered
   underside. Shot: `progress/11-island/`.
2. **Waterfalls.** Harbor water as a lake; waterfalls, spray and mist at every edge water tile;
   docks beside the falls. Shot: `progress/12-waterfalls/`.
3. **River and bridges.** Python river in `townmap` + `bridge` tile kind, test; drawn in the
   browser. Shot: `progress/13-river/`.
4. **Streets, plaza, props, neighbourhoods.** Paving, kerbs, plaza, lamps, fences, district
   tints, props. Shot: `progress/14-streets/`.
5. **Age.** `repo.py` last-touch pass, `age_days` per building, test; weathered / old /
   crumbling look. Shot: `progress/15-age/`.
6. **Broken.** `transcripts.py` error-result signal, live `broken`, test; pixel fire and smoke.
   Shot: `progress/16-fire/`.
6b. **Organic island** (feedback): land mask, coastline, falls and underside from it; quiet
    streets as paths; deliberate parks; sites as foundations. Shots of CodeTown and rsvpnano:
    `progress/20-organic/`.
6c. **District cores** (feedback): tallest-first from each district's middle, test. Shot:
    `progress/21-cores/`.
7. **Scaffolding.** Recent-only selection, test; poles, planks, bracing, hoist, workers. Shot:
   `progress/17-scaffold/`.
8. **Townsfolk.** Ambient walkers on streets. Shot: `progress/18-folk/`.
9. **Pixel pass.** Chunkier dither, check the recording. Shot: `progress/19-pixel/`.
10. **Proof.** Merge `origin/revamp/2026-12` first. `progress/ISLAND.png` (CodeTown itself),
    `progress/ISLAND-rsvpnano.png`, `progress/BEFORE-AFTER-island.png` (current look vs island,
    CodeTown and rsvpnano, same command), `progress/demo-island.mp4` + `.gif`
    (< 4 MB) from a real Claude tab on a scratch clone.
11. **Finish.** Round-3 section in `REVAMP-REPORT.md`, README updated (what age, fire and
    scaffolding mean now), project CLAUDE.md touched if a gotcha was learned, push
    `visual/island`, tell the owner the exact commands.

## Verify (every step)

```bash
python3 -m unittest && .venv/bin/python -m unittest && node --test web/
```
