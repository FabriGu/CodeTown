// The live watch's logic, with no drawing, so node --test can check it. Python decides where
// each Clawd goes; this only works out where it is now and what the camera should look at.

export const AUTO = { kind: "auto" };
export const PAUSED = { kind: "paused" };
export const follow = (n) => ({ kind: "follow", n });
const HINTS = "/ find  ? key  drag orbit  scroll zoom  click inspect  Esc clear";

export function offsetFor(clientSeconds, t) {
  return clientSeconds - t;
}

// Python's crowd interpolates between path[path_i] and path[path_i + 1] by walk_t and moves on
// one tile per step_time (the record's own, when it hurries); this walks on from where the record left off.
export function walkPosition(rec, now, stepTime) {
  const path = rec.path || [];
  if (rec.pose !== "walk" || path.length < 2) {
    return { x: rec.tile[0] + 0.5, z: rec.tile[1] + 0.5, facing: rec.facing, moving: false, step: 0 };
  }
  const last = path.length - 1;
  const progress = rec.path_i + rec.walk_t + Math.max(0, now - rec.at) / (rec.step_time || stepTime);
  if (progress >= last) {
    const [x, z] = path[last], [px, pz] = path[last - 1];
    return { x: x + 0.5, z: z + 0.5, facing: [x - px, z - pz], moving: false, step: last };
  }
  const i = Math.floor(progress), f = progress - i;
  const [ax, az] = path[i], [bx, bz] = path[i + 1];
  return { x: ax + 0.5 + (bx - ax) * f, z: az + 0.5 + (bz - az) * f, facing: [bx - ax, bz - az],
    moving: true, step: i };
}

export function poseLift(rec, now, poses, pxPerUnit) {
  const elapsed = Math.max(0, now - rec.at);
  if (rec.pose === "hop") {
    const { heights_px: heights, time } = poses.hop;
    const i = Math.floor(elapsed / time);
    if (i >= heights.length) return 0;
    const f = (elapsed - i * time) / time;
    return (heights[i] * 4 * f * (1 - f)) / pxPerUnit;
  }
  if (rec.pose === "hammer") {
    const { time, bounces, height_px: h } = poses.hammer;
    if (elapsed >= time) return 0;
    return (h * Math.abs(Math.sin((Math.PI * bounces * elapsed) / time))) / pxPerUnit;
  }
  return 0;
}

// drawtown.drop_offset: ease-out with a slight overshoot.
export function dropLift(elapsed, drop, pxPerUnit) {
  if (elapsed <= 0) return drop.height_px / pxPerUnit;
  if (elapsed >= drop.time) return 0;
  const u = elapsed / drop.time;
  return (drop.height_px * (1 - u) ** 2 * (1 + 0.12 * Math.sin(u * Math.PI))) / pxPerUnit;
}

export function applyState(msg) {
  return {
    version: msg.version,
    clawds: new Map(msg.clawds.map((r) => [r.id, { ...r, at: msg.t }])),
    scaffold: msg.scaffold, broken: msg.broken || {}, edits: msg.edits || {}, sites: msg.sites, flags: msg.flags, status: msg.status,
    camera: msg.camera,
  };
}

export function applyTick(live, msg) {
  for (const r of msg.clawds || []) live.clawds.set(r.id, { ...r, at: msg.t });
  for (const id of msg.gone || []) live.clawds.delete(id);
  for (const key of ["scaffold", "broken", "edits", "sites", "flags", "status", "camera"]) {
    if (key in msg) live[key] = msg[key];
  }
  return live;
}

const byFollow = (live, n) => [...live.clawds.values()].find((r) => r.follow === n) || null;

export function pressKey(mode, key, live) {
  if (key === "0") return AUTO;
  if (/^[1-9]$/.test(key) && byFollow(live, Number(key))) return follow(Number(key));
  return mode;
}

export function userMoved(mode) {
  return PAUSED;
}

// The building a typed name means: the exact path, else a file name that starts with it, else
// any path that has it, shortest first. A building of several files answers to each. null when
// nothing matches.
export function findBuilding(buildings, typed) {
  const want = typed.trim().toLowerCase();
  if (!want) return null;
  const rank = (path) => {
    const p = path.toLowerCase(), name = p.split("/").pop();
    return p === want ? 0 : name === want ? 1 : name.startsWith(want) ? 2 : p.includes(want) ? 3 : 4;
  };
  return buildings.flatMap((b) => [b.path, ...(b.members || [])].map((p) => [rank(p), p.length, b.path])).filter(([r]) => r < 4)
    .sort((a, b) => a[0] - b[0] || a[1] - b[1] || (a[2] < b[2] ? -1 : 1))[0]?.[2] ?? null;
}

// How old a building looks, in words, for the inspector.
export function ageLine(b) {
  if (!b.age_days) return "fresh: changed today or never committed";
  return `${b.age}: last commit ${b.age_days} day${b.age_days === 1 ? "" : "s"} ago`;
}

export function settle(mode, live) {
  return mode.kind === "follow" && !byFollow(live, mode.n) ? AUTO : mode;
}

export function cameraClawd(mode, live) {
  if (mode.kind === "follow") return byFollow(live, mode.n);
  if (mode.kind === "auto" && live.camera) return live.clawds.get(live.camera) || null;
  return null;
}

// Where the camera should look to follow a Clawd at [x, z]: at the Clawd when it is standing,
// and halfway to where it is walking when it has a way to go, from far enough back that both
// the Clawd and the building it is heading for are in shot. The shot tightens as it arrives.
export function followShot(at, rec, camera) {
  const path = rec.path || [];
  const end = rec.pose === "walk" && path.length ? path[path.length - 1] : null;
  const to = end ? [end[0] + 0.5, end[1] + 0.5] : at;
  const apart = Math.hypot(to[0] - at[0], to[1] - at[1]);
  return { x: (at[0] + to[0]) / 2, z: (at[1] + to[1]) / 2,
    distance: camera.follow_distance + apart * camera.follow_spread };
}

// A Clawd standing at Town Hall has nothing to show; the camera goes back to the whole town.
export function restingAtHall(rec, hall, reach = 2) {
  return rec.pose === "idle" && !!hall
    && Math.max(Math.abs(rec.tile[0] - hall[0]), Math.abs(rec.tile[1] - hall[1])) <= reach;
}

export function legend(live, mode) {
  const parts = ["0 auto", ...[...live.clawds.values()].filter((r) => r.follow != null)
    .sort((a, b) => a.follow - b.follow).map((r) => `${r.follow} ${r.team || "?"}`)];
  const state = mode.kind === "follow" ? `[following ${mode.n}]`
    : mode.kind === "paused" ? "[paused, 0 resumes]" : "[auto]";
  return `${parts.join("  ")}  ·  ${HINTS}   ${state}`;
}

export function labelOpacity(distance, fade) {
  if (distance <= fade.start) return 1;
  if (distance >= fade.end) return 0;
  return 1 - (distance - fade.start) / (fade.end - fade.start);
}

// How far a building that was just edited is pushed toward the flash colour, elapsed seconds
// after the edit: `flashes` blinks that start at full and die away by pulse.time.
// Buildings changed again while already under scaffolding: they get the small pulse.
export function repeatEdits(before, after, scaffolded) {
  return Object.keys(after || {}).filter((p) => scaffolded.has(p) && after[p] > ((before || {})[p] || 0));
}

export function pulseAmount(elapsed, pulse) {
  const u = elapsed / pulse.time;
  if (u < 0 || u >= 1) return 0;
  return pulse.strength * (1 - u) * (0.5 + 0.5 * Math.cos(u * pulse.flashes * 2 * Math.PI));
}

// Which labels to show when some would cover others: boxes are {key, x, y, w, h} in screen
// pixels, most important first, and a box is dropped if it touches one already kept.
export function uncrowded(boxes, gap = 2) {
  const kept = [];
  for (const b of boxes) {
    const hit = kept.some((k) => b.x < k.x + k.w + gap && k.x < b.x + b.w + gap
      && b.y < k.y + k.h + gap && k.y < b.y + b.h + gap);
    if (!hit) kept.push(b);
  }
  return new Set(kept.map((b) => b.key));
}

export function nearestScaffold(scaffold, centres, target, n = 8) {
  return Object.keys(scaffold).filter((p) => centres.has(p))
    .map((p) => [p, Math.hypot(centres.get(p)[0] - target[0], centres.get(p)[1] - target[1])])
    .sort((a, b) => a[1] - b[1] || (a[0] < b[0] ? -1 : 1)).slice(0, n).map(([p]) => p);
}

export function newBuildings(oldDoc, newDoc) {
  const had = new Set(oldDoc.buildings.map((b) => b.path));
  return new Set(newDoc.buildings.filter((b) => !had.has(b.path)).map((b) => b.path));
}

export function clawdTurn(rec, facing, leanDeg) {
  const y = Math.atan2(facing[0], facing[1]);
  const x = rec.pose === "peer" ? (leanDeg * Math.PI) / 180 : 0;
  return { x, y, order: "YXZ" };
}

export function siteExtent(sites, size) {
  const [gridW, gridH] = size;
  let maxX = gridW, maxZ = gridH;
  for (const site of sites || []) {
    maxX = Math.max(maxX, site.tile[0] + site.size);
    maxZ = Math.max(maxZ, site.tile[1] + site.size);
  }
  return { maxX, maxZ };
}

function siteOverflows(site, gridW, gridH) {
  const [tx, tz] = site.tile;
  return tz >= gridH || tx >= gridW;
}

export function siteBoxes(sites, size, T, pxPerUnit) {
  const [gridW, gridH] = size;
  const plots = [];
  let maxZ = gridH - 1, maxX = gridW - 1;
  for (let i = 0; i < sites.length; i++) {
    const site = sites[i];
    const [tx, tz] = site.tile;
    maxZ = Math.max(maxZ, tz + site.size - 1);
    maxX = Math.max(maxX, tx + site.size - 1);
    const w = T.width * site.size;
    const slabH = T.height_px / pxPerUnit;
    const frameH = T.frame_px / pxPerUnit;
    const f = T.frame;
    const cx = tx + site.size / 2, cz = tz + site.size / 2;
    plots.push([cx, slabH / 2, cz, w, slabH, w, "slab", i]);
    plots.push([cx, frameH / 2, cz + w / 2, w, frameH, f, "frame", i]);
    plots.push([cx, frameH / 2, cz - w / 2, w, frameH, f, "frame", i]);
    plots.push([cx + w / 2, frameH / 2, cz, f, frameH, w, "frame", i]);
    plots.push([cx - w / 2, frameH / 2, cz, f, frameH, w, "frame", i]);
  }
  const ground = new Set();
  if (sites.some((site) => siteOverflows(site, gridW, gridH))) {
    const xMax = Math.max(gridW - 1, maxX);
    for (let z = gridH; z <= maxZ; z++) {
      for (let x = 0; x <= xMax; x++) ground.add(`${x},${z}`);
    }
    for (const site of sites) {
      const [tx, tz] = site.tile;
      for (let dz = 0; dz < site.size; dz++) {
        for (let dx = 0; dx < site.size; dx++) {
          const x = tx + dx, z = tz + dz;
          if (x >= gridW || z >= gridH) ground.add(`${x},${z}`);
        }
      }
    }
  }
  return { plots, ground: [...ground].map((key) => key.split(",").map(Number)) };
}

export function scaffoldBoxes(b, halfW, S, roofPx, pxPerUnit) {
  const [x, z, size] = b.lot;
  const cx = x + size / 2, cz = z + size / 2;
  const bottom = b.tiers[0], top = b.tiers[b.tiers.length - 1];
  const side = bottom.half / halfW;
  const hPx = top.z1 + roofPx + S.over_px;
  const h = hPx / pxPerUnit;
  const n = Math.max(1, Math.round(hPx / S.rail_every_px));
  const off = side / 2 + S.gap;
  const poleX = [cx - off, cx + off], poleZ = [cz - off, cz + off];
  const boxes = [];
  for (const px of poleX) {
    for (const pz of poleZ) boxes.push([px, h / 2, pz, S.pole, h, S.pole]);
  }
  const span = side + 2 * S.gap + S.pole;
  for (let i = 1; i <= n; i++) {
    const y = (h * i) / n;
    boxes.push([cx, y, poleZ[0], span, S.rail, S.rail]);
    boxes.push([cx, y, poleZ[1], span, S.rail, S.rail]);
    boxes.push([poleX[0], y, cz, S.rail, S.rail, span]);
    boxes.push([poleX[1], y, cz, S.rail, S.rail, span]);
  }
  return boxes;
}
