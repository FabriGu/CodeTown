# Ports: boathouse harbours (2026-12-21)

Owner feedback on progress/demo-island.mp4: everything good except the ports ("still look dumb").
Ports = warehouses, one per outside package, docked on the island edge. Before: a grey box on a brown slab.

## How it was chosen
Judge panel (workflow wf_c671fbf2-a47): three prototypes rendered with scripts/portshot.py
(harbour shed, container port, boathouse). Judges: art director, demo viewer, engineer.
Winner: **boathouse-lighthouse**. I looked at the renders. On close-ups, boathouse port0 has the most charm and the most harbour cues: piles over a water slip, a sailboat, a beacon and a plank deck. Harbour-shed port0 reads as a barn with a small pier. In the rsvpnano wide shot, the boathouse's white sails and beacons read as a harbour from follow-camera distance. The shed row reads as red farmhouses. On the two weighted criteria the designs tie: style 26 vs 24 for the shed, readability 21 vs 23 for the boathouse, 47 each. Boathouse wins charm (27 vs 22), two of the three judges picked it, and the judge who applied all three patches rated it the cleanest engineering: one data table of parts, every box inside its own lot, all four facings tested, no magic numbers in JS. Container-port loses on style: 48 red cranes compete with the cycle-road red, and a port should be calm. Grafts taken from the shed: Python sends facing and users (Warehouse.facing and len(users) already exist, and Python sends only meanings); the crate count scales with users so it matches the inspector's "used by N"; the house body is a little bigger so it survives whole-island zoom. Graft taken from container-port: one small cargo container in a colour hashed from the package name, so the 45 rsvpnano ports are not identical. Its cranes are skipped. Graft from judge 3: the slip is skipped where the back strip touches a waterfall spill or a bank, so no water sits at a fall lip. Fixes: the ridge was a cream slab and becomes dark slate; the cream water-door lintel gets shorter.

## Locked design
BASE: the boathouse-lighthouse patch on visual/ports 5247975. It adds portFacing, portPoint, portSlips and portBoxes to island.js, LOOK.WAREHOUSE.parts/colours/slip/lot/top in look.js, isle.slips in ground(), and changes warehouses() and townBounds in town3d.js.

PYTHON (meanings only). In townjson.py, each warehouse gets "facing": list(w.facing) ([dx,dz]) and "users": len(w.users), placed next to package/lot/inspect. No colours.

FACING (island.js)
- New portSide(doc, w) returns w.facing when it is a valid N4 pair. Otherwise it falls back to the existing tile-inferred portFacing(doc, w.lot), for old town.json files.
- The back is -facing (the water or sky side). The local frame stays: d runs from the water edge (0) to the road edge (lot), u runs across toward +x or +z. Boxes stay axis-aligned, with no turn.

SLIP (only the port's own tiles)
- portSlips(doc, P) keeps the WAREHOUSE.slip = 1 water-side row of each lot as water.
- A lot gets no slip when any tile in its back strip (the 1-tile strip outside the lot on the -facing side) is in isle.coast.banks or is a waterfall spill/lip tile from coastWater (use whatever set coastWater already returns for spills/falls). Such a lot is "dry".
- A dry lot draws its water-side row as dock with deck planks. It drops the boat, the slip piles stand on the deck (y0 = 0 instead of "water"), and it keeps the pier and beacon.
- portBoxes takes a `wet` flag. Parts are tagged "wet" (boat, the water piles' bottoms) or "any".

PARTS (LOOK.WAREHOUSE.parts table, units are tiles for lot = 2, scaled by size/lot)
Keep the boathouse table, with these changes:
- Body walls go from 0.98 x 0.60 x 1.18 to 1.12 (u) x 0.66 (y 0.2 to 0.86) x 1.30 (d), so the house holds its silhouette at whole-island zoom.
- Floor 1.28 x 0.06 x 1.44.
- Stepped roof: 3 layers 0.11 tall, widths 1.36 / 0.96 / 0.56, length 1.48. Ridge 0.16 x 0.06, colour `ridge` [58,62,74], never trim. The ridge must not use cream.
- WAREHOUSE.top = 0.86 + 3 x 0.11 + 0.06 = 1.25, which townBounds uses.
- Water door: 0.58 x 0.42 opening [40,44,60]. Its lintel is trim [238,228,208], 0.04 tall, exactly the door's width (0.58, no wider), set 0.02 proud.
- Land door 0.26 x 0.36 [100,62,40]. 2 lit windows 0.18 x 0.22 [240,212,140], one in each side wall.
- 6 piles 0.08 [92,64,42]. 4 deck planks over the landing row in alternating [172,128,82] / [152,110,70]. 1 barrel 0.18 [122,82,50].
- Pier 0.22 x 1.0 x 0.05 on 2 piles. Beacon: cream post 0.05 x 0.59, lamp [255,226,140] 0.11, cap [214,62,44].
- Sailboat (wet only): hull [238,234,224] 0.28 x 0.11 x 0.70 with a bow block and inner [140,98,60]; mast [112,78,48] 0.04 x 0.65; two-step sail [250,246,236].
- Every box stays inside its lot.

USERS SCALING (graft)
- Crates on the landing: n = min(4, 1 + floor(log2(max(1, users)))). So 1 user gives 1 crate, 2-3 give 2, 4-7 give 3, 8 or more give 4.
- Crates are 0.22 to 0.24, in [176,132,80]. The 4th sits stacked on the 1st.
- Crate slots are a fixed table WAREHOUSE.crates = [[u0,u1,y0,y1,d0,d1], ...] (4 rows) on the landing, away from the land door.

CARGO ACCENT (graft)
- One small container box per port, 0.44 (u) x 0.22 x 0.26, on the landing, from a slot in look.js.
- Its colour is WAREHOUSE.cargo[I.nameSeed(package) % cargo.length], from a muted palette: [150,96,72] rust, [176,146,84] ochre, [84,120,118] teal, [92,104,140] slate blue, [112,128,92] sage, [138,104,124] plum.
- No saturated red near the cycle road [214,46,46], and no scaffold yellow.

BOX BUDGET
- 35 base boxes minus 1 old crate, plus 1 to 4 crates, plus 1 cargo box: 36 to 39 when wet.
- A dry lot drops the boat (about 6 boxes).
- The test asserts <= 40 for every facing x wet/dry x users in {0, 1, 8, 100}.

PICKING AND DIMS
- One Boxes batch view.warehouses. Every box has owner {kind:"warehouse", index, part}, with part in pile, floor, wall, roof, door, window, deck, crate, cargo, pier, beacon, boat.
- Focus dims are unchanged.

LOOK.JS KEYS under WAREHOUSE: lot, slip, top, colours{wall, trim, roof, ridge, floor, pile, plank_a, plank_b, door, crate, barrel, opening, lit, beacon, cap, hull, inner, sail, mast}, parts, crates, cargo_slot, cargo. Remove height_px, footprint, wall and roof only if nothing else reads them (check NEEDED). There are no numbers in town3d.js.

## Steps (test first, commit on green)
1. Setup: on branch visual/ports at 5247975, `git apply` the boathouse-lighthouse patch. Run `node --test web/` and confirm it is green as the baseline. Check that I.nameSeed exists in island.js and find the spill/fall set that coastWater returns.
2. Test first (Python): in the townjson tests, assert that each warehouse dict has facing as a 2-int list equal to Warehouse.facing and users == len(w.users). Then add the two fields in townjson.py and run python3 -m unittest test_townjson test_townjson_live test_webserve.
3. Test first: portSide(doc, w) returns w.facing when it is present, and portFacing's answer for an old doc without it. Implement it in island.js and use it in portSlips and warehouses().
4. Test first: in portSlips, a top-harbour lot (back strip open water) is wet and its slip row is in the Set. A lot whose back strip touches a bank or a fall spill tile is dry and adds nothing. Implement this and expose the wet/dry flag (for example portSlips also returns a dry Set, or a portWet(doc, w) helper).
5. Test first (portBoxes geometry), for all 4 facings and size 2 and 4 lots: every box lies inside the lot; no box goes below -WATER_DROP; the top is <= WAREHOUSE.top; box count <= 40 for wet and dry x users 0/1/8/100. The boat is present only when wet; on a dry lot no pile bottom is below 0. The crate count is 1, 1, 4, 4 for users 0, 1, 8, 100 (also check 2 gives 2 and 4 gives 3). There is exactly one 'cargo' box, its colour comes from WAREHOUSE.cargo and is decided by the package name. The ridge colour equals colours.ridge, and the lintel width is <= the water door's width.
6. Implement in look.js: the bigger body/floor/roof rows, the dark ridge and the narrow lintel, the crates slot table, cargo_slot, the cargo palette, and top = 1.25. Extend portBoxes(lot, facing, P, water, {wet, users, seed}) to filter the boat on dry lots, raise the dry piles to 0, and add the n crates and the cargo box. Run node --test web/ until it is green.
7. Wire up town3d.js: warehouses() passes {wet, users: w.users ?? 1, seed: I.nameSeed(w.package)}. ground() uses isle.slips (wet only). townBounds uses WAREHOUSE.top. Keep the owner {kind:'warehouse', index, part}. Grep town3d.js for new numeric literals; there must be none.
8. Look check: run `python3 scripts/portshot.py` (or `scripts/shoot.py`) on CodeTown with TOWNCODE_SURVEY_DIR outside the repo, and on rsvpnano. Compare against progress/ports-before-raw/*.png. Check a top dock (wet), a left or bottom rim dock, and a dock beside a waterfall (dry). Check the whole-island view and confirm nothing else on the island changed. In the browser, click a sail and a crate and confirm the warehouse inspector opens with the right 'used by N', and that focus dims still work.
9. Adversarial review pass with fresh context, on a different vendor if one is available: correctness, old town.json fallback, box cap, look.js discipline, nothing restyled off-port. Fix the valid findings.
10. Full verify: python3 -m unittest, .venv/bin/python -m unittest and node --test web/, with the output tails captured. Save before/after images under progress/ (port close-up plus the wide view). Update the CLAUDE.md gotchas only if a new lesson came up (for example the dry-slip rule).
