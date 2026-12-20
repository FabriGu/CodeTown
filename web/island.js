// The island the town stands on, and the sky round it: decoration only, no data. Every function
// returns plain boxes [x, y, z, width, height, depth, rgb] so town3d.js can instance them and
// node can test them. Sizes come from look.js; size is the town's [width, depth] in tiles.

// A repeatable number in [0, 1) for a grid cell, so the island looks the same every load.
export function rand(x, y, salt = 0) {
  let h = (Math.imul(x | 0, 73856093) ^ Math.imul(y | 0, 19349663) ^ Math.imul(salt + 1, 83492791)) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

const pickOf = (list, r) => list[Math.min(list.length - 1, Math.floor(r * list.length))];

// The rock under the land: rings of blocks, each layer smaller than the one above, ending in a
// point. Only a ring is drawn per layer (the camera never looks from below), each block hanging
// a little lower than the layer so the underside reads as rock, not a stepped pyramid.
export function underside([w, d], U) {
  const out = [];
  const cx = w / 2, cz = d / 2;
  let hw = w / 2, hd = d / 2, top = -U.top;
  for (let layer = 0; hw > U.block / 2 && hd > U.block / 2; layer++) {
    const h = U.layer * (1 + layer * U.grow);
    const colours = layer < U.earth_layers ? U.earth : U.stone;
    const ring = U.block * U.ring;
    for (let x = cx - hw; x < cx + hw - 1e-6; x += U.block) {
      for (let z = cz - hd; z < cz + hd - 1e-6; z += U.block) {
        const bw = Math.min(U.block, cx + hw - x), bd = Math.min(U.block, cz + hd - z);
        const edge = Math.min(x - (cx - hw), cx + hw - x - bw, z - (cz - hd), cz + hd - z - bd);
        if (edge >= ring) continue;
        const r = rand(Math.round(x * 4), Math.round(z * 4), layer);
        const bh = h * (1 + r * U.jag);
        out.push([x + bw / 2, top - bh / 2, z + bd / 2, bw, bh, bd, pickOf(colours, rand(x * 7, z * 3, layer + 9))]);
      }
    }
    top -= h;
    const shrink = U.taper * (1 + layer * U.taper_grow);
    hw -= shrink * (w / Math.max(w, d));
    hd -= shrink * (d / Math.max(w, d));
  }
  out.push([cx, top - U.layer, cz, U.block, U.layer * 2, U.block, U.stone[0]]);
  return out;
}

// How far below the land the island's point is: where waterfalls fade out and the frame ends.
export function depth(size, U) {
  return undersideBottom(underside(size, U));
}

function undersideBottom(boxes) {
  return -Math.min(...boxes.map(([, y, , , h]) => y - h / 2));
}

// Water on the island's very edge spills over in falls `width` tiles wide every `period` tiles;
// the rest of the edge is a grassy bank, so the canals look held in. Returns
// [x, z, dx, dz] per spilling tile, (dx, dz) pointing out over the edge.
export function spills(tiles, legend, W) {
  const d = tiles.length, w = d ? tiles[0].length : 0, out = [];
  const water = (x, z) => legend[tiles[z][x]] === "water";
  const edge = (x, z, dx, dz, along) => {
    if (water(x, z) && along % W.period < W.width) out.push([x, z, dx, dz]);
  };
  for (let x = 0; x < w; x++) {
    edge(x, 0, 0, -1, x + W.offset);
    if (d > 1) edge(x, d - 1, 0, 1, x + W.offset);
  }
  for (let z = 1; z < d - 1; z++) {
    edge(0, z, -1, 0, z + W.offset);
    if (w > 1) edge(w - 1, z, 1, 0, z + W.offset);
  }
  return out;
}

// Edge water that does not spill: drawn as bank so falls come out of gaps in it.
export function banks(tiles, legend, W) {
  const d = tiles.length, w = d ? tiles[0].length : 0;
  const spilling = new Set(spills(tiles, legend, W).map(([x, z]) => `${x},${z}`));
  const out = [];
  for (let z = 0; z < d; z++) {
    for (let x = 0; x < w; x++) {
      const onEdge = x === 0 || z === 0 || x === w - 1 || z === d - 1;
      if (onEdge && legend[tiles[z][x]] === "water" && !spilling.has(`${x},${z}`)) out.push([x, z]);
    }
  }
  return out;
}

// One falling sheet per spill: segments that fade from water to sky as they fall, so the
// fall vanishes into the void. Moving streaks and mist are animated by town3d.js.
export function falls(spillList, fall, W) {
  const out = [];
  const n = Math.max(1, Math.round(fall / W.segment));
  for (const [x, z, dx, dz] of spillList) {
    const ox = x + 0.5 + dx * (0.5 + W.thickness / 2), oz = z + 0.5 + dz * (0.5 + W.thickness / 2);
    const sx = dx ? W.thickness : 1, sz = dz ? W.thickness : 1;
    for (let i = 0; i < n; i++) {
      const f = i / n, c = W.water.map((v, k) => Math.round(v + (W.fade[k] - v) * f));
      const y = -W.lip - (i + 0.5) * (fall / n);
      out.push([ox, y, oz, sx, fall / n + 0.01, sz, c]);
    }
  }
  return out;
}

// Clouds: a few flat clumps of boxes scattered round and below the island.
export function clouds([w, d], C) {
  const out = [], span = Math.max(w, d);
  for (let i = 0; i < C.count; i++) {
    const a = rand(i, 1, 5) * Math.PI * 2, r = span * (C.near + rand(i, 2, 5) * (C.far - C.near));
    const x = w / 2 + Math.cos(a) * r, z = d / 2 + Math.sin(a) * r;
    const y = C.low + rand(i, 3, 5) * (C.high - C.low);
    const size = C.size * (0.6 + rand(i, 4, 5));
    for (let k = 0; k < C.puffs; k++) {
      const px = (rand(i, k, 6) - 0.5) * size * 2.2, pz = (rand(i, k, 7) - 0.5) * size;
      const s = size * (0.5 + rand(i, k, 8) * 0.6);
      out.push([x + px, y + rand(i, k, 9) * s * 0.3, z + pz, s * 1.6, s * 0.45, s,
        pickOf(C.colours, rand(i, k, 10))]);
    }
  }
  return out;
}

// Small floating rocks round the island: a grass cap on a short tapering stack of stone.
export function rocks([w, d], R, U) {
  const out = [], span = Math.max(w, d);
  for (let i = 0; i < R.count; i++) {
    const a = rand(i, 1, 21) * Math.PI * 2, r = span * (R.near + rand(i, 2, 21) * (R.far - R.near));
    const x = w / 2 + Math.cos(a) * r, z = d / 2 + Math.sin(a) * r;
    const y = R.low + rand(i, 3, 21) * (R.high - R.low);
    let s = R.size * (0.5 + rand(i, 4, 21));
    out.push([x, y, z, s, s * 0.25, s, R.grass]);
    let top = y - s * 0.125;
    for (let k = 0; s > 0.25; k++) {
      const h = s * 0.5;
      out.push([x, top - h / 2, z, s, h, s, pickOf(k ? U.stone : U.earth, rand(i, k, 22))]);
      top -= h;
      s *= 0.62;
    }
  }
  return out;
}

// A vertical gradient for the sky: stops are [where 0 top to 1 bottom, rgb].
export function skyColour(stops, t) {
  for (let i = 1; i < stops.length; i++) {
    const [t1, c1] = stops[i], [t0, c0] = stops[i - 1];
    if (t <= t1) {
      const f = t1 > t0 ? (t - t0) / (t1 - t0) : 0;
      return c0.map((v, k) => Math.round(v + (c1[k] - v) * f));
    }
  }
  return stops[stops.length - 1][1];
}

// Planks and rails for each bridge tile [x, z]; the river runs along z, so the street along x.
export function bridgeBoxes(list, B) {
  const out = [];
  for (const [x, z] of list) {
    const alongX = true, cx = x + 0.5, cz = z + 0.5;
    out.push([cx, B.deck / 2, cz, 1.2, B.deck, 1.2, B.wood]);
    for (const side of [-1, 1]) {
      const rx = alongX ? cx : cx + side * B.inset, rz = alongX ? cz + side * B.inset : cz;
      out.push([rx, B.deck + B.rail_height, rz, alongX ? 1.2 : B.rail, B.rail, alongX ? B.rail : 1.2, B.rail_colour]);
      for (const k of [-0.5, 0, 0.5]) {
        out.push([rx + (alongX ? k : 0), B.deck + B.rail_height / 2, rz + (alongX ? 0 : k),
          B.rail, B.rail_height, B.rail, B.rail_colour]);
      }
    }
  }
  return out;
}

// What a tile is, by grid position; undefined off the map.
const kindAt = (doc) => (x, z) => doc.legend[doc.tiles[z]?.[x]];
const WALK = new Set(["street", "avenue", "quay"]);
const N4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];

// Which district box each tile is in, so its grass can take the district's tint.
export function districtOf(doc) {
  const of = new Map();
  doc.districts.forEach((d, i) => {
    if (!d.box) return;
    const [bx, bz, w, h] = d.box;
    for (let x = bx; x < bx + w; x++) for (let z = bz; z < bz + h; z++) of.set(`${x},${z}`, i);
  });
  return of;
}

// The ground colour a tile is drawn in: paving on streets, a stone plaza round Town Hall, a
// tint per district on grass. base is the look's ground colour for the tile's kind.
export function tileColour(doc, x, z, kind, base, P, of) {
  if (doc.hall && Math.max(Math.abs(x - doc.hall[0]), Math.abs(z - doc.hall[1])) <= P.plaza_radius
    && WALK.has(kind)) {
    return (x + z) % 2 ? P.plaza[0] : P.plaza[1];
  }
  if (kind === "street" || kind === "avenue") {
    const k = (x + z) % 2 ? 1 : P.cobble;
    return base.map((v) => Math.round(v * k));
  }
  if (kind === "grass" && of.has(`${x},${z}`)) {
    const t = P.tints[of.get(`${x},${z}`) % P.tints.length];
    return base.map((v, i) => Math.max(0, Math.min(255, v + t[i])));
  }
  return base;
}

// Kerbs, lamp posts, fences round each district, and benches, crates and barrels.
export function props(doc, P) {
  const out = [], kind = kindAt(doc), of = districtOf(doc);
  const [w, d] = doc.size;
  for (let z = 0; z < d; z++) {
    for (let x = 0; x < w; x++) {
      const k = kind(x, z);
      if (k === "street" || k === "avenue") {
        for (const [dx, dz] of N4) {
          const n = kind(x + dx, z + dz);
          if (n === undefined || WALK.has(n) || n === "water") continue;
          out.push([x + 0.5 + dx * 0.46, P.kerb / 2, z + 0.5 + dz * 0.46, dx ? 0.08 : 1, P.kerb,
            dz ? 0.08 : 1, P.kerb_colour]);
          if (rand(x, z, 31 + dx * 3 + dz) < P.lamp_chance) {
            const lx = x + 0.5 + dx * 0.38, lz = z + 0.5 + dz * 0.38;
            out.push([lx, P.lamp_height / 2, lz, P.lamp_pole, P.lamp_height, P.lamp_pole, P.lamp_post]);
            out.push([lx, P.lamp_height + P.lamp_head / 2, lz, P.lamp_head, P.lamp_head, P.lamp_head, P.lamp_light]);
          }
        }
      } else if (k === "grass" && !doc.treeSet?.has(`${x},${z}`)) {
        const byStreet = N4.some(([dx, dz]) => kind(x + dx, z + dz) === "street");
        const r = rand(x, z, 41);
        if (byStreet && r < P.prop_chance) {
          const [sx, sy, sz, c] = P.things[Math.floor(rand(x, z, 42) * P.things.length)];
          out.push([x + 0.5, sy / 2, z + 0.5, sx, sy, sz, c]);
        }
      }
    }
  }
  // A low fence along every district's edge, where the edge is open grass.
  doc.districts.forEach((dist) => {
    if (!dist.box) return;
    const [bx, bz, bw, bh] = dist.box, F = P.fence;
    const run = (x0, z0, dx, dz, n, ox, oz) => {
      for (let i = 0; i < n; i++) {
        const x = x0 + dx * i, z = z0 + dz * i;
        if (kind(x, z) !== "grass") continue;
        const cx = x + 0.5 + ox * 0.45, cz = z + 0.5 + oz * 0.45;
        out.push([cx, F.height * 0.7, cz, dx ? 1 : F.rail, F.rail, dz ? 1 : F.rail, F.colour]);
        out.push([cx - dx * 0.5, F.height / 2, cz - dz * 0.5, F.post, F.height, F.post, F.colour]);
      }
    };
    run(bx, bz, 1, 0, bw, 0, -1);
    run(bx, bz + bh - 1, 1, 0, bw, 0, 1);
    run(bx, bz, 0, 1, bh, -1, 0);
    run(bx + bw - 1, bz, 0, 1, bh, 1, 0);
  });
  return out;
}

// A wall colour aged by stage: desaturated toward grey and darkened. A = LOOK.AGE.
export function agedColour(rgb, stage, A) {
  const s = A[stage] || A.fresh, grey = (rgb[0] + rgb[1] + rgb[2]) / 3;
  return rgb.map((v) => Math.max(0, Math.min(255, Math.round((v + (grey - v) * s.desat) * s.dark))));
}

// What age leaves on a building: cracks up its walls, moss at its foot and on its roof edge,
// and for a crumbling one missing bricks near the top and rubble round its base. cx, cz is its
// middle, side the tier's footprint, y0 to top the tier's height, seed anything stable for the
// tier; foot says it stands on the ground (moss and rubble round it).
export function weathering(cx, cz, side, top, stage, A, seed, y0 = 0, foot = true) {
  const s = A[stage] || A.fresh, out = [], half = side / 2, tall = top - y0;
  const r = (k) => rand(seed, k, 61);
  for (let i = 0; i < s.cracks; i++) {
    const h = tall * (0.25 + r(i) * 0.45), y = y0 + tall * (0.2 + r(i + 20) * 0.6);
    const along = (r(i + 40) - 0.5) * side * 0.8, face = i % 2;
    out.push(face ? [cx + half + 0.005, y, cz + along, 0.02, h, A.crack_width, A.crack]
      : [cx + along, y, cz + half + 0.005, A.crack_width, h, 0.02, A.crack]);
  }
  for (let i = 0; i < s.moss; i++) {
    const a = r(i + 60) * 4, edge = Math.floor(a), t = (a - edge - 0.5) * side;
    const [dx, dz] = [[1, 0], [-1, 0], [0, 1], [0, -1]][edge];
    const m = A.moss_size * (0.6 + r(i + 80));
    const onRoof = !foot || i % 3 === 0;
    out.push([cx + dx * half + (dz ? t : 0), onRoof ? top : m / 2, cz + dz * half + (dx ? t : 0),
      m, m * (onRoof ? 0.5 : 1.4), m, A.moss[i % A.moss.length]]);
  }
  for (let i = 0; i < s.holes; i++) {
    const y = y0 + tall * (0.3 + r(i + 100) * 0.65), along = (r(i + 120) - 0.5) * side * 0.85;
    const hw = A.hole * (0.7 + r(i + 140)), face = i % 2;
    out.push(face ? [cx + half, y, cz + along, 0.06, hw * 0.6, hw, A.hole_colour]
      : [cx + along, y, cz + half, hw, hw * 0.6, 0.06, A.hole_colour]);
  }
  for (let i = 0; i < (foot ? s.rubble : 0); i++) {
    const a = r(i + 160) * Math.PI * 2, d = half + 0.08 + r(i + 180) * 0.3;
    const k = A.rubble_size * (0.5 + r(i + 200));
    out.push([cx + Math.cos(a) * d, k / 2, cz + Math.sin(a) * d, k, k, k,
      A.rubble[i % A.rubble.length]]);
  }
  return out;
}
