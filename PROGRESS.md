# Round 3 progress

- [x] 0. Plan: `PLAN.md`, `PROGRESS.md`, worktree on `visual/island`
- [x] 1. Sky and island underside (`progress/11-island/`)
- [x] 2. Waterfalls, lake, docks (landed with step 1, same shot)
- [x] 3. River and bridges (Python + test) (`progress/13-river/`)
- [x] 4. Streets, plaza, props, neighbourhoods (`progress/14-streets/`)
- [x] 5. Age signal (Python + test) and crumbling look (`progress/15-age/`)
- [x] 6. Broken signal (Python + test) and pixel fire (`progress/16-fire/`)
- [x] 6b. Organic island: land mask, coastline, quiet streets, parks, sites as foundations (`progress/20-organic/`)
- [x] 6c. District cores: tallest-first from each district's middle (Python + test) (`progress/21-cores/`)
- [x] 7. Recent-only scaffolding (Python + test) and real scaffolding (`progress/17-scaffold/`)
- [x] 8. Ambient townsfolk (`progress/18-folk/`)
- [x] 9. Chunkier pixel pass (`progress/19-pixel/`)
- [x] 10. Proof (after merging origin/revamp/2026-12): ISLAND.png, ISLAND-rsvpnano.png, BEFORE-AFTER-island.png, demo-island.mp4 + gif (< 4 MB)
- [x] 11. Report, README, push `visual/island` (on origin at 3d670a8)

## Ports (PLAN-ports.md, branch visual/ports)

- [x] Understand: ports = warehouses; render path and island style mapped
- [x] Design: 3-way judge panel, boathouse wins (grafts: Python facing/users, crates by users, cargo accent, dry slips)
- [x] Base: boathouse prototype applied
- [x] Python sends facing + users
- [x] portSide, wet/dry slips, crates by users, cargo accent, bigger body, dark ridge, narrow lintel
- [x] Look check (portshot on CodeTown and rsvpnano: top wet, rim wet, rim dry by a fall; inspector by sail and crate). Dry also when a fall sits at either end of a rim port's slip row: a rim port's back strip is sky, so the locked back-strip rule alone found no dry port
- [x] Adversarial review, valid findings fixed
- [x] Verify: three suites, progress/ports-before-after.png, short clip
