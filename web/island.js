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
  const out = [], of = districtOf(doc), isle = doc.isle;
  const raw = kindAt(doc), kind = isle ? (x, z) => {
    const k = key(x, z);
    if (!isle.land.has(k)) return undefined;
    if (isle.park.ponds.has(k)) return "water";
    return isle.quiet.has(k) ? "grass" : raw(x, z);
  } : raw;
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

// ---- The organic island: land only near what is built. ----

const key = (x, z) => `${x},${z}`;

// Tiles something stands on: buildings, warehouses, sites and Town Hall.
export function built(doc) {
  const out = new Set();
  const lot = ([x, z, size]) => {
    for (let i = 0; i < size; i++) for (let j = 0; j < size; j++) out.add(key(x + i, z + j));
  };
  for (const b of doc.buildings) lot(b.lot);
  for (const w of doc.warehouses || []) lot(w.lot);
  for (const s of doc.sites || []) out.add(key(s.tile[0], s.tile[1]));
  if (doc.hall) out.add(key(doc.hall[0], doc.hall[1]));
  return out;
}

// Grid distance (8 neighbours) from every tile to the nearest seed, as a Map.
function spread(seeds, inside, limit) {
  const dist = new Map(), queue = [];
  for (const k of seeds) {
    dist.set(k, 0);
    queue.push(k);
  }
  for (let i = 0; i < queue.length; i++) {
    const [x, z] = queue[i].split(",").map(Number), d = dist.get(queue[i]);
    if (d >= limit) continue;
    for (let dx = -1; dx <= 1; dx++) {
      for (let dz = -1; dz <= 1; dz++) {
        const n = key(x + dx, z + dz);
        if ((dx || dz) && inside(x + dx, z + dz) && !dist.has(n)) {
          dist.set(n, d + 1);
          queue.push(n);
        }
      }
    }
  }
  return dist;
}

// Which tiles are land: within reach (plus a blocky noise of up to wobble tiles) of something
// built. Everything else is sky, so empty margins vanish and the coast is irregular.
export function land(doc, U) {
  const [w, d] = doc.size, inside = (x, z) => x >= 0 && z >= 0 && x < w && z < d;
  const dist = spread(built(doc), inside, U.reach + U.wobble);
  const out = new Set();
  for (const [k, dd] of dist) {
    const [x, z] = k.split(",").map(Number);
    const n = rand(Math.floor(x / U.wobble_cell), Math.floor(z / U.wobble_cell), 71);
    if (dd <= U.reach + Math.floor(n * (U.wobble + 1))) out.add(k);
  }
  // Fill the gaps between neighbourhoods: a tile with land on both sides along its row, or
  // along its column, is land too, so the town is one island and the grass between is park.
  for (let size = -1; size !== out.size && size < 1e6;) {   // until a pass adds nothing
    size = out.size;
    const rows = new Map(), cols = new Map();
    for (const k of out) {
      const [x, z] = k.split(",").map(Number);
      const r = rows.get(z) || [x, x], c = cols.get(x) || [z, z];
      rows.set(z, [Math.min(r[0], x), Math.max(r[1], x)]);
      cols.set(x, [Math.min(c[0], z), Math.max(c[1], z)]);
    }
    for (const [z, [x0, x1]] of rows) for (let x = x0; x <= x1; x++) out.add(key(x, z));
    for (const [x, [z0, z1]] of cols) for (let z = z0; z <= z1; z++) out.add(key(x, z));
  }
  return out;
}

// Tiles of land touching the sky, and how far each land tile is from it.
export function fromCoast(landSet, limit = 64) {
  const coast = [...landSet].filter((k) => {
    const [x, z] = k.split(",").map(Number);
    return N4.some(([dx, dz]) => !landSet.has(key(x + dx, z + dz)));
  });
  return spread(coast, (x, z) => landSet.has(key(x, z)), limit);
}

// The rock under the outline: one column per land tile, deeper the further it is from the
// coast, so any shape tapers to a point. Earth on top, stone below, a jagged bottom.
export function rockUnder(landSet, U) {
  const out = [], dist = fromCoast(landSet);
  for (const [k, dd] of dist) {
    const [x, z] = k.split(",").map(Number);
    const deep = U.top + U.lip + dd * U.slope * (0.75 + rand(x, z, 81) * U.jag);
    const earth = Math.min(deep, U.earth_depth);
    out.push([x + 0.5, -U.top - earth / 2, z + 0.5, 1, earth, 1, pickOf(U.earth, rand(x, z, 82))]);
    if (deep > earth + U.top) {
      const h = deep - earth - U.top;
      out.push([x + 0.5, -U.top - earth - h / 2, z + 0.5, 1, h, 1, pickOf(U.stone, rand(x, z, 83))]);
    }
  }
  return out;
}

export function rockDepth(landSet, U) {
  const boxes = rockUnder(landSet, U);
  return boxes.length ? undersideBottom(boxes) : 1;
}

// Water on land next to the sky pours over: a fall every period tiles along the coast, the rest
// is a grassy bank. Returns { spills: [x, z, dx, dz], banks: Set }.
export function coastWater(doc, landSet, W) {
  const spills = [], banks = new Set(), kind = kindAt(doc);
  for (const k of landSet) {
    const [x, z] = k.split(",").map(Number);
    if (kind(x, z) !== "water") continue;
    const out = N4.find(([dx, dz]) => !landSet.has(key(x + dx, z + dz)));
    if (!out) continue;
    if ((x + z + W.offset) % W.period < W.width) spills.push([x, z, out[0], out[1]]);
    else banks.add(k);
  }
  return { spills, banks };
}

// Streets nothing stands beside are drawn as grass: they lead nowhere.
export function quietStreets(doc, S) {
  const [w, d] = doc.size, inside = (x, z) => x >= 0 && z >= 0 && x < w && z < d;
  const near = spread(built(doc), inside, S.serve);
  const out = new Set(), kind = kindAt(doc);
  for (let z = 0; z < d; z++) {
    for (let x = 0; x < w; x++) {
      const k = kind(x, z);
      if ((k === "street" || k === "avenue") && !near.has(key(x, z))) out.add(key(x, z));
    }
  }
  return out;
}

// Big patches of open grass become parks: a hedge round the edge and a pond in the middle.
// Returns { ponds: Set, boxes }.
export function parks(doc, landSet, quiet, P) {
  const kind = kindAt(doc), trees = doc.treeSet || new Set();
  const open = (x, z) => landSet.has(key(x, z)) && (kind(x, z) === "grass" || quiet.has(key(x, z)));
  const seen = new Set(), ponds = new Set(), boxes = [];
  for (const start of landSet) {
    const [sx, sz] = start.split(",").map(Number);
    if (seen.has(start) || !open(sx, sz)) continue;
    const patch = [start];
    seen.add(start);
    for (let i = 0; i < patch.length; i++) {
      const [x, z] = patch[i].split(",").map(Number);
      for (const [dx, dz] of N4) {
        const n = key(x + dx, z + dz);
        if (!seen.has(n) && open(x + dx, z + dz)) {
          seen.add(n);
          patch.push(n);
        }
      }
    }
    if (patch.length < P.min_tiles) continue;
    const inPatch = new Set(patch);
    const depth = spread(patch.filter((k) => {
      const [x, z] = k.split(",").map(Number);
      return N4.some(([dx, dz]) => !inPatch.has(key(x + dx, z + dz)));
    }), (x, z) => inPatch.has(key(x, z)), 64);
    let middle = start, best = -1;
    for (const [k, dd] of depth) if (dd > best || (dd === best && k < middle)) [middle, best] = [k, dd];
    const r = Math.min(P.pond_radius, best - 2);
    const [mx, mz] = middle.split(",").map(Number);
    for (const k of patch) {
      const [x, z] = k.split(",").map(Number);
      if (r >= 1 && Math.hypot(x - mx, z - mz) <= r + 0.3) ponds.add(k);
      else if (depth.get(k) === 0 && !trees.has(k)) {
        boxes.push([x + 0.5, P.hedge / 2, z + 0.5, 0.9, P.hedge, 0.9, pickOf(P.hedge_colours, rand(x, z, 91))]);
      } else if (depth.get(k) === Math.max(1, r + 1) && rand(x, z, 92) < P.bench_chance) {
        boxes.push([x + 0.5, 0.06, z + 0.5, 0.42, 0.12, 0.14, P.bench]);
      }
    }
  }
  return { ponds, boxes };
}

// ---- Real scaffolding: decks, pixel bracing, a crane and workers. ----

// Boxes [x, y, z, w, h, d, part] added to the poles and rails of live.scaffoldBoxes: plank
// decks inside the poles, zig-zag cross-bracing on the two faces the camera sees, a little
// crane on the roof and a couple of workers on the planks. part names a colour in LOOK.SCAFFOLD.
export function scaffoldExtras(b, halfW, S, roofPx, pxPerUnit) {
  const [x, z, size] = b.lot, cx = x + size / 2, cz = z + size / 2;
  const top = b.tiers[b.tiers.length - 1], side = b.tiers[0].half / halfW;
  const hPx = top.z1 + roofPx + S.over_px, h = hPx / pxPerUnit;
  const n = Math.max(1, Math.round(hPx / S.rail_every_px)), off = side / 2 + S.gap;
  const span = side + 2 * S.gap, mid = side / 2 + S.gap / 2, out = [];
  for (let i = 1; i <= n; i += 2) {
    const y = (h * i) / n - S.rail;
    out.push([cx, y, cz + mid, span, S.plank, S.gap, "plank"], [cx, y, cz - mid, span, S.plank, S.gap, "plank"],
      [cx + mid, y, cz, S.gap, S.plank, span, "plank"], [cx - mid, y, cz, S.gap, S.plank, span, "plank"]);
  }
  for (let i = 0; i < n; i++) {
    const y0 = (h * i) / n, y1 = (h * (i + 1)) / n, flip = i % 2 ? -1 : 1;
    for (let k = 0; k <= S.brace_steps; k++) {
      const t = k / S.brace_steps, along = (t - 0.5) * 2 * off * flip, y = y0 + (y1 - y0) * t;
      out.push([cx + along, y, cz + off, S.brace, S.brace, S.brace, "brace"],
        [cx + off, y, cz - along, S.brace, S.brace, S.brace, "brace"]);
    }
  }
  // The crane: a mast on the back corner of the roof, a jib out over the front, a hook below.
  const roof = (top.z1 + roofPx) / pxPerUnit, topSide = top.half / halfW;
  const mx = cx - topSide / 4, mz = cz - topSide / 4, mastTop = roof + S.crane_height;
  out.push([mx, roof + S.crane_height / 2, mz, S.mast, S.crane_height, S.mast, "crane"]);
  out.push([mx + S.jib / 2 - S.counter, mastTop, mz, S.jib, S.mast * 0.8, S.mast * 0.8, "crane"]);
  out.push([mx - S.counter, mastTop - S.mast, mz, S.mast * 1.6, S.mast * 1.4, S.mast * 1.6, "weight"]);
  const hookX = mx + S.jib - S.counter - S.mast;
  out.push([hookX, mastTop - S.drop / 2, mz, S.cable, S.drop, S.cable, "cable"]);
  out.push([hookX, mastTop - S.drop - S.hook / 2, mz, S.hook * 1.6, S.hook, S.hook * 1.6, "load"]);
  // Workers on the first two decks of the front face.
  for (let k = 0; k < Math.min(2, Math.ceil(n / 2)); k++) {
    const y = (h * (1 + 2 * k)) / n - S.rail + S.plank / 2;
    const wx = cx + (k ? -0.25 : 0.2) * side, wz = cz + mid;
    out.push([wx, y + S.worker * 0.8, wz, S.worker * 0.7, S.worker * 1.6, S.worker * 0.5, "vest"],
      [wx, y + S.worker * 1.9, wz, S.worker * 0.55, S.worker * 0.55, S.worker * 0.55, "skin"],
      [wx, y + S.worker * 2.25, wz, S.worker * 0.7, S.worker * 0.2, S.worker * 0.7, "hat"]);
  }
  return out;
}

// ---- Townsfolk: a few people out for a walk. Decoration, no data. ----

// For each walker, a ping-pong route of street tiles from a random start: a random walk that
// never steps back where it just came from unless it must.
export function folkWalks(doc, F) {
  const isle = doc.isle, kind = kindAt(doc);
  const ok = (x, z) => {
    const k = key(x, z), t = kind(x, z);
    return (t === "street" || t === "avenue") && (!isle || (isle.land.has(k) && !isle.quiet.has(k)));
  };
  const streets = [];
  doc.tiles.forEach((row, z) => {
    for (let x = 0; x < row.length; x++) if (ok(x, z)) streets.push([x, z]);
  });
  if (!streets.length) return [];
  const walks = [];
  for (let i = 0; i < F.count; i++) {
    let at = streets[Math.floor(rand(i, 0, 101) * streets.length)], prev = null;
    const route = [at];
    for (let s = 0; s < F.steps; s++) {
      const next = N4.map(([dx, dz]) => [at[0] + dx, at[1] + dz]).filter(([x, z]) => ok(x, z));
      const fresh = next.filter((n) => !prev || n[0] !== prev[0] || n[1] !== prev[1]);
      const pickFrom = fresh.length ? fresh : next;
      if (!pickFrom.length) break;
      prev = at;
      at = pickFrom[Math.floor(rand(i, s, 102) * pickFrom.length)];
      route.push(at);
    }
    walks.push(route);
  }
  return walks;
}

// Where a walker is at time t (seconds): [x, z, facing radians], walking its route out and back.
export function folkAt(route, t, speed) {
  if (route.length < 2) return [route[0][0] + 0.5, route[0][1] + 0.5, 0];
  const legs = route.length - 1, pos = (t * speed) % (2 * legs);
  const along = pos < legs ? pos : 2 * legs - pos, i = Math.min(legs - 1, Math.floor(along));
  const f = along - i, [ax, az] = route[i], [bx, bz] = route[i + 1];
  const back = pos >= legs, dx = (bx - ax) * (back ? -1 : 1), dz = (bz - az) * (back ? -1 : 1);
  return [ax + 0.5 + (bx - ax) * f, az + 0.5 + (bz - az) * f, Math.atan2(dx, dz)];
}

// Which way a port (warehouse) faces: toward the side of its lot [x, z, size] whose outside
// strip is walkable (the quay or avenue its roads arrive on). Its back is the open water or
// the sky. [dx, dz]; [0, 1] when no side is walkable.
export function portFacing(doc, [x, z, size]) {
  const kind = kindAt(doc);
  let best = [0, 1], most = 0;
  for (const [dx, dz] of N4) {
    let walk = 0;
    for (let i = 0; i < size; i++) {
      const tx = dx > 0 ? x + size : dx < 0 ? x - 1 : x + i;
      const tz = dz > 0 ? z + size : dz < 0 ? z - 1 : z + i;
      if (WALK.has(kind(tx, tz))) walk++;
    }
    if (walk > most) [best, most] = [[dx, dz], walk];
  }
  return best;
}

// Which way port w faces: the [dx, dz] Python sent (w.facing), or for an older town.json
// without one, portFacing's guess from the tiles.
export function portSide(doc, w) {
  const f = w.facing;
  const ok = Array.isArray(f) && N4.some(([dx, dz]) => f[0] === dx && f[1] === dz);
  return ok ? [f[0], f[1]] : portFacing(doc, w.lot);
}

// Grid position of a port's local point: d from the lot's water edge toward its road edge, u
// across it toward +x or +z. Returns [x, z].
function portPoint([x, z, size], [fx, fz], u, d) {
  const along = (lo, f) => (f > 0 ? lo + d : lo + size - d);
  return fx ? [along(x, fx), z + u] : [x + u, along(z, fz)];
}

// Whether port w gets a water slip: not when the strip just outside its lot, on the side away
// from the road, holds a waterfall's spill or a bank, nor when a spill sits at either end of
// its slip rows (a rim port's slip runs along the rim), so no slip opens at a fall's lip.
// coast is coastWater's answer, P = LOOK.WAREHOUSE. Without a coast every port is wet.
// How many rows of a port's lot are slip: P.slip on a lot of P.lot, scaled with the lot.
export function portRows(lot, P) {
  return Math.round(P.slip * lot[2] / P.lot);
}

export function portWet(doc, w, coast, P) {
  if (!coast) return true;
  const [x, z, size] = w.lot, f = portSide(doc, w), [fx, fz] = f;
  const spilling = new Set(coast.spills.map(([sx, sz]) => key(sx, sz)));
  for (let i = 0; i < size; i++) {
    const t = fx ? key(fx > 0 ? x - 1 : x + size, z + i) : key(x + i, fz > 0 ? z - 1 : z + size);
    if (spilling.has(t) || coast.banks.has(t)) return false;
  }
  for (let d = 0; d < portRows(w.lot, P); d++) {
    for (const u of [-0.5, size + 0.5]) {
      const [tx, tz] = portPoint(w.lot, f, u, d + 0.5);
      if (spilling.has(key(Math.floor(tx), Math.floor(tz)))) return false;
    }
  }
  return true;
}

// The tiles of each wet port drawn as water: portRows rows on its water side. A Set of "x,z".
export function portSlips(doc, P, coast) {
  const out = new Set();
  for (const w of doc.warehouses || []) {
    if (!portWet(doc, w, coast, P)) continue;
    const lot = w.lot, f = portSide(doc, w);
    for (let d = 0; d < portRows(lot, P); d++) {
      for (let u = 0; u < lot[2]; u++) {
        const [x, z] = portPoint(lot, f, u + 0.5, d + 0.5);
        out.add(key(Math.floor(x), Math.floor(z)));
      }
    }
  }
  return out;
}

// A stable small number from a name (FNV-1a), so a package keeps its look between runs.
export function nameSeed(name) {
  let h = 2166136261;
  for (const ch of String(name)) h = Math.imul(h ^ ch.codePointAt(0), 16777619) >>> 0;
  return h;
}

// A port's boxes [x, y, z, width, height, depth, rgb, part] on lot [x, z, size] facing
// [dx, dz], from P = LOOK.WAREHOUSE. water is the water's surface height. A dry port (no slip)
// has no boat and stands its piles on the deck; users picks 1 to 4 crates, seed the cargo colour.
export function portBoxes(lot, facing, P, water, { wet = true, users = 1, seed = 0 } = {}) {
  const k = lot[2] / P.lot;
  const box = (part, rgb, [u0, u1, y0, y1, d0, d1]) => {
    const bottom = y0 === "water" ? (wet ? water : 0) : y0;
    const [ax, az] = portPoint(lot, facing, u0 * k, d0 * k);
    const [bx, bz] = portPoint(lot, facing, u1 * k, d1 * k);
    return [(ax + bx) / 2, (bottom + y1) / 2, (az + bz) / 2, Math.abs(bx - ax), y1 - bottom,
      Math.abs(bz - az), rgb, part];
  };
  const kind = wet ? "wet" : "dry";
  const out = P.parts.filter((p) => !p[8] || p[8] === kind)
    .map(([part, c, ...at]) => box(part, P.colours[c], at.slice(0, 6)));
  const crates = Math.min(P.crates.length, 1 + Math.floor(Math.log2(Math.max(1, users))));
  for (const slot of P.crates.slice(0, crates)) out.push(box("crate", P.colours.crate, slot));
  out.push(box("cargo", P.cargo[seed % P.cargo.length], P.cargo_slot));
  return out;
}
