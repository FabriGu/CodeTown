// The 3D town: built once from /town.json and orbited with the mouse. Every colour and size
// comes from look.js; Python sends only meanings.

import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import * as LOOK from "./look.js";
import * as L from "./live.js";
import { transit, stations } from "./transit.js";
import * as I from "./island.js";

const NEEDED = ["PX_PER_UNIT", "BACKGROUND", "FACES", "GROUND", "TILE_THICKNESS", "WATER_DROP",
  "TREE", "WALLS", "ALTERNATE_SHADE", "AMBER", "ROOFS", "ROOF_PX", "FOCUS_ROOF", "GLASS",
  "WINDOW", "WEED", "FIRE", "WAREHOUSE", "ROADS", "ROAD_LIFT", "LINES", "TRANSIT", "DITHER",
  "CAMERA", "LABEL", "SCARVES", "CLAWD", "POSES", "SCAFFOLD", "SITE", "FLAG", "HALL", "DROP", "PULSE",
  "SKY", "ISLAND", "FALLS", "CLOUDS", "ROCKS", "BRIDGE", "STREETS", "AGE", "PARKS", "FOLK"];
const proj = new THREE.Vector3(), goal = new THREE.Vector3(), offset = new THREE.Vector3(),
  delta = new THREE.Vector3(), world = new THREE.Vector3();
const dropM = new THREE.Matrix4(), dropP = new THREE.Vector3(), dropS = new THREE.Vector3(),
  dropQ = new THREE.Quaternion();
const FIRE = "won't parse";
const ABANDONED = "abandoned";
const HINT = "/ find   ? key   drag orbit   right-drag pan   scroll zoom   click inspect   Esc clear";

const $ = (id) => document.getElementById(id);
const px = (p) => p / LOOK.PX_PER_UNIT;
const view = { doc: null, scene: null, townGroup: null, liveGroup: null, box: null, walls: null,
  windows: null, fire: null, warehouses: null, roadMeshes: [], strip: null, disc: null,
  dither: null, selected: null, live: null, flow: null, staticFires: [], folk: null, clouds: null, rocks: null,
  offset: 0, clawds: new Map(), scaffoldMesh: null, sitesMesh: null, flagsMesh: null,
  source: null, mode: L.AUTO, flight: null, centres: null, places: null, home: null, labels: new Map(), labelsShown: 0, controls: null,
  drops: new Map(), dropBases: new Map(), pulses: new Map(), scaffolded: new Set(), edits: {}, townFetchId: 0, reconnectTimer: null };

const town3d = {
  ready: false, error: null, live: false,
  missing: NEEDED.filter((key) => !(key in LOOK)),
  buildings: 0, warehouses: 0, roads: 0, lit: 0, focused: [], dimmed: 0, build_ms: 0, fps: 0,
};
function modeString(mode) {
  return mode.kind === "follow" ? `follow ${mode.n}` : mode.kind;
}

town3d.report = () => ({
  ready: town3d.ready, error: town3d.error, missing: [...town3d.missing],
  buildings: town3d.buildings, warehouses: town3d.warehouses, roads: town3d.roads, lit: town3d.lit,
  focused: [...town3d.focused], dimmed: town3d.dimmed,
  inspector: $("inspector").hidden ? null : $("inspect-title").textContent,
  build_ms: town3d.build_ms, fps: Math.round(town3d.fps),
  clawds: view.clawds.size,
  scaffolded: Object.keys(view.live?.scaffold || {}).length,
  sites: (view.live?.sites || []).length,
  flags: (view.live?.flags || []).length,
  poses: Object.fromEntries([...(view.live?.clawds || new Map()).values()].map((r) => [r.id, r.pose])),
  live: town3d.live,
  scaffold_boxes: view.scaffoldMesh ? view.scaffoldMesh.count : 0,
  burning: town3d.burning || 0,
  folk: view.folk ? view.folk.userData.walks.map((r) => r.length) : [],
  mode: modeString(view.mode),
  labels: view.labelsShown,
  line1: $("line1").textContent,
  line2: $("line2").textContent,
  line3: $("line3").textContent,
  version: view.doc?.version ?? null,
  dropping: view.drops.size,
  at_hall: [...(view.live?.clawds || new Map()).values()]
    .filter((r) => L.restingAtHall(r, view.doc?.hall)).length,
});
window.town3d = town3d;

// k darkens or brightens as drawtown's shade() does on sRGB values.
function colour(rgb, k = 1) {
  return new THREE.Color().setRGB(rgb[0] / 255, rgb[1] / 255, rgb[2] / 255, THREE.SRGBColorSpace)
    .multiplyScalar(Math.pow(k, 2.2));
}

function pick(list, x, y) {
  return list[(((x * 73856093) ^ (y * 19349663)) >>> 0) % list.length];
}

function show(text) {
  const box = $("message");
  box.textContent = text;
  box.hidden = false;
}

// One unit box whose faces are shaded like the pixel town's walls, so the scene needs no lights.
function shadedBox() {
  const box = new THREE.BoxGeometry(1, 1, 1);
  const F = LOOK.FACES;
  const faces = [F.px, F.nx, F.top, F.bottom, F.pz, F.nz];
  const shades = new Float32Array(24 * 3);
  for (let v = 0; v < 24; v++) shades.fill(Math.pow(faces[Math.floor(v / 4)], 2.2), v * 3, v * 3 + 3);
  box.setAttribute("color", new THREE.BufferAttribute(shades, 3));
  return box;
}

// Boxes drawn as one instanced mesh; each keeps its colour and the thing it belongs to.
class Boxes {
  constructor() {
    this.items = [];
  }

  // turn is about the vertical axis, in radians.
  add(x, y, z, sx, sy, sz, c, owner = null, turn = 0) {
    this.items.push({ x, y, z, sx, sy, sz, c, owner, turn });
  }

  mesh(box) {
    const n = this.items.length;
    const mesh = new THREE.InstancedMesh(box, new THREE.MeshBasicMaterial({ vertexColors: true }),
      Math.max(1, n));
    mesh.count = n;
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
    const p = new THREE.Vector3(), s = new THREE.Vector3();
    this.items.forEach((b, i) => {
      q.setFromAxisAngle(up, b.turn);
      mesh.setMatrixAt(i, m.compose(p.set(b.x, b.y, b.z), q, s.set(b.sx, b.sy, b.sz)));
      mesh.setColorAt(i, b.c);
    });
    if (n === 0) mesh.setColorAt(0, new THREE.Color());
    mesh.userData.boxes = this;
    return mesh;
  }
}

function ground(doc) {
  const boxes = new Boxes();
  const t = LOOK.TILE_THICKNESS;
  const isle = doc.isle, bank = isle.coast.banks;
  const bridge = new Set((doc.bridges || []).map(([x, z]) => `${x},${z}`));
  const of = I.districtOf(doc);
  doc.tiles.forEach((row, z) => {
    for (let x = 0; x < row.length; x++) {
      const at = `${x},${z}`;
      if (!isle.land.has(at)) continue;
      const isBank = bank.has(at);
      const kind = bridge.has(at) || isle.park.ponds.has(at) || isle.slips.has(at) ? "water"
        : isle.quiet.has(at) ? "grass" : doc.legend[row[x]];
      const top = kind === "water" && !isBank ? -LOOK.WATER_DROP : 0;
      const k = 1 - 0.03 * ((x * 7 + z * 13) % 3);
      const base = isBank ? LOOK.ISLAND.bank
        : I.tileColour(doc, x, z, kind, LOOK.GROUND[kind], LOOK.STREETS, of);
      boxes.add(x + 0.5, top - t / 2, z + 0.5, 1, t, 1, colour(base, k));
    }
  });
  return boxes;
}

const addAll = (boxes, list) => {
  for (const [x, y, z, sx, sy, sz, c] of list) boxes.add(x, y, z, sx, sy, sz, colour(c));
  return boxes;
};

// The sky as a gradient texture behind everything.
function skyTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 1;
  canvas.height = 256;
  const g = canvas.getContext("2d");
  for (let y = 0; y < 256; y++) {
    const [r, gr, b] = I.skyColour(LOOK.SKY, y / 255);
    g.fillStyle = `rgb(${r},${gr},${b})`;
    g.fillRect(0, y, 1, 1);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// Streaks sliding down each fall and mist puffing at its lip; placed every frame by flow().
function flowMesh(spills, fall) {
  const F = LOOK.FALLS, boxes = new Boxes();
  const per = F.streaks + F.mist_puffs;
  for (let i = 0; i < spills.length * per; i++) boxes.add(0, 0, 0, 0, 0, 0, colour(F.streak));
  const mesh = boxes.mesh(view.box);
  mesh.frustumCulled = false;
  mesh.userData.spills = spills;
  mesh.userData.fall = fall;
  return mesh;
}

function flow(mesh, t) {
  const F = LOOK.FALLS, spills = mesh.userData.spills, fall = mesh.userData.fall;
  if (!spills.length) return;
  const m = new THREE.Matrix4(), q = new THREE.Quaternion();
  const p = new THREE.Vector3(), s = new THREE.Vector3();
  const streak = colour(F.streak), mist = colour(F.mist);
  const per = F.streaks + F.mist_puffs;
  spills.forEach(([x, z, dx, dz], j) => {
    const ox = x + 0.5 + dx * (0.5 + F.thickness), oz = z + 0.5 + dz * (0.5 + F.thickness);
    for (let k = 0; k < F.streaks; k++) {
      const phase = (t * F.speed / Math.sqrt(fall) * 4 + I.rand(x, z, k)) % 1;
      const along = (I.rand(z, x, k + 3) - 0.5) * 0.8;
      const [w, h] = F.streak_size;
      mesh.setMatrixAt(j * per + k, m.compose(p.set(ox + (dz ? along : 0),
        -F.lip - phase * phase * fall, oz + (dx ? along : 0)), q,
      s.set(dx ? F.thickness : w, h * (1 + phase * 2), dz ? F.thickness : w)));
      mesh.setColorAt(j * per + k, streak);
    }
    for (let k = 0; k < F.mist_puffs; k++) {
      const phase = (t * 0.5 + k / F.mist_puffs + I.rand(x, z, k + 7)) % 1;
      const size = F.mist_size * (0.4 + phase);
      const out = 0.2 + phase * 0.9, along = (I.rand(x, z, k + 11) - 0.5);
      mesh.setMatrixAt(j * per + F.streaks + k, m.compose(p.set(
        x + 0.5 + dx * (0.5 + out) + (dz ? along : 0), -0.2 - phase * 1.2,
        z + 0.5 + dz * (0.5 + out) + (dx ? along : 0)), q, s.set(size, size * 0.8, size)));
      mesh.setColorAt(j * per + F.streaks + k, mist);
    }
  });
  mesh.instanceMatrix.needsUpdate = true;
  mesh.instanceColor.needsUpdate = true;
}

// Which tiles are land, which water spills, which streets lead nowhere, where the parks are.
function islandMask(doc) {
  doc.treeSet = new Set(doc.trees.map(([x, z]) => `${x},${z}`));
  const landSet = I.land(doc, LOOK.ISLAND), quiet = I.quietStreets(doc, LOOK.STREETS);
  const coast = I.coastWater(doc, landSet, LOOK.FALLS);
  doc.isle = { land: landSet, quiet, coast,
    park: I.parks(doc, landSet, quiet, LOOK.PARKS), depth: I.rockDepth(landSet, LOOK.ISLAND),
    slips: I.portSlips(doc, LOOK.WAREHOUSE, coast) };
}

function islandParts(doc) {
  const deep = doc.isle.depth, fall = deep * LOOK.FALLS.fall;
  const spills = doc.isle.coast.spills;
  view.townGroup.add(addAll(new Boxes(), I.rockUnder(doc.isle.land, LOOK.ISLAND)).mesh(view.box));
  view.townGroup.add(addAll(new Boxes(), doc.isle.park.boxes).mesh(view.box));
  view.townGroup.add(addAll(new Boxes(), I.falls(spills, fall, LOOK.FALLS)).mesh(view.box));
  view.townGroup.add(addAll(new Boxes(),
    I.bridgeBoxes(doc.bridges || [], LOOK.BRIDGE)).mesh(view.box));
  view.townGroup.add(addAll(new Boxes(), I.props(doc, LOOK.STREETS)).mesh(view.box));
  view.folk = folkMesh(doc);
  view.townGroup.add(view.folk);
  view.flow = flowMesh(spills, fall);
  view.townGroup.add(view.flow);
  const [w, d] = doc.size;
  for (const key of ["clouds", "rocks"]) {
    const group = new THREE.Group();
    group.position.set(w / 2, 0, d / 2);
    const list = key === "clouds" ? I.clouds(doc.size, LOOK.CLOUDS)
      : I.rocks(doc.size, LOOK.ROCKS, LOOK.ISLAND);
    const mesh = addAll(new Boxes(), list.map(([x, y, z, ...rest]) => [x - w / 2, y, z - d / 2, ...rest]))
      .mesh(view.box);
    group.add(mesh);
    view[key] = group;
    view.townGroup.add(group);
  }
}

// Townsfolk: legs, shirt and head per walker, placed every frame by walkFolk().
function folkMesh(doc) {
  const F = LOOK.FOLK, walks = I.folkWalks(doc, F), boxes = new Boxes();
  walks.forEach((_, i) => {
    boxes.add(0, 0, 0, 0, 0, 0, colour(F.legs));
    boxes.add(0, 0, 0, 0, 0, 0, colour(F.shirts[i % F.shirts.length]));
    boxes.add(0, 0, 0, 0, 0, 0, colour(F.skin));
  });
  const mesh = boxes.mesh(view.box);
  mesh.frustumCulled = false;
  mesh.userData.walks = walks;
  return mesh;
}

function walkFolk(mesh, t) {
  const F = LOOK.FOLK, u = F.size, m = new THREE.Matrix4(), q = new THREE.Quaternion();
  const p = new THREE.Vector3(), s = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  mesh.userData.walks.forEach((route, i) => {
    const [x, z, turn] = I.folkAt(route, t + i * 7.3, F.speed * (0.8 + (i % 5) * 0.1));
    const ox = Math.cos(turn) * F.side, oz = -Math.sin(turn) * F.side;
    const bob = Math.abs(Math.sin(t * 9 + i)) * F.bob;
    q.setFromAxisAngle(up, turn);
    const parts = [[u * 1.2, u, u * 2.4, u * 0.6], [u * 3.2, u * 1.3, u * 1.8, u * 0.8], [u * 4.6, u, u, u]];
    parts.forEach(([y, w, h, d], k) => {
      mesh.setMatrixAt(i * 3 + k, m.compose(p.set(x + ox, y + bob, z + oz), q, s.set(w, h, d)));
    });
  });
  mesh.instanceMatrix.needsUpdate = true;
}

function drift(t) {
  if (view.folk) walkFolk(view.folk, t);
  if (view.clouds) view.clouds.rotation.y = t * LOOK.CLOUDS.spin;
  if (view.rocks) {
    view.rocks.rotation.y = -t * LOOK.CLOUDS.spin * 0.5;
    view.rocks.position.y = Math.sin(t * LOOK.ROCKS.speed) * LOOK.ROCKS.bob;
  }
  if (view.flow) flow(view.flow, t);
}

function trees(doc) {
  const T = LOOK.TREE, trunks = new Boxes(), crowns = new Boxes();
  for (const [x, z] of doc.trees) {
    if (!doc.isle.land.has(`${x},${z}`) || doc.isle.park.ponds.has(`${x},${z}`)) continue;
    trunks.add(x + 0.5, T.trunk_height / 2, z + 0.5, T.trunk_width, T.trunk_height,
      T.trunk_width, colour(T.trunk));
    crowns.add(x + 0.5, T.trunk_height + T.crown / 2, z + 0.5, T.crown, T.crown, T.crown,
      colour(pick(T.leaves, x, z)));
  }
  return [trunks, crowns];
}

function addWindows(boxes, cx, cz, side, tier, glass, owner) {
  const W = LOOK.WINDOW;
  const usable = side - 2 * W.margin;
  if (usable < W.width) return;
  const cols = 1 + Math.floor((usable - W.width) / W.spacing);
  const h = px(W.height_px), out = side / 2 + W.depth / 2;
  for (let k = tier.z0 + W.bottom_px; k + W.height_px <= tier.z1 - W.top_px;
    k += W.height_px + W.row_gap_px) {
    const y = px(k + W.height_px / 2);
    for (let i = 0; i < cols; i++) {
      const along = (i - (cols - 1) / 2) * W.spacing;
      boxes.add(cx + out, y, cz + along, W.depth, h, W.width, glass, owner);
      boxes.add(cx - out, y, cz + along, W.depth, h, W.width, glass, owner);
      boxes.add(cx + along, y, cz + out, W.width, h, W.depth, glass, owner);
      boxes.add(cx + along, y, cz - out, W.width, h, W.depth, glass, owner);
    }
  }
}

function addWeeds(boxes, cx, cz, side, owner) {
  const W = LOOK.WEED, r = side / 2 + W.size / 2;
  for (let i = 0; i < W.count; i++) {
    const a = (i / W.count) * Math.PI * 2;
    const dx = Math.cos(a), dz = Math.sin(a), edge = Math.max(Math.abs(dx), Math.abs(dz));
    const h = W.size * (1 + (i % 3));
    boxes.add(cx + (dx / edge) * r, h / 2, cz + (dz / edge) * r, W.size, h, W.size,
      colour(W.colour), owner);
  }
}

function buildings(doc) {
  const walls = new Boxes(), windows = new Boxes(), fires = [];
  const roofs = Object.fromEntries(doc.districts.map((d) => [d.name, d.roof]));
  doc.buildings.forEach((b, index) => {
    const [x, z, size] = b.lot;
    const cx = x + size / 2, cz = z + size / 2;
    const stage = b.age || "fresh";
    const wall = I.agedColour(pick(LOOK.WALLS, x, z), stage, LOOK.AGE);
    const glass = colour(LOOK.GLASS[b.glass]);
    b.tiers.forEach((t, i) => {
      const side = t.half / doc.half_w;
      const c = t.amber ? colour(I.agedColour(LOOK.AMBER, stage, LOOK.AGE))
        : colour(wall, i % 2 ? LOOK.ALTERNATE_SHADE : 1);
      walls.add(cx, px(t.z0 + t.z1) / 2, cz, side, px(t.z1 - t.z0), side, c,
        { kind: "building", index, part: "tier" });
      addWindows(windows, cx, cz, side, t, glass, { kind: "building", index, part: "window" });
    });
    const top = b.tiers[b.tiers.length - 1], side = top.half / doc.half_w;
    const roof = I.agedColour(LOOK.ROOFS[(roofs[b.district] ?? 0) % LOOK.ROOFS.length], stage, LOOK.AGE);
    walls.add(cx, px(top.z1 + LOOK.ROOF_PX / 2), cz, side, px(LOOK.ROOF_PX), side, colour(roof),
      { kind: "building", index, part: "roof" });
    b.tiers.forEach((t, i) => {
      if (i > 0 && (stage === "fresh" || stage === "weathered")) return;   // only age goes high
      for (const [wx, wy, wz, sx, sy, sz, c] of I.weathering(cx, cz, t.half / doc.half_w,
        px(t.z1), stage, LOOK.AGE, x * 131 + z * 7 + i, px(t.z0), i === 0)) {
        walls.add(wx, wy, wz, sx, sy, sz, colour(c), { kind: "building", index, part: "age" });
      }
    });
    if (b.problems.includes(FIRE)) fires.push(fireAt(b, doc));
    if (b.problems.includes(ABANDONED)) {
      addWeeds(walls, cx, cz, b.tiers[0].half / doc.half_w, { kind: "building", index, part: "weed" });
    }
  });
  return { walls, windows, fires };
}

// Each port as a little harbour (island.js portBoxes); every box picks as its warehouse. A port
// by a bank or a fall is dry (no slip, no boat); its crates count its users.
function warehouses(doc) {
  const boxes = new Boxes();
  doc.warehouses.forEach((w, index) => {
    const facing = I.portSide(doc, w);
    const how = { wet: I.portWet(doc, w, doc.isle.coast, LOOK.WAREHOUSE), users: w.users,
      seed: I.nameSeed(w.package) };
    for (const [x, y, z, sx, sy, sz, c, part] of
      I.portBoxes(w.lot, facing, LOOK.WAREHOUSE, -LOOK.WATER_DROP, how)) {
      boxes.add(x, y, z, sx, sy, sz, colour(c), { kind: "warehouse", index, part });
    }
  });
  return boxes;
}

function painted(geometry) {
  const n = geometry.attributes.position.count;
  geometry.setAttribute("color", new THREE.BufferAttribute(new Float32Array(n * 3).fill(1), 3));
  return geometry;
}

// Every road as its line's colour over a pale casing, round at every bend, with a station where
// it ends. Roads lie flat on the streets and are painted in order rather than depth-sorted, so a
// later pass always covers an earlier one: casings, then colours, the selection's roads last.
function roadMeshes(roads, lit) {
  const T = LOOK.TRANSIT, y = LOOK.ROAD_LIFT, h = LOOK.ROAD_LIFT / 2;
  const paths = transit(roads, T);
  const toGrey = (rgb) => rgb.map((v, i) => v + (T.grey[i] - v) * T.dim);
  const passes = [];
  const pass = () => {
    const p = { strips: new Boxes(), discs: new Boxes() };
    passes.push(p);
    return p;
  };
  const lay = (p, segments, width, c) => {
    for (const s of segments) {
      const w = width(s), dx = s.b[0] - s.a[0], dz = s.b[1] - s.a[1];
      p.strips.add((s.a[0] + s.b[0]) / 2, y, (s.a[1] + s.b[1]) / 2, Math.hypot(dx, dz), h, w, c,
        null, -Math.atan2(dz, dx));
      p.discs.add(s.a[0], y, s.a[1], w, h, w, c);
      p.discs.add(s.b[0], y, s.b[1], w, h, w, c);
    }
  };
  for (const top of lit ? [false, true] : [false]) {
    const casing = pass(), line = pass();
    roads.forEach((r, k) => {
      const on = !lit || lit.has(r.id);
      if (lit && on !== top) return;
      const rgb = r.kind in LOOK.ROADS && r.kind !== "road" ? LOOK.ROADS[r.kind]
        : LOOK.LINES[r.line % LOOK.LINES.length];
      lay(casing, paths[k], (s) => s.cw, colour(on ? T.casing_colour : toGrey(T.casing_colour)));
      lay(line, paths[k], (s) => s.w, colour(on ? rgb : toGrey(rgb)));
    });
  }
  const ring = pass(), dot = pass();
  for (const s of stations(roads)) {
    const on = !lit || s.roads.some((id) => lit.has(id));
    const [x, z] = [s.tile[0] + 0.5, s.tile[1] + 0.5], d = T.station;
    ring.discs.add(x, y, z, d + 2 * T.ring, h, d + 2 * T.ring, colour(on ? T.ring_colour : toGrey(T.ring_colour)));
    dot.discs.add(x, y, z, d, h, d, colour(on ? T.station_colour : toGrey(T.station_colour)));
  }
  const meshes = [];
  passes.forEach((p, i) => {
    for (const [boxes, geometry] of [[p.strips, view.strip], [p.discs, view.disc]]) {
      if (!boxes.items.length) continue;
      const mesh = boxes.mesh(geometry);
      mesh.material.depthWrite = false;
      mesh.renderOrder = 1 + i;
      meshes.push(mesh);
    }
  });
  return meshes;
}

function setRoads(roads, lit = null) {
  for (const mesh of view.roadMeshes) {
    view.townGroup.remove(mesh);
    mesh.material.dispose();
    mesh.dispose();
  }
  view.roadMeshes = roadMeshes(roads, lit);
  view.townGroup.add(...view.roadMeshes);
  town3d.roads = roads.length;
  town3d.lit = lit ? lit.size : roads.length;
}

function buildingByPath(path) {
  return view.doc.buildings.find((b) => b.path === path);
}

function disposeMesh(mesh) {
  if (!mesh) return;
  mesh.material.dispose();
  mesh.dispose();
}

function disposeTownChild(mesh) {
  if (!mesh) return;
  if (mesh.isGroup) {
    for (const child of mesh.children) disposeTownChild(child);
    return;
  }
  mesh.material?.dispose();
  if (mesh.geometry && ![view.box, view.strip, view.disc].includes(mesh.geometry)) mesh.geometry.dispose();
  mesh.dispose();
}

function disposeTownGroup() {
  if (!view.townGroup) return;
  for (const child of view.townGroup.children) disposeTownChild(child);
  view.townGroup.clear();
  view.roadMeshes = [];
  view.walls = null;
  view.windows = null;
  view.fire = null;
  view.warehouses = null;
  view.flow = view.clouds = view.rocks = view.folk = null;
}

function disposeClawd(group) {
  // The beacon's box is the shared one; only the leg frames own their geometry.
  for (const mesh of group.userData.frames) mesh.geometry.dispose();
  group.userData.frames[0].material.dispose();
  group.userData.beacon.material.dispose();
}

function mergeBoxes(boxes, colours) {
  const positions = [], colors = [], indices = [];
  const m = new THREE.Matrix4(), p = new THREE.Vector3(), s = new THREE.Vector3();
  const q = new THREE.Quaternion();
  for (const [x, y, z, w, h, d, part] of boxes) {
    const g = view.box.clone();
    g.applyMatrix4(m.compose(p.set(x, y, z), q, s.set(w, h, d)));
    const base = positions.length / 3, c = colour(colours[part]);
    const pos = g.getAttribute("position"), shade = g.getAttribute("color");
    for (let i = 0; i < pos.count; i++) {
      positions.push(pos.getX(i), pos.getY(i), pos.getZ(i));
      colors.push(c.r * shade.getX(i), c.g * shade.getY(i), c.b * shade.getZ(i));
    }
    for (const i of g.getIndex().array) indices.push(base + i);
    g.dispose();
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  out.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  out.setIndex(indices);
  return out;
}

function clawdObject(rec) {
  const C = LOOK.CLAWD;
  const colours = { ...C.colours,
    scarf: LOOK.SCARVES[(rec.scarf ?? 0) % LOOK.SCARVES.length],
    dark: rec.role === "reviewer" ? C.colours.reviewer : C.colours.dark };
  const extra = rec.role === "implementer" ? C.scarf : rec.role === "reviewer" ? C.glasses
    : rec.role === "orchestrator" ? C.hat : [];
  const material = new THREE.MeshBasicMaterial({ vertexColors: true });
  const group = new THREE.Group();
  group.scale.setScalar(C.voxel);
  const frames = C.legs.map((legs) => {
    const mesh = new THREE.Mesh(mergeBoxes([...C.body, ...extra, ...legs], colours), material);
    mesh.visible = false;
    group.add(mesh);
    return mesh;
  });
  frames[0].visible = true;
  // The marker over its head: a cube on its corner, drawn over everything so a tower in the
  // way can't hide where the Clawd is.
  const B = C.beacon;
  const beacon = new THREE.Mesh(view.box, new THREE.MeshBasicMaterial({ vertexColors: true,
    color: colour(B.colour), depthTest: false, depthWrite: false }));
  beacon.renderOrder = 10;
  beacon.scale.setScalar(B.size);
  beacon.rotation.set(Math.atan(Math.SQRT1_2), 0, Math.PI / 4);
  const spin = new THREE.Group();
  spin.add(beacon);
  group.add(spin);
  group.userData = { frames, beacon, spin, top: 0, role: rec.role, scarf: rec.scarf };
  return group;
}

function townHall(hall) {
  const H = LOOK.HALL, boxes = new Boxes();
  const cx = hall[0] + 0.5, cz = hall[1] + 0.5;
  for (const [x, y, z, w, h, d, part] of H.boxes) {
    boxes.add(cx + x, y, cz + z, w, h, d, colour(H.colours[part]));
  }
  return boxes;
}

function rebuildScaffold() {
  disposeMesh(view.scaffoldMesh);
  view.scaffoldMesh = null;
  if (!view.live?.scaffold) return;
  const boxes = new Boxes(), S = LOOK.SCAFFOLD;
  for (const [path, scarf] of Object.entries(view.live.scaffold)) {
    const b = buildingByPath(path);
    if (!b) continue;
    // Steel poles, rails in the team's colour, then wood, bracing, the crane and its workers.
    const c = colour(LOOK.SCARVES[scarf % LOOK.SCARVES.length], S.brighten), pole = colour(S.colours.pole);
    for (const [bx, by, bz, sx, sy, sz] of L.scaffoldBoxes(b, view.doc.half_w, S, LOOK.ROOF_PX,
      LOOK.PX_PER_UNIT)) {
      boxes.add(bx, by, bz, sx, sy, sz, sx === sz && sx === S.pole ? pole : c);
    }
    for (const [bx, by, bz, sx, sy, sz, part] of I.scaffoldExtras(b, view.doc.half_w, S,
      LOOK.ROOF_PX, LOOK.PX_PER_UNIT)) {
      boxes.add(bx, by, bz, sx, sy, sz, colour(S.colours[part]));
    }
  }
  if (boxes.items.length) {
    view.scaffoldMesh = boxes.mesh(view.box);
    view.liveGroup.add(view.scaffoldMesh);
  }
}

function rebuildSites() {
  disposeMesh(view.sitesMesh);
  view.sitesMesh = null;
  if (!view.live?.sites?.length) return;
  const boxes = new Boxes(), T = LOOK.SITE;
  const { plots } = L.siteBoxes(view.live.sites, view.doc.size, T, LOOK.PX_PER_UNIT);
  const t = LOOK.TILE_THICKNESS;
  // A site off the island gets a small yard of its own: dug earth round it, rock beneath.
  const yard = new Set();
  for (const site of view.live.sites) {
    const [sx, sz] = site.tile;
    for (let dx = -1; dx <= site.size; dx++) {
      for (let dz = -1; dz <= site.size; dz++) {
        const k = `${sx + dx},${sz + dz}`;
        if (sx + dx >= 0 && sz + dz >= 0 && !view.doc.isle.land.has(k)) yard.add(k);
      }
    }
  }
  for (const k of yard) {
    const [x, z] = k.split(",").map(Number);
    const c = I.rand(x, z, 5) < 0.5 ? LOOK.GROUND.site : LOOK.GROUND.grass;
    boxes.add(x + 0.5, -t / 2, z + 0.5, 1, t, 1, colour(c, 1 - 0.03 * ((x * 7 + z * 13) % 3)));
  }
  for (const [x, y, z, sx, sy, sz, c] of I.rockUnder(yard, { ...LOOK.ISLAND, slope: LOOK.ISLAND.slope * 0.6 })) {
    boxes.add(x, y, z, sx, sy, sz, colour(c));
  }
  for (const [bx, by, bz, sx, sy, sz, role, i] of plots) {
    const site = view.live.sites[i];
    const c = role === "slab" ? colour(T.colour)
      : colour(LOOK.SCARVES[site.scarf % LOOK.SCARVES.length]);
    boxes.add(bx, by, bz, sx, sy, sz, c);
  }
  view.sitesMesh = boxes.mesh(view.box);
  view.liveGroup.add(view.sitesMesh);
}

function rebuildFlags() {
  disposeMesh(view.flagsMesh);
  view.flagsMesh = null;
  if (!view.live?.flags?.length) return;
  const boxes = new Boxes(), F = LOOK.FLAG;
  for (const flag of view.live.flags) {
    const b = buildingByPath(flag.building);
    if (!b) continue;
    const [x, z] = b.lot, poleX = x + b.lot[2], poleZ = z;
    const cloth = colour(LOOK.SCARVES[flag.scarf % LOOK.SCARVES.length]);
    boxes.add(poleX, F.pole_height / 2, poleZ, F.pole_width, F.pole_height, F.pole_width,
      colour(F.pole));
    boxes.add(poleX + F.cloth_width / 2, F.pole_height - F.cloth_height / 2, poleZ,
      F.cloth_width, F.cloth_height, F.pole_width, cloth);
  }
  view.flagsMesh = boxes.mesh(view.box);
  view.liveGroup.add(view.flagsMesh);
}

function buildingCentres(doc) {
  const centres = new Map();
  for (const b of doc.buildings) {
    const [x, z, size] = b.lot;
    centres.set(b.path, [x + size / 2, z + size / 2]);
  }
  return centres;
}

function refreshLegend() {
  if (!view.live) return;
  $("line3").textContent = L.legend(view.live, view.mode);
}

function refreshStatus() {
  if (!view.live) return;
  $("line1").textContent = view.live.status[0];
  $("line2").textContent = view.live.status[1];
  refreshLegend();
}

function labelEntry(key, className) {
  let entry = view.labels.get(key);
  if (!entry) {
    const el = document.createElement("div");
    el.className = className;
    $("labels").appendChild(el);
    entry = { el, text: null, w: 0, h: 0, opacity: -1, visible: true, left: "", top: "" };
    view.labels.set(key, entry);
  }
  return entry;
}

// Measured when the text changes, so dropping covered labels needs no layout each frame.
function labelText(entry, text) {
  if (entry.text === text) return;
  entry.el.textContent = text;
  entry.text = text;
  entry.w = entry.el.offsetWidth;
  entry.h = entry.el.offsetHeight;
}

function showLabel(entry, sx, sy, opacity, on) {
  if (entry.visible !== on) {
    entry.el.style.visibility = on ? "" : "hidden";
    entry.visible = on;
  }
  if (!on) return;
  const left = `${Math.round(sx)}px`, top = `${Math.round(sy)}px`;
  if (entry.left !== left) {
    entry.el.style.left = left;
    entry.left = left;
  }
  if (entry.top !== top) {
    entry.el.style.top = top;
    entry.top = top;
  }
  if (entry.opacity !== opacity) {
    entry.el.style.opacity = String(opacity);
    entry.opacity = opacity;
  }
}

// What to name in the town itself: every district, and the tallest buildings.
function namedPlaces(doc) {
  const top = (b) => b.tiers[b.tiers.length - 1].z1;
  const districts = doc.districts.filter((d) => d.box).map((d) => ({
    key: `d:${d.name}`, text: d.name === "(root)" ? doc.repo : `${d.name}/`, tint: LOOK.ROOFS[d.roof % LOOK.ROOFS.length],
    at: [d.box[0] + d.box[2] / 2, LOOK.LABEL.district_lift, d.box[1] + d.box[3] / 2],
  }));
  const buildings = [...doc.buildings].sort((a, b) => top(b) - top(a) || (a.path < b.path ? -1 : 1))
    .slice(0, LOOK.LABEL.max_buildings).map((b) => ({
      key: `b:${b.path}`, path: b.path, text: b.path.split("/").pop(),
      at: [b.lot[0] + b.lot[2] / 2, px(top(b) + LOOK.ROOF_PX) + LOOK.LABEL.lift, b.lot[1] + b.lot[2] / 2],
    }));
  return { districts, buildings };
}

// Labels in order of importance: Clawds, Town Hall, buildings being edited, districts, then the
// tallest buildings. One that would cover a more important one isn't shown.
function placeLabels(camera, controls) {
  const wanted = [], w = window.innerWidth, h = window.innerHeight;
  const want = (key, className, text, [wx, wy, wz], fade = null, tint = null) => {
    world.set(wx, wy, wz);
    const opacity = fade ? L.labelOpacity(camera.position.distanceTo(world), fade) : 1;
    proj.copy(world).project(camera);
    if (proj.z < -1 || proj.z > 1 || opacity <= 0) return;
    const entry = labelEntry(key, className);
    if (tint && entry.text === null) entry.el.style.borderColor = `rgb(${tint.join(",")})`;
    labelText(entry, text);
    const sx = (proj.x * 0.5 + 0.5) * w, sy = (-proj.y * 0.5 + 0.5) * h;
    wanted.push({ key, entry, sx, sy, opacity, x: sx - entry.w / 2, y: sy - entry.h,
      w: entry.w, h: entry.h });
  };
  const scaffolded = new Set();
  if (view.live) {
    for (const [id, rec] of view.live.clawds) {
      const obj = view.clawds.get(id);
      if (obj) want(`c:${id}`, "label clawd", rec.label,
        [obj.position.x, obj.position.y + obj.userData.top, obj.position.z]);
    }
  }
  if (view.doc?.hall) {
    const [hx, hz] = view.doc.hall;
    want("hall", "label hall", "Town Hall", [hx + 0.5, LOOK.HALL.height, hz + 0.5]);
  }
  const path = view.selected?.path;
  if (path) {
    const [x, z, size] = view.selected.lot, top = view.selected.tiers.at(-1).z1;
    want("selected", "label selected", path.split("/").pop(),
      [x + size / 2, px(top + LOOK.ROOF_PX) + LOOK.LABEL.lift, z + size / 2]);
  }
  if (view.live?.scaffold && view.centres) {
    for (const path of L.nearestScaffold(view.live.scaffold, view.centres,
      [controls.target.x, controls.target.z], LOOK.LABEL.max_scaffold)) {
      const [cx, cz] = view.centres.get(path);
      scaffolded.add(path);
      want(`s:${path}`, "label place", `● ${path}`, [cx, LOOK.LABEL.lift, cz]);
    }
  }
  if (view.places) {
    for (const d of view.places.districts) want(d.key, "label district", d.text, d.at, null, d.tint);
    for (const b of view.places.buildings) {
      if (!scaffolded.has(b.path) && b.path !== path) want(b.key, "label building", b.text, b.at, LOOK.LABEL.fade);
    }
  }
  const keep = L.uncrowded(wanted);
  const live = new Set();
  for (const l of wanted) {
    live.add(l.key);
    showLabel(l.entry, l.sx, l.sy, l.opacity, keep.has(l.key));
  }
  for (const [key, entry] of view.labels) {
    if (live.has(key)) continue;
    entry.el.remove();
    view.labels.delete(key);
  }
  view.labelsShown = keep.size;
}

// In automatic and follow modes the camera eases to the shot of its Clawd, and back to the
// first frame when there is nobody to follow. Moving it yourself pauses that.
function followCamera(camera, controls, dt) {
  if (view.flight) {
    glide(camera, controls, dt, view.flight);
    const left = Math.hypot(controls.target.x - view.flight.x, controls.target.z - view.flight.z);
    const short = Math.abs(camera.position.distanceTo(controls.target)
      - Math.min(view.flight.distance, controls.maxDistance));
    if (left < 0.1 && short < 0.1) view.flight = null;
    return;
  }
  if (!view.live || view.mode.kind === "paused") return;
  const rec = L.cameraClawd(view.mode, view.live);
  const obj = rec && !(view.mode.kind === "auto" && L.restingAtHall(rec, view.doc.hall))
    && view.clawds.get(rec.id);
  const shot = obj ? L.followShot([obj.position.x, obj.position.z], rec, LOOK.CAMERA) : view.home;
  glide(camera, controls, dt, shot);
}

function glide(camera, controls, dt, shot) {
  const k = 1 - Math.exp(-LOOK.CAMERA.follow_ease * dt);
  goal.set(shot.x, 0, shot.z);
  delta.copy(goal).sub(controls.target).multiplyScalar(k);
  controls.target.add(delta);
  clampTarget(controls.target);
  camera.position.add(delta);
  offset.copy(camera.position).sub(controls.target);
  const d = offset.length(), want = Math.min(shot.distance, controls.maxDistance);
  offset.setLength(d + (want - d) * k);
  camera.position.copy(controls.target).add(offset);
}

function syncLive(tick) {
  const want = new Set(view.live.clawds.keys());
  for (const id of view.clawds.keys()) {
    if (want.has(id)) continue;
    const obj = view.clawds.get(id);
    view.liveGroup.remove(obj);
    disposeClawd(obj);
    view.clawds.delete(id);
  }
  for (const [id, rec] of view.live.clawds) {
    let obj = view.clawds.get(id);
    if (!obj) {
      obj = clawdObject(rec);
      view.clawds.set(id, obj);
      view.liveGroup.add(obj);
      continue;
    }
    if (obj.userData.role !== rec.role || obj.userData.scarf !== rec.scarf) {
      view.liveGroup.remove(obj);
      disposeClawd(obj);
      obj = clawdObject(rec);
      view.clawds.set(id, obj);
      view.liveGroup.add(obj);
    }
  }
  const all = !tick;
  if (all || "scaffold" in tick) {
    view.liveGroup.remove(view.scaffoldMesh);
    rebuildScaffold();
    // A building scaffolded since the last message was just edited: flash it. Not on connect,
    // when everything already under scaffolding arrives at once.
    const now = new Set(Object.keys(view.live.scaffold || {}));
    if (!all) for (const path of now) if (!view.scaffolded.has(path)) startPulse(path);
    view.scaffolded = now;
  }
  if (all || "edits" in tick) {
    if (!all) {
      for (const path of L.repeatEdits(view.edits, view.live.edits, view.scaffolded)) {
        startPulse(path, LOOK.PULSE_REPEAT);
      }
    }
    view.edits = { ...(view.live.edits || {}) };
  }
  if (all || "broken" in tick) {
    rebuildFire();
    if (view.selected) inspect(view.selected);
  }
  if (all || "sites" in tick) {
    view.liveGroup.remove(view.sitesMesh);
    rebuildSites();
  }
  if (all || "flags" in tick) {
    view.liveGroup.remove(view.flagsMesh);
    rebuildFlags();
  }
}

function clearClawds() {
  if (!view.scene) return;
  for (const obj of view.clawds.values()) {
    view.liveGroup.remove(obj);
    disposeClawd(obj);
  }
  view.clawds.clear();
}

function captureDropBases(path) {
  const index = view.doc.buildings.findIndex((b) => b.path === path);
  if (index < 0) return;
  const parts = new Set(["tier", "window", "roof"]);
  const bases = [];
  const m = new THREE.Matrix4();
  for (const mesh of [view.walls, view.windows]) {
    if (!mesh) continue;
    mesh.userData.boxes.items.forEach((b, i) => {
      if (b.owner?.kind !== "building" || b.owner.index !== index || !parts.has(b.owner.part)) {
        return;
      }
      mesh.getMatrixAt(i, m);
      bases.push({ mesh, i, base: m.clone() });
    });
  }
  if (bases.length) view.dropBases.set(path, bases);
}

function applyDrops(now) {
  if (!view.drops.size) return;
  for (const [path, start] of view.drops) {
    const elapsed = now - start;
    const lift = L.dropLift(elapsed, LOOK.DROP, LOOK.PX_PER_UNIT);
    const bases = view.dropBases.get(path);
    if (!bases) continue;
    for (const { mesh, i, base } of bases) {
      base.decompose(dropP, dropQ, dropS);
      dropP.y += lift;
      mesh.setMatrixAt(i, dropM.compose(dropP, dropQ, dropS));
      mesh.instanceMatrix.needsUpdate = true;
    }
    if (elapsed >= LOOK.DROP.time) {
      for (const { mesh, i, base } of bases) {
        mesh.setMatrixAt(i, base);
        mesh.instanceMatrix.needsUpdate = true;
      }
      view.drops.delete(path);
      view.dropBases.delete(path);
    }
  }
}

function startPulse(path, look = LOOK.PULSE) {
  const index = view.doc.buildings.findIndex((b) => b.path === path);
  if (index < 0 || view.pulses.has(path)) return;
  const parts = [];
  for (const mesh of [view.walls, view.windows]) {
    mesh.userData.boxes.items.forEach((b, i) => {
      if (b.owner?.kind !== "building" || b.owner.index !== index) return;
      const base = new THREE.Color();
      mesh.getColorAt(i, base);
      parts.push({ mesh, i, base });
    });
  }
  view.pulses.set(path, { start: performance.now() / 1000, parts, look });
}

function applyPulses(now) {
  if (!view.pulses.size) return;
  const c = new THREE.Color();
  for (const [path, pulse] of view.pulses) {
    const flash = colour(pulse.look.colour);
    const elapsed = now - pulse.start, k = L.pulseAmount(elapsed, pulse.look);
    for (const { mesh, i, base } of pulse.parts) {
      mesh.setColorAt(i, c.copy(base).lerp(flash, k));
      mesh.instanceColor.needsUpdate = true;
    }
    if (elapsed >= pulse.look.time) view.pulses.delete(path);
  }
}

function updateDoc(doc) {
  view.doc = doc;
  checkKinds(doc);
  town3d.buildings = doc.buildings.length;
  town3d.warehouses = doc.warehouses.length;
  town3d.roads = doc.roads.length;
}

async function applyTownDoc(doc) {
  if (!view.scene) {
    updateDoc(doc);
    return;
  }
  const fresh = L.newBuildings(view.doc, doc);
  const keepPath = view.selected?.path ?? null;
  view.drops.clear();
  view.dropBases.clear();
  view.pulses.clear();
  disposeTownGroup();
  fillTownGroup(doc);
  view.doc = doc;
  view.centres = buildingCentres(doc);
  view.places = namedPlaces(doc);
  checkKinds(doc);
  town3d.buildings = doc.buildings.length;
  town3d.warehouses = doc.warehouses.length;
  view.liveGroup.remove(view.scaffoldMesh, view.sitesMesh, view.flagsMesh);
  rebuildScaffold();
  rebuildSites();
  rebuildFlags();
  if (keepPath && doc.buildings.some((b) => b.path === keepPath)) {
    const index = doc.buildings.findIndex((b) => b.path === keepPath);
    await select({ kind: "building", index, part: "tier" });
  } else if (view.selected) {
    clear();
  }
  const now = serverNow();
  for (const path of fresh) {
    view.drops.set(path, now);
    captureDropBases(path);
  }
}

async function refetchTown() {
  const gen = ++view.townFetchId;
  try {
    const res = await fetch("/town.json");
    if (!res.ok || gen !== view.townFetchId) return;
    await applyTownDoc(await res.json());
  } catch {
    /* a newer town fetch wins */
  }
}

function connect() {
  if (view.reconnectTimer) {
    clearTimeout(view.reconnectTimer);
    view.reconnectTimer = null;
  }
  if (view.source) view.source.close();
  const source = new EventSource("/events");
  const stamp = (msg) => { view.offset = L.offsetFor(performance.now() / 1000, msg.t); };
  source.addEventListener("state", (e) => {
    const msg = JSON.parse(e.data);
    stamp(msg);
    clearClawds();
    view.live = L.applyState(msg);
    town3d.live = true;
    if (view.scene) syncLive();
    refreshStatus();
    if (msg.version !== view.doc.version) refetchTown();
  });
  source.addEventListener("tick", (e) => {
    const msg = JSON.parse(e.data);
    stamp(msg);
    if (view.live) {
      view.live = L.applyTick(view.live, msg);
      if (view.scene) syncLive(msg);
      refreshStatus();
    }
  });
  source.addEventListener("town", (e) => {
    const msg = JSON.parse(e.data);
    stamp(msg);
    refetchTown();
  });
  source.onerror = () => {
    $("line2").textContent = "reconnecting…";
    town3d.live = false;
    if (source.readyState === EventSource.CLOSED && !view.reconnectTimer) {
      view.reconnectTimer = setTimeout(() => {
        view.reconnectTimer = null;
        connect();
      }, 300);
    }
  };
  view.source = source;
}

function serverNow() {
  return performance.now() / 1000 - view.offset;
}

function placeClawds(now, camera) {
  if (!view.live) return;
  const C = LOOK.CLAWD, B = C.beacon;
  for (const [id, rec] of view.live.clawds) {
    const obj = view.clawds.get(id);
    if (!obj) continue;
    // From far away a Clawd grows, so it never looks smaller than it does C.near tiles off.
    const grow = THREE.MathUtils.clamp(camera.position.distanceTo(obj.position) / C.near, 1, C.max_grow);
    obj.scale.setScalar(C.voxel * grow);
    obj.userData.spin.position.y = B.height + B.bob * Math.sin(now * B.speed);
    obj.userData.spin.rotation.y = now * B.spin;
    obj.userData.top = (B.height + B.size) * C.voxel * grow;
    const at = L.walkPosition(rec, now, view.doc.step_time);
    const lift = L.poseLift(rec, now, LOOK.POSES, LOOK.PX_PER_UNIT);
    const step = at.moving ? 1 + (Math.floor((now - rec.at) / (rec.step_time || view.doc.step_time)) % 2) : 0;
    obj.userData.frames.forEach((m, i) => { m.visible = i === step; });
    const bob = at.moving && step === 1 ? LOOK.CLAWD.bob_px / LOOK.PX_PER_UNIT : 0;
    obj.position.set(at.x, lift + bob, at.z);
    const turn = L.clawdTurn(rec, at.facing, LOOK.POSES.peer.lean_deg);
    obj.rotation.set(turn.x, turn.y, 0, turn.order);
  }
}

// Where a burning building's fire sits: on its roof, as wide as its top.
function fireAt(b, doc) {
  const [x, z, size] = b.lot, top = b.tiers[b.tiers.length - 1];
  return { x: x + size / 2, y: px(top.z1 + LOOK.ROOF_PX), z: z + size / 2,
    side: Math.max(LOOK.FIRE.min_side, top.half / doc.half_w), base: b.tiers[0].half / doc.half_w,
    path: b.path };
}

// Files that won't parse burn from the start; files an error in the live session named
// (watch's `broken`) burn while it lasts.
function rebuildFire() {
  const lit = new Set(view.staticFires.map((f) => f.path));
  const live = Object.keys(view.live?.broken || {}).map(buildingByPath).filter((b) => b && !lit.has(b.path));
  const fires = [...view.staticFires, ...live.map((b) => fireAt(b, view.doc))];
  if (view.fire) {
    view.townGroup.remove(view.fire);
    disposeMesh(view.fire);
  }
  view.fire = fireMesh(fires, view.box);
  view.townGroup.add(view.fire);
  town3d.burning = fires.length;
}

function fireMesh(fires, box) {
  const boxes = new Boxes();
  for (const f of fires) {
    for (let k = 0; k < LOOK.FIRE.cubes; k++) boxes.add(f.x, f.y, f.z, 0, 0, 0, colour(LOOK.FIRE.smoke[0]));
  }
  const mesh = boxes.mesh(box);
  mesh.frustumCulled = false;
  mesh.userData.fires = fires;
  return mesh;
}

// Flames lick the roof and the two front walls, flickering in steps like pixel art; smoke
// rises above, widening and darkening as it goes.
function burn(mesh, t) {
  if (!mesh) return;
  const F = LOOK.FIRE, fires = mesh.userData.fires;
  if (!fires.length) return;
  const m = new THREE.Matrix4(), q = new THREE.Quaternion();
  const p = new THREE.Vector3(), s = new THREE.Vector3();
  const step = Math.floor(t * F.flicker) / F.flicker;
  fires.forEach((f, j) => {
    for (let k = 0; k < F.cubes; k++) {
      const seed = I.rand(j, k, 3), phase = (step * F.speed + seed) % 1;
      const kind = k % 4, smoke = kind === 3, wall = kind === 2;
      let x, y, z, size;
      if (wall) {
        // a tongue of flame up a front face, from a window
        const face = k % 8 < 4, along = (I.rand(j, k, 4) - 0.5) * f.base * 0.9;
        const h = f.y * (0.2 + I.rand(j, k, 5) * 0.7);
        x = f.x + (face ? f.base / 2 + 0.04 : along);
        z = f.z + (face ? along : f.base / 2 + 0.04);
        y = Math.min(f.y, h + phase * F.flame_rise);
        size = F.size * (1.1 - phase * 0.7);
      } else {
        const turn = k * 2.4 + step, r = f.side * 0.4 * (1 - phase * 0.5);
        size = F.size * (smoke ? 1.2 + phase * 2 : 1.3 - phase * 0.8);
        x = f.x + Math.cos(turn) * r;
        z = f.z + Math.sin(turn) * r;
        y = f.y + phase * (smoke ? F.smoke_rise : F.flame_rise) + size / 2;
      }
      mesh.setMatrixAt(j * F.cubes + k, m.compose(p.set(x, y, z), q, s.set(size, size, size)));
      const flame = F.flames[Math.min(F.flames.length - 1, Math.floor(phase * F.flames.length))];
      mesh.setColorAt(j * F.cubes + k, colour(smoke ? F.smoke[Math.floor(phase * F.smoke.length)] : flame));
    }
  });
  mesh.instanceMatrix.needsUpdate = true;
  mesh.instanceColor.needsUpdate = true;
}

function fillTownGroup(doc) {
  islandMask(doc);
  view.townGroup.add(ground(doc).mesh(view.box));
  islandParts(doc);
  for (const part of trees(doc)) view.townGroup.add(part.mesh(view.box));
  const town = buildings(doc);
  view.walls = town.walls.mesh(view.box);
  view.windows = town.windows.mesh(view.box);
  view.staticFires = town.fires;
  view.warehouses = warehouses(doc).mesh(view.box);
  view.townGroup.add(view.walls, view.windows, view.warehouses);
  view.fire = null;
  rebuildFire();
  view.townGroup.add(townHall(doc.hall).mesh(view.box));
  setRoads(doc.roads);
}

function build(doc) {
  view.scene = new THREE.Scene();
  view.scene.background = skyTexture();
  view.box = shadedBox();
  view.strip = painted(new THREE.BoxGeometry(1, 1, 1));
  view.disc = painted(new THREE.CylinderGeometry(0.5, 0.5, 1, 24));
  view.townGroup = new THREE.Group();
  view.liveGroup = new THREE.Group();
  view.scene.add(view.townGroup, view.liveGroup);
  fillTownGroup(doc);
}

function clampTarget(t) {
  const ext = L.siteExtent(view.live?.sites || [], view.doc.size);
  t.set(THREE.MathUtils.clamp(t.x, 0, ext.maxX), 0, THREE.MathUtils.clamp(t.z, 0, ext.maxZ));
}

// The box around everything built: buildings to their roofs, warehouses and Town Hall. The land
// is often much bigger than the town on it, and an empty field makes a poor first frame.
// Every point the first frame must show: each building's foot and roof, each warehouse, Town Hall,
// the land, and the top of the rock below it. Points, not the box around them: that box has empty
// corners at roof height, and making room for those left the town small.
function townPoints(doc) {
  const points = [];
  const grow = ([x, z, size], top) => {
    for (const [px_, pz] of [[x, z], [x + size, z], [x, z + size], [x + size, z + size]]) {
      points.push(new THREE.Vector3(px_, 0, pz), new THREE.Vector3(px_, top, pz));
    }
  };
  for (const b of doc.buildings) grow(b.lot, px(b.tiers[b.tiers.length - 1].z1 + LOOK.ROOF_PX));
  for (const w of doc.warehouses) grow(w.lot, LOOK.WAREHOUSE.top);
  if (doc.hall) grow([doc.hall[0], doc.hall[1], 1], LOOK.HALL.height);
  for (const k of doc.isle.land) grow([...k.split(",").map(Number), 1], 0);
  if (!points.length) grow([0, 0, Math.max(...doc.size)], 0);
  const mid = new THREE.Box3().setFromPoints(points).getCenter(new THREE.Vector3());
  points.push(mid.setY(-doc.isle.depth * LOOK.CAMERA.show_depth));
  return points;
}

// The nearest the camera can stand, looking at the middle of points from the starting angle, with
// all of them inside CAMERA.frame of the screen (and clear of the status strip at the top).
function frameTown(camera, points) {
  const C = LOOK.CAMERA, [fx, fy] = C.frame;
  const elevation = THREE.MathUtils.degToRad(C.elevation_deg);
  const azimuth = THREE.MathUtils.degToRad(C.azimuth_deg);
  const box = new THREE.Box3().setFromPoints(points);
  const target = box.getCenter(new THREE.Vector3()).setY(0);
  const dir = new THREE.Vector3(Math.cos(elevation) * Math.sin(azimuth), Math.sin(elevation),
    Math.cos(elevation) * Math.cos(azimuth));
  const fits = (d) => {
    camera.position.copy(target).addScaledVector(dir, d);
    camera.lookAt(target);
    camera.updateMatrixWorld();
    return points.every((c) => {
      proj.copy(c).project(camera);
      return Math.abs(proj.x) <= fx && proj.y <= fy[1] && proj.y >= fy[0] && proj.z < 1;
    });
  };
  let near = 1, far = box.getSize(delta).length() * 8;
  for (let i = 0; i < 24; i++) {
    const mid = (near + far) / 2;
    if (fits(mid)) far = mid;
    else near = mid;
  }
  fits(far);
  return target;
}

function makeCamera(doc, canvas) {
  const C = LOOK.CAMERA, [w, h] = doc.size, span = Math.max(w, h);
  const camera = new THREE.PerspectiveCamera(C.fov, window.innerWidth / window.innerHeight, 0.1,
    span * 10);
  const controls = new OrbitControls(camera, canvas);
  controls.target.copy(frameTown(camera, townPoints(doc)));
  view.home = { x: controls.target.x, z: controls.target.z,
    distance: camera.position.distanceTo(controls.target) };
  controls.enableDamping = true;
  controls.screenSpacePanning = false;
  controls.minDistance = C.min_distance;
  controls.maxDistance = span * C.max_distance;
  controls.maxPolarAngle = THREE.MathUtils.degToRad(C.max_polar_deg);
  controls.addEventListener("change", () => clampTarget(controls.target));
  controls.addEventListener("start", () => {
    view.flight = null;
    if (!view.live) return;
    const prev = view.mode;
    view.mode = L.userMoved(view.mode);
    if (view.mode !== prev) refreshLegend();
  });
  controls.update();
  return { camera, controls };
}

function checkKinds(doc) {
  const wanted = [...Object.values(doc.legend).map((k) => ["GROUND", k]),
    ...doc.buildings.map((b) => ["GLASS", b.glass]),
    ...["road", "highway", "uses", "used by", "backwards", "cycle"].map((k) => ["ROADS", k])];
  for (const [table, key] of wanted) {
    const name = `${table}.${key}`;
    if (!(key in LOOK[table]) && !town3d.missing.includes(name)) town3d.missing.push(name);
  }
}

// A building's boxes take its brightness from the focus; the focused building gets the white roof.
function recolour(dim, focused) {
  const c = new THREE.Color();
  view.pulses.clear();   // a flash still running would paint over the focus colours
  for (const mesh of [view.walls, view.windows]) {
    mesh.userData.boxes.items.forEach((b, i) => {
      const path = view.doc.buildings[b.owner.index].path;
      if (b.owner.part === "roof" && focused.has(path)) {
        mesh.setColorAt(i, colour(LOOK.FOCUS_ROOF));
        return;
      }
      const k = dim && path in dim ? dim[path] : 1;
      mesh.setColorAt(i, c.copy(b.c).multiplyScalar(Math.pow(k, 2.2)));
    });
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }
  town3d.dimmed = dim ? Object.values(dim).filter((k) => k < 1).length : 0;
}

// Repository text only ever reaches the page as textContent.
function inspect(thing) {
  const info = thing.inspect, why = (view.live?.broken || {})[thing.path];
  $("inspect-title").textContent = info.title;
  $("inspect-facts").textContent = info.facts;
  $("inspect-age").textContent = thing.path ? L.ageLine(thing) : "";
  $("inspect-reasons").replaceChildren(...(why ? [`on fire: ${why}`] : []).concat(info.reasons).map((reason) => {
    const item = document.createElement("li");
    item.textContent = reason;
    return item;
  }));
  $("inspector").hidden = false;
}

function dropFocus() {
  recolour(null, new Set());
  setRoads(view.doc.roads);
  town3d.focused = [];
}

function clear() {
  view.selected = null;
  $("inspector").hidden = true;
  dropFocus();
}

async function select(owner) {
  if (!owner) return clear();
  const building = owner.kind === "building";
  const thing = building ? view.doc.buildings[owner.index] : view.doc.warehouses[owner.index];
  view.selected = thing;
  inspect(thing);
  const query = building ? `module=${encodeURIComponent(thing.path)}`
    : `package=${encodeURIComponent(thing.package)}`;
  try {
    const res = await fetch(`/focus?${query}`);
    if (view.selected !== thing) return;
    if (!res.ok) {
      dropFocus();
      return;
    }
    const answer = await res.json();
    if (view.selected !== thing) return;
    recolour(building ? answer.dim : null, new Set(answer.focused));
    setRoads(view.doc.roads, new Set(answer.lit));
    town3d.focused = answer.focused;
  } catch {
    if (view.selected === thing) dropFocus();
  }
}

// A click is a press and release that barely moved; a drag belongs to the camera.
function pickable(canvas, camera, meshesOf) {
  const ray = new THREE.Raycaster(), at = new THREE.Vector2();
  let down = null;
  canvas.addEventListener("pointerdown", (e) => {
    down = e.button === 0 ? [e.clientX, e.clientY] : null;
  });
  canvas.addEventListener("pointerup", (e) => {
    if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 5) return;
    down = null;
    const r = canvas.getBoundingClientRect();
    at.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(at, camera);
    const hit = ray.intersectObjects(meshesOf(), false).find((h) => h.instanceId !== undefined);
    select(hit ? hit.object.userData.boxes.items[hit.instanceId].owner : null);
  });
}

// Select a building and fly to it, close enough to read. The camera stays there until "0".
function goTo(path) {
  const [x, z] = view.centres.get(path), C = LOOK.CAMERA;
  const roof = px(view.doc.buildings.find((b) => b.path === path).tiers.at(-1).z1 + LOOK.ROOF_PX);
  view.flight = { x, z, distance: Math.max(C.follow_distance, roof * C.find_heights) };
  view.mode = L.PAUSED;
  refreshLegend();
  return town3d.select(path);
}

function openFind(open) {
  $("find").hidden = !open;
  $("find-text").value = "";
  $("find-miss").textContent = "";
  if (!open) return $("find-text").blur();
  $("find-paths").replaceChildren(...view.doc.buildings.map((b) => {
    const option = document.createElement("option");
    option.value = b.path;
    if (b.members.length) option.label = b.members.join(" ");
    return option;
  }));
  $("find-text").focus();
}

function wireFind() {
  $("find").addEventListener("submit", (e) => {
    e.preventDefault();
    const typed = $("find-text").value;
    const path = L.findBuilding(view.doc.buildings, typed);
    if (!path) {
      $("find-miss").textContent = typed.trim() ? `No building matches ${typed.trim()}` : "";
      return;
    }
    openFind(false);
    goTo(path);
  });
  $("find").addEventListener("keydown", (e) => {
    e.stopPropagation();   // digits typed here are part of a name, not a Clawd to follow
    if (e.key === "Escape") openFind(false);
  });
}

function pressKey(key) {
  if (!view.live) return;
  view.flight = null;
  view.mode = L.pressKey(view.mode, key, view.live);
  refreshLegend();
}

function wire(renderer, camera) {
  pickable(renderer.domElement, camera,
    () => [view.walls, view.windows, view.warehouses].filter(Boolean));
  window.addEventListener("keydown", (e) => {
    if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === "Escape") {
      $("key").hidden = true;
      openFind(false);
      clear();
    } else if (e.key === "?") $("key").hidden = !$("key").hidden;
    else if (e.key === "/") {
      e.preventDefault();   // Firefox opens its own find bar
      openFind(true);
    }
    else if (/^[0-9]$/.test(e.key)) pressKey(e.key);
  });
  town3d.select = (path) => {
    const index = view.doc.buildings.findIndex((b) => b.path === path);
    return select(index < 0 ? null : { kind: "building", index });
  };
  town3d.press = pressKey;
  town3d.goTo = goTo;
  wireFind();
}

// The scene is drawn to a texture, then to the screen on a grid of DITHER.pixel squares with a
// 4x4 ordered dither between DITHER.levels shades per channel. The texture holds linear colour,
// so the shader converts to sRGB before it quantises, as the screen would.
function ditherPass(renderer) {
  const D = LOOK.DITHER, size = renderer.getDrawingBufferSize(new THREE.Vector2());
  const target = new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType, samples: 4 });
  const uniforms = {
    scene: { value: target.texture }, size: { value: size },
    pixel: { value: D.pixel * renderer.getPixelRatio() }, levels: { value: D.levels },
    strength: { value: D.strength },
  };
  const material = new THREE.ShaderMaterial({
    uniforms, depthTest: false, depthWrite: false,
    vertexShader: "varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }",
    fragmentShader: `
      uniform sampler2D scene; uniform vec2 size; uniform float pixel, levels, strength;
      const float BAYER[16] = float[16](0., 8., 2., 10., 12., 4., 14., 6., 3., 11., 1., 9., 15., 7., 13., 5.);
      vec3 srgb(vec3 c) { return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)); }
      void main() {
        vec2 cell = floor(gl_FragCoord.xy / pixel);
        vec3 c = srgb(texture2D(scene, (cell + 0.5) * pixel / size).rgb);
        int i = int(mod(cell.x, 4.0)) + 4 * int(mod(cell.y, 4.0));
        float t = ((BAYER[i] + 0.5) / 16.0 - 0.5) * strength;
        gl_FragColor = vec4(clamp(floor(c * (levels - 1.0) + 0.5 + t) / (levels - 1.0), 0.0, 1.0), 1.0);
      }`,
  });
  const screen = new THREE.Scene();
  screen.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material));
  const flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  return {
    render(scene, camera) {
      renderer.setRenderTarget(target);
      renderer.render(scene, camera);
      renderer.setRenderTarget(null);
      renderer.render(screen, flat);
    },
    resize() {
      renderer.getDrawingBufferSize(size);
      target.setSize(size.x, size.y);
    },
  };
}

function run(renderer, camera, controls) {
  let frames = 0, since = performance.now(), last = since;
  renderer.setAnimationLoop((now) => {
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    controls.update();
    burn(view.fire, now / 1000);
    drift(now / 1000);
    const nowSec = serverNow();
    applyDrops(nowSec);
    applyPulses(now / 1000);
    placeClawds(nowSec, camera);
    if (view.live) {
      const prev = view.mode;
      view.mode = L.settle(view.mode, view.live);
      if (view.mode !== prev) refreshLegend();
    }
    followCamera(camera, controls, dt);
    camera.updateMatrixWorld();   // labels are projected before the render refreshes it
    placeLabels(camera, controls);
    view.dither.render(view.scene, camera);
    town3d.ready = true;
    frames += 1;
    if (now - since >= 1000) {
      town3d.fps = (frames * 1000) / (now - since);
      frames = 0;
      since = now;
    }
  });
}

async function start() {
  const began = performance.now();
  if (town3d.missing.length) throw new Error(`look.js doesn't define ${town3d.missing.join(", ")}`);
  const res = await fetch("/town.json");
  if (!res.ok) throw new Error(`Couldn't load the town (${res.status}).`);
  const doc = await res.json();
  view.doc = doc;
  view.centres = buildingCentres(doc);
  view.places = namedPlaces(doc);
  checkKinds(doc);
  if (town3d.missing.length) throw new Error(`look.js doesn't define ${town3d.missing.join(", ")}`);
  $("line1").textContent = `${doc.repo}: ${doc.buildings.length} buildings, ` +
    `${doc.warehouses.length} warehouses`;
  $("line3").textContent = HINT;
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true });
  } catch {
    town3d.error = "no webgl";
    show("WebGL isn't available in this browser, so the 3D town can't be drawn.");
    if (doc.live) connect();
    return;
  }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  document.body.appendChild(renderer.domElement);
  view.dither = ditherPass(renderer);
  build(doc);
  town3d.buildings = doc.buildings.length;
  town3d.warehouses = doc.warehouses.length;
  const { camera, controls } = makeCamera(doc, renderer.domElement);
  view.controls = controls;
  // For scripts/portshot.py: hold the camera on (x, z) from distance d, at azimuth/polar degrees.
  town3d.aim = (x, z, d, azimuthDeg = 45, polarDeg = 55) => {
    view.mode = L.PAUSED;
    const a = THREE.MathUtils.degToRad(azimuthDeg), p = THREE.MathUtils.degToRad(polarDeg);
    controls.target.set(x, 0, z);
    camera.position.set(x + d * Math.sin(p) * Math.sin(a), d * Math.cos(p),
      z + d * Math.sin(p) * Math.cos(a));
    controls.update();
  };
  town3d.warehouseLots = () => (view.doc?.warehouses || []).map((w) => ({ package: w.package,
    lot: w.lot, facing: I.portSide(view.doc, w), wet: I.portWet(view.doc, w, view.doc.isle.coast,
      LOOK.WAREHOUSE) }));
  window.addEventListener("resize", () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
    view.dither.resize();
  });
  wire(renderer, camera);
  if (doc.live) connect();
  town3d.build_ms = Math.round(performance.now() - began);
  run(renderer, camera, controls);
}

start().catch((e) => {
  town3d.error = e.message || String(e);
  show(town3d.error);
});
