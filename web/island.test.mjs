import { test } from "node:test";
import assert from "node:assert/strict";
import { underside, depth, spills, banks, falls, skyColour, clouds, rocks, bridgeBoxes } from "./island.js";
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
