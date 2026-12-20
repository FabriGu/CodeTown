import { test } from "node:test";
import assert from "node:assert/strict";
import { underside, depth, spills, banks, falls, skyColour, clouds, rocks, bridgeBoxes, props, districtOf, tileColour, agedColour, weathering } from "./island.js";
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
