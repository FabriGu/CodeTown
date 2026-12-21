import { test } from "node:test";
import assert from "node:assert/strict";
import { underside, depth, spills, banks, falls, skyColour, clouds, rocks, bridgeBoxes, props, districtOf, tileColour, agedColour, weathering, land, rockUnder, coastWater, quietStreets, parks, scaffoldExtras, folkWalks, folkAt, portFacing, portSide, portWet, portSlips, portRows, portBoxes, nameSeed } from "./island.js";
import * as LOOK from "./look.js";

const legend = { w: "water", g: "grass" };

test("the underside tapers to a point below the land", () => {
  const boxes = underside([40, 30], LOOK.ISLAND);
  assert.ok(boxes.length > 50);
  for (const [, y, , , h] of boxes) assert.ok(y + h / 2 <= 1e-9, "nothing pokes above the land");
  const deep = depth([40, 30], LOOK.ISLAND);
  assert.ok(deep > 8 && deep < 60, `depth ${deep}`);
  const low = boxes.filter(([, y]) => y < -deep * 0.8);
  const spread = Math.max(...low.map(([x]) => x)) - Math.min(...low.map(([x]) => x));
  assert.ok(spread < 20, "the bottom is narrow");
});

test("edge water either spills or is bank, never both, and inner water does neither", () => {
  const tiles = ["wwwwwwwwwwwwww", "wgggggggggggww", "wwwwwwwwwwwwww"];
  const W = { period: 5, width: 2, offset: 0 };
  const s = spills(tiles, legend, W).map(([x, z]) => `${x},${z}`);
  const b = banks(tiles, legend, W).map(([x, z]) => `${x},${z}`);
  assert.ok(s.length > 0 && b.length > 0);
  assert.equal(new Set([...s, ...b]).size, s.length + b.length);
  const edgeWater = 14 * 2 + 2;
  assert.equal(s.length + b.length, edgeWater);
  assert.ok(!s.includes("12,1") && !b.includes("12,1"));
});

test("a fall points out over its edge and fades toward the sky", () => {
  const [[x, z, dx, dz]] = spills(["wg", "gg"], legend, { period: 1, width: 1, offset: 0 });
  assert.deepEqual([x, z], [0, 0]);
  assert.ok(dx === -1 || dz === -1);
  const sheet = falls([[0, 0, 0, -1]], 10, LOOK.FALLS);
  assert.ok(sheet[0][2] < 0, "outside the edge");
  assert.ok(sheet.at(-1)[1] < sheet[0][1]);
  assert.deepEqual(sheet[0][6], LOOK.FALLS.water);
});

test("the sky blends between its stops", () => {
  assert.deepEqual(skyColour(LOOK.SKY, 0), LOOK.SKY[0][1]);
  assert.deepEqual(skyColour(LOOK.SKY, 1), LOOK.SKY.at(-1)[1]);
  assert.deepEqual(skyColour([[0, [0, 0, 0]], [1, [100, 200, 50]]], 0.5), [50, 100, 25]);
});

test("clouds and rocks stay off the land", () => {
  for (const [x, , z] of [...clouds([20, 20], LOOK.CLOUDS), ...rocks([20, 20], LOOK.ROCKS, LOOK.ISLAND)]) {
    assert.ok(Math.hypot(x - 10, z - 10) > 8, `${x},${z}`);
  }
});

test("each bridge tile gets a deck and two rails", () => {
  const boxes = bridgeBoxes([[3, 4]], LOOK.BRIDGE);
  assert.ok(boxes.length >= 3);
  assert.ok(boxes.every(([x, , z]) => Math.abs(x - 3.5) <= 0.6 && Math.abs(z - 4.5) <= 0.6));
});

test("streets get kerbs and lamps beside grass, never in the road", () => {
  const doc = { legend: { s: "street", g: "grass" }, tiles: ["ggg", "sss", "ggg"], size: [3, 3],
    districts: [], hall: null };
  const P = { ...LOOK.STREETS, lamp_chance: 1, prop_chance: 0 };
  const boxes = props(doc, P);
  assert.ok(boxes.length >= 6);
  for (const [, , z] of boxes) assert.ok(Math.abs(z - 1.5) > 0.3, "on the edge of the road");
});

test("a district's grass takes its tint and the plaza is stone", () => {
  const doc = { legend: {}, tiles: [], districts: [{ box: [0, 0, 2, 2] }, { box: [2, 0, 2, 2] }], hall: [5, 5] };
  const P = { ...LOOK.STREETS, tints: [[0, 0, 0], [10, 0, 0]] }, of = districtOf(doc);
  assert.deepEqual(tileColour(doc, 3, 1, "grass", [100, 100, 100], P, of), [110, 100, 100]);
  assert.deepEqual(tileColour(doc, 0, 0, "grass", [100, 100, 100], P, of), [100, 100, 100]);
  assert.ok(P.plaza.includes(tileColour(doc, 5, 6, "street", [1, 1, 1], P, of)));
});

test("old buildings are greyer and darker and gather more wear than fresh ones", () => {
  const wall = [222, 208, 182];
  const fresh = agedColour(wall, "fresh", LOOK.AGE), old = agedColour(wall, "crumbling", LOOK.AGE);
  assert.ok(old[0] < fresh[0] && old[0] - old[2] < fresh[0] - fresh[2]);
  assert.equal(weathering(0, 0, 1, 3, "fresh", LOOK.AGE, 7).length, 0);
  const worn = weathering(0, 0, 1, 3, "crumbling", LOOK.AGE, 7);
  assert.ok(worn.length > weathering(0, 0, 1, 3, "weathered", LOOK.AGE, 7).length);
  assert.ok(worn.every(([, y]) => y >= 0 && y <= 3.5));
});

const ISLE = { ...LOOK.ISLAND, reach: 2, wobble: 0, wobble_cell: 3 };
const town = (tiles, extra = {}) => ({ legend: { g: "grass", w: "water", s: "street" }, tiles,
  size: [tiles[0].length, tiles.length], buildings: [], warehouses: [], sites: [], hall: null,
  districts: [], trees: [], ...extra });

test("land is only near what is built, so empty margins vanish", () => {
  const doc = town(Array(20).fill("g".repeat(20)), { buildings: [{ lot: [2, 2, 1] }] });
  const l = land(doc, ISLE);
  assert.ok(l.has("2,2") && l.has("4,4"));
  assert.ok(!l.has("5,5") && !l.has("15,15"));
});

test("the rock is deepest in the middle of the outline", () => {
  const l = new Set();
  for (let x = 0; x < 9; x++) for (let z = 0; z < 9; z++) l.add(`${x},${z}`);
  const rock = rockUnder(l, { ...LOOK.ISLAND, jag: 0 });
  const bottom = (bx, bz) => Math.min(...rock.filter(([x, , z]) => x === bx && z === bz).map(([, y, , , h]) => y - h / 2));
  assert.ok(bottom(4.5, 4.5) < bottom(0.5, 0.5) - 2);
});

test("water touching the sky spills or is bank; streets far from buildings are quiet", () => {
  const doc = town(["wwwwwww", "gsssssg", "ggggggg"], { buildings: [{ lot: [0, 2, 1] }] });
  const all = new Set();
  for (let x = 0; x < 7; x++) for (let z = 0; z < 3; z++) all.add(`${x},${z}`);
  const { spills, banks } = coastWater(doc, all, { period: 3, width: 1, offset: 0 });
  assert.equal(spills.length + banks.size, 7);
  assert.ok(spills.every(([, z]) => z === 0));
  const quiet = quietStreets(doc, { serve: 2 });
  assert.ok(!quiet.has("1,1") && quiet.has("5,1"));
});

test("a big open patch is a park with a pond; a small one is not", () => {
  const doc = town(Array(12).fill("g".repeat(12)));
  const all = new Set();
  for (let x = 0; x < 12; x++) for (let z = 0; z < 12; z++) all.add(`${x},${z}`);
  const p = parks(doc, all, new Set(), LOOK.PARKS);
  assert.ok(p.ponds.size > 0 && p.boxes.length > 0);
  const small = new Set(["0,0", "1,0"]);
  assert.equal(parks(doc, small, new Set(), LOOK.PARKS).ponds.size, 0);
});

test("scaffolding has decks, bracing, a crane above the roof and workers", () => {
  const b = { lot: [10, 10, 2], tiers: [{ half: 12, z0: 0, z1: 24 }] };
  const boxes = scaffoldExtras(b, 6, LOOK.SCAFFOLD, LOOK.ROOF_PX, LOOK.PX_PER_UNIT);
  const parts = new Set(boxes.map((x) => x[6]));
  for (const p of ["plank", "brace", "crane", "cable", "vest", "hat"]) assert.ok(parts.has(p), p);
  for (const p of parts) assert.ok(LOOK.SCAFFOLD.colours[p], `colour for ${p}`);
  const roof = (24 + LOOK.ROOF_PX) / LOOK.PX_PER_UNIT;
  assert.ok(boxes.some(([, y, , , h, , p]) => p === "crane" && y + h / 2 > roof + 0.5));
});

test("townsfolk walk streets out and back, never off them", () => {
  const doc = town(["gsssg", "gsgsg", "gsssg"]);
  const walks = folkWalks(doc, { count: 3, steps: 10 });
  assert.equal(walks.length, 3);
  for (const route of walks) {
    for (const [x, z] of route) assert.equal(doc.tiles[z][x], "s");
    for (let t = 0; t < 30; t += 0.37) {
      const [x, z] = folkAt(route, t, 1);
      assert.ok(route.some(([rx, rz]) => Math.abs(rx + 0.5 - x) + Math.abs(rz + 0.5 - z) <= 1 + 1e-9));
    }
  }
  assert.deepEqual(folkWalks(town(["ggg"]), { count: 2, steps: 5 }), []);
});

const harbour = (tiles, lot) => town(tiles, { legend: { g: "grass", w: "water", q: "quay", a: "avenue", d: "dock" },
  warehouses: [{ package: "pkg", lot }] });

test("a port faces the walkable side of its lot, and its water side becomes a slip", () => {
  const top = harbour(["wwwww", "wwwww", "wddww", "wddww", "qqqqq"], [1, 2, 2]);
  assert.deepEqual(portFacing(top, [1, 2, 2]), [0, 1]);
  assert.deepEqual([...portSlips(top, LOOK.WAREHOUSE)].sort(), ["1,2", "2,2"]);
  const left = harbour(["wwaa", "ddag", "ddag", "wwag"], [0, 1, 2]);
  assert.deepEqual(portFacing(left, [0, 1, 2]), [1, 0]);
  assert.deepEqual([...portSlips(left, LOOK.WAREHOUSE)].sort(), ["0,1", "0,2"]);
  const bottom = harbour(["aaaa", "wddw", "wddw"], [1, 1, 2]);
  assert.deepEqual(portFacing(bottom, [1, 1, 2]), [0, -1]);
  assert.deepEqual([...portSlips(bottom, LOOK.WAREHOUSE)].sort(), ["1,2", "2,2"]);
  assert.deepEqual(portFacing(harbour(["ww", "ww"], [0, 0, 2]), [0, 0, 2]), [0, 1]);
});

test("a port's boxes stay on its lot, sit on the water, and turn with its facing", () => {
  const P = LOOK.WAREHOUSE, water = -LOOK.WATER_DROP, eps = 1e-9;
  for (const size of [2, 4]) {
    const lot = [4, 6, size], mid = [4 + size / 2, 6 + size / 2];
    for (const facing of [[0, 1], [0, -1], [1, 0], [-1, 0]]) {
      for (const wet of [true, false]) {
        for (const users of [0, 1, 8, 100]) {
          const boxes = portBoxes(lot, facing, P, water, { wet, users, seed: 7 });
          const at = `${size} ${facing} ${wet ? "wet" : "dry"} ${users}`;
          assert.ok(boxes.length > 20 && boxes.length <= 40, `${boxes.length} boxes, ${at}`);
          for (const [x, y, z, w, h, d, c, part] of boxes) {
            assert.ok(x - w / 2 >= 4 - eps && x + w / 2 <= 4 + size + eps, `${part} x, ${at}`);
            assert.ok(z - d / 2 >= 6 - eps && z + d / 2 <= 6 + size + eps, `${part} z, ${at}`);
            assert.ok(y - h / 2 >= water - 0.05 && y + h / 2 <= P.top * size / P.lot + eps, `${part} y, ${at}`);
            assert.ok(wet || y - h / 2 >= -eps, `${part} below the dry deck, ${at}`);
            assert.ok(w > 0 && h > 0 && d > 0 && Array.isArray(c) && typeof part === "string");
          }
          const boat = boxes.filter((b) => b[7] === "boat");
          assert.equal(boat.length > 0, wet, `boat only when wet, ${at}`);
          // The boat floats on the water side, half a lot from the road; the land door faces the road.
          const toRoad = ([x, , z]) => (facing[0] ? (x - mid[0]) * facing[0] : (z - mid[1]) * facing[1]);
          assert.ok(boat.every((b) => toRoad(b) < 0), `boat for ${at}`);
          const door = boxes.find((b) => b[7] === "door" && b[6] === P.colours.door);
          assert.ok(toRoad(door) > 0, "the land door faces the road");
          const cargo = boxes.filter((b) => b[7] === "cargo");
          assert.equal(cargo.length, 1, `one cargo box, ${at}`);
          assert.equal(cargo[0][6], P.cargo[7 % P.cargo.length]);
        }
      }
    }
  }
});

test("a port's slip scales with its lot, and everything below the deck sits over the slip", () => {
  const P = LOOK.WAREHOUSE, water = -LOOK.WATER_DROP, eps = 1e-9;
  for (const size of [2, 4]) {
    const rows = portRows([0, 0, size], P);
    assert.equal(rows, P.slip * size / P.lot);
    // Facing +z: the water edge is the lot's low-z side, so a box's far edge is z + depth / 2.
    for (const [, y, z, , h, d, , part] of portBoxes([4, 6, size], [0, 1], P, water, { wet: true })) {
      if (y - h / 2 < -eps) assert.ok(z + d / 2 <= 6 + rows + eps, `${part} under the deck, size ${size}`);
    }
  }
  const big = harbour(["wwwwww", "wwwwww", "wddddw", "wddddw", "wddddw", "wddddw", "qqqqqq"], [1, 2, 4]);
  assert.deepEqual([...portSlips(big, P)].sort(), ["1,2", "1,3", "2,2", "2,3", "3,2", "3,3", "4,2", "4,3"]);
});

test("a port's crates count its users, its cargo colour comes from its name, its ridge is dark", () => {
  const P = LOOK.WAREHOUSE, water = -LOOK.WATER_DROP;
  const crates = (users) => portBoxes([0, 0, 2], [0, 1], P, water, { wet: true, users, seed: 0 })
    .filter((b) => b[7] === "crate" && b[6] === P.colours.crate).length;
  assert.deepEqual([0, 1, 2, 3, 4, 7, 8, 100].map(crates), [1, 1, 2, 2, 3, 3, 4, 4]);
  const colourOf = (name) => portBoxes([0, 0, 2], [0, 1], P, water, { seed: nameSeed(name) })
    .find((b) => b[7] === "cargo")[6];
  assert.equal(nameSeed("react"), nameSeed("react"));
  assert.ok(Number.isInteger(nameSeed("react")) && nameSeed("react") >= 0);
  const names = ["react", "numpy", "lodash", "express", "serde", "tokio", "requests", "three"];
  for (const n of names) assert.ok(P.cargo.includes(colourOf(n)));
  assert.ok(new Set(names.map(colourOf)).size > 2, "names spread over the palette");
  for (const rgb of P.cargo) assert.notDeepEqual(rgb, LOOK.ROADS.cycle);
  const far = (a, b) => Math.hypot(...a.map((v, i) => v - b[i])) > 40;
  for (const [name, rgb] of Object.entries(P.colours)) assert.ok(far(rgb, LOOK.ROADS.cycle), `${name} is not cycle red`);
  for (const facing of [[0, 1], [0, -1], [1, 0], [-1, 0]]) {
    const boxes = portBoxes([0, 0, 2], facing, P, water, {});
    const ridge = boxes.filter((b) => b[7] === "roof" && b[6] === P.colours.ridge);
    assert.equal(ridge.length, 1);
    assert.ok(!boxes.some((b) => b[7] === "roof" && b[6] === P.colours.trim), "no cream on the roof");
    const across = (b) => (facing[0] ? b[5] : b[3]);
    const opening = boxes.find((b) => b[6] === P.colours.opening);
    const lintel = boxes.find((b) => b[7] === "door" && b[6] === P.colours.trim);
    assert.ok(across(lintel) <= across(opening) + 1e-9, "the lintel is no wider than the water door");
  }
  assert.equal(P.top, 1.25);
});

test("a port faces where Python says, and old town.json files fall back to its tiles", () => {
  const left = harbour(["wwaa", "ddag", "ddag", "wwag"], [0, 1, 2]);
  assert.deepEqual(portSide(left, left.warehouses[0]), [1, 0]);
  assert.deepEqual(portSide(left, { ...left.warehouses[0], facing: [0, -1] }), [0, -1]);
  for (const bad of [[0, 0], [1, 1], [2, 0], "x", [1]]) {
    assert.deepEqual(portSide(left, { ...left.warehouses[0], facing: bad }), [1, 0], `${bad}`);
  }
  const sent = { ...left, warehouses: [{ package: "pkg", lot: [0, 1, 2], facing: [-1, 0] }] };
  assert.deepEqual([...portSlips(sent, LOOK.WAREHOUSE)].sort(), ["1,1", "1,2"]);
});

test("a port backing onto a bank or a waterfall keeps a dry landing, no slip", () => {
  const top = harbour(["wwwww", "wwwww", "wddww", "wddww", "qqqqq"], [1, 2, 2]);
  const w = top.warehouses[0], P = LOOK.WAREHOUSE;
  const open = { spills: [[0, 0, 0, -1]], banks: new Set(["4,1"]) };
  assert.equal(portWet(top, w, open, P), true);
  assert.deepEqual([...portSlips(top, P, open)].sort(), ["1,2", "2,2"]);
  const fall = { spills: [[2, 1, 0, -1]], banks: new Set() };
  const bank = { spills: [], banks: new Set(["1,1"]) };
  for (const coast of [fall, bank]) {
    assert.equal(portWet(top, w, coast, P), false);
    assert.deepEqual([...portSlips(top, P, coast)], []);
  }
  // The back strip is outside the lot on the side away from the road: here x = 3 for a port facing -x.
  const left = harbour(["ggwg", "gddw", "gddw", "ggwg"], [1, 1, 2]);
  const lw = { ...left.warehouses[0], facing: [-1, 0] };
  assert.equal(portWet(left, lw, { spills: [], banks: new Set(["3,2"]) }, P), false);
  assert.equal(portWet(left, lw, { spills: [], banks: new Set(["0,2", "2,0"]) }, P), true);
  assert.equal(portWet(top, w, undefined, P), true, "no coast known: wet");
  // A rim port backs onto the sky: its slip row runs along the rim, so a fall at either end of
  // that row would open at the slip's lip; a bank there is fine.
  const rim = harbour(["wggg", "ddag", "ddag", "wggg"], [0, 1, 2]);
  const rw = { ...rim.warehouses[0], facing: [1, 0] };
  assert.equal(portWet(rim, rw, { spills: [[0, 0, -1, 0]], banks: new Set(["0,3"]) }, P), false);
  assert.equal(portWet(rim, rw, { spills: [[0, 3, -1, 0]], banks: new Set() }, P), false);
  assert.equal(portWet(rim, rw, { spills: [[1, 0, 0, -1]], banks: new Set(["0,0", "0,3"]) }, P), true);
});
