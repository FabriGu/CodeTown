// How the 3D town looks: every colour, size and camera setting. This is the designer's file.
// Colours are [r, g, b] from 0 to 255, starting from drawtown's palette. Heights in px are the
// pixel town's; PX_PER_UNIT turns them into tiles. town3d.js names any key it needs that's
// missing here, so a restyle that drops one fails loudly.

// iso.TILE_W / √2: a tower is as tall, for its footprint, as in the pixel town.
export const PX_PER_UNIT = 12 / Math.SQRT2;
export const BACKGROUND = [30, 66, 112];
// How bright each face of every box is, like drawtown's tier walls. +Z is the pixel town's
// left wall and +X its right; the other two only show when you orbit round.
export const FACES = { top: 1.08, bottom: 0.5, pz: 0.95, px: 0.74, nz: 0.86, nx: 0.66 };

export const GROUND = {
  grass: [86, 156, 70], water: [60, 124, 196], quay: [150, 112, 74], dock: [150, 112, 74],
  street: [164, 160, 166], avenue: [148, 144, 149], lot: [178, 142, 98],
  plot: [124, 152, 122], vacant: [170, 134, 92], site: [128, 94, 64],
};
export const TILE_THICKNESS = 0.2;
export const WATER_DROP = 0.12;
export const TREE = {
  trunk: [122, 82, 50], leaves: [[60, 128, 58], [70, 140, 62], [52, 116, 52]],
  trunk_width: 0.14, trunk_height: 0.35, crown: 0.55,
};

export const WALLS = [[222, 208, 182], [210, 200, 186], [218, 196, 170], [200, 192, 180]];
export const ALTERNATE_SHADE = 0.84;
export const AMBER = [236, 160, 40];
export const ROOFS = [[84, 108, 150], [150, 92, 76], [88, 132, 102], [132, 104, 156],
  [160, 138, 84], [80, 132, 140], [152, 102, 124], [112, 112, 124]];
export const ROOF_PX = 2;
export const FOCUS_ROOF = [250, 250, 250];
export const GLASS = { lit: [240, 212, 140], dark: [46, 52, 70], door: [100, 62, 40], board: [138, 98, 62] };
export const WINDOW = {
  width: 0.16, depth: 0.03, spacing: 0.32, margin: 0.12,
  height_px: 2, row_gap_px: 2, bottom_px: 2, top_px: 1,
};
export const WEED = { colour: [70, 120, 52], size: 0.08, count: 14 };
export const FIRE = {
  flames: [[255, 240, 140], [255, 196, 60], [255, 128, 32], [228, 64, 28]],
  smoke: [[120, 116, 120], [92, 90, 96], [70, 68, 74]],
  cubes: 48, size: 0.3, speed: 0.9, flicker: 8, flame_rise: 1.6, smoke_rise: 5, min_side: 0.9,
};

// A port (warehouse) is a boathouse on its lot. Units are tiles for a lot of `lot`, scaled to
// bigger lots across (not up); d runs from the water edge (0) to the road edge (lot), u across it. The first
// `slip` rows (scaled with the lot) are water when the port is wet. Each part is [pick, colour, u0, u1, y0, y1, d0, d1,
// when?]: y0 "water" sits in the water (on the deck when dry), when "wet" or "dry" keeps the box
// to that kind of port. crates are slots for 1 to 4 crates (more users, more crates), cargo_slot
// holds one container in a cargo colour picked by the package's name. top is the highest box.
export const WAREHOUSE = {
  lot: 2, slip: 1, top: 1.25,
  colours: {
    wall: [178, 74, 54], trim: [238, 228, 208], roof: [78, 84, 98], ridge: [58, 62, 74], floor: [120, 84, 54],
    pile: [92, 64, 42], plank_a: [172, 128, 82], plank_b: [152, 110, 70], opening: [40, 44, 60],
    door: [100, 62, 40], lit: [240, 212, 140], hull: [238, 234, 224], inner: [140, 98, 60],
    sail: [250, 246, 236], mast: [112, 78, 48], beacon: [255, 226, 140], cap: [200, 92, 52],
    crate: [176, 132, 80], barrel: [122, 82, 50],
  },
  parts: [
    // piles: four in the water, two on the landing
    ["pile", "pile", 0.10, 0.18, "water", 0.14, 0.08, 0.16],
    ["pile", "pile", 1.18, 1.26, "water", 0.14, 0.08, 0.16],
    ["pile", "pile", 0.10, 0.18, "water", 0.14, 0.88, 0.96],
    ["pile", "pile", 1.18, 1.26, "water", 0.14, 0.88, 0.96],
    ["pile", "pile", 0.10, 0.18, 0, 0.14, 1.34, 1.42],
    ["pile", "pile", 1.18, 1.26, 0, 0.14, 1.34, 1.42],
    // the boathouse: floor, walls, a stepped gable roof with a dark ridge toward the water
    ["floor", "floor", 0.06, 1.34, 0.14, 0.20, 0.03, 1.47],
    ["wall", "wall", 0.14, 1.26, 0.20, 0.86, 0.10, 1.40],
    ["roof", "roof", 0.02, 1.38, 0.86, 0.97, 0.01, 1.49],
    ["roof", "roof", 0.22, 1.18, 0.97, 1.08, 0.01, 1.49],
    ["roof", "roof", 0.42, 0.98, 1.08, 1.19, 0.01, 1.49],
    ["roof", "ridge", 0.62, 0.78, 1.19, 1.25, 0.01, 1.49],
    ["door", "opening", 0.41, 0.99, 0.20, 0.62, 0.09, 0.11],
    ["door", "trim", 0.41, 0.99, 0.62, 0.66, 0.08, 0.11],
    ["door", "door", 0.57, 0.83, 0.20, 0.56, 1.39, 1.42],
    ["window", "lit", 1.26, 1.28, 0.44, 0.66, 0.94, 1.12],
    ["window", "lit", 0.12, 0.14, 0.44, 0.66, 0.94, 1.12],
    // the landing: planks across the road-side row (and the water-side row on a dry port), a barrel
    ["deck", "plank_a", 0, 2, 0, 0.04, 1.02, 1.24],
    ["deck", "plank_b", 0, 2, 0, 0.04, 1.27, 1.49],
    ["deck", "plank_a", 0, 2, 0, 0.04, 1.52, 1.74],
    ["deck", "plank_b", 0, 2, 0, 0.04, 1.77, 1.99],
    ["deck", "plank_b", 0, 1.74, 0, 0.04, 0.02, 0.24, "dry"],
    ["deck", "plank_a", 0, 1.74, 0, 0.04, 0.27, 0.49, "dry"],
    ["deck", "plank_b", 0, 1.74, 0, 0.04, 0.52, 0.74, "dry"],
    ["deck", "plank_a", 0, 1.74, 0, 0.04, 0.77, 0.99, "dry"],
    ["crate", "barrel", 1.64, 1.82, 0.04, 0.24, 1.70, 1.88],
    // the pier along the far side of the slip, on two piles, with a beacon at its end
    ["pier", "plank_a", 1.76, 1.98, 0.02, 0.07, 0.02, 1.02],
    ["pile", "pile", 1.83, 1.91, "water", 0.02, 0.06, 0.14],
    ["pile", "pile", 1.83, 1.91, "water", 0.02, 0.52, 0.60],
    ["beacon", "trim", 1.845, 1.895, 0.07, 0.66, 0.075, 0.125],
    ["beacon", "beacon", 1.815, 1.925, 0.66, 0.77, 0.045, 0.155],
    ["beacon", "cap", 1.805, 1.935, 0.77, 0.80, 0.035, 0.165],
    // a sailboat moored in the slip, bow to the open water
    ["boat", "hull", 1.40, 1.68, -0.15, -0.04, 0.14, 0.84, "wet"],
    ["boat", "hull", 1.46, 1.62, -0.13, -0.04, 0.06, 0.14, "wet"],
    ["boat", "inner", 1.44, 1.64, -0.04, -0.03, 0.20, 0.78, "wet"],
    ["boat", "mast", 1.52, 1.56, -0.03, 0.62, 0.28, 0.32, "wet"],
    ["boat", "sail", 1.53, 1.55, 0.06, 0.34, 0.33, 0.62, "wet"],
    ["boat", "sail", 1.53, 1.55, 0.34, 0.58, 0.33, 0.50, "wet"],
  ],
  // [u0, u1, y0, y1, d0, d1] on the landing, away from the land door; the 4th sits on the 1st.
  crates: [
    [1.30, 1.54, 0.04, 0.28, 1.46, 1.70],
    [1.62, 1.84, 0.04, 0.26, 1.42, 1.64],
    [0.10, 0.32, 0.04, 0.26, 1.62, 1.84],
    [1.31, 1.53, 0.28, 0.50, 1.47, 1.69],
  ],
  cargo_slot: [1.32, 1.76, 0.04, 0.26, 1.06, 1.32],
  // rust, ochre, teal, slate blue, sage, plum: muted, no cycle-road red, no scaffold yellow
  cargo: [[150, 96, 72], [176, 146, 84], [84, 120, 118], [92, 104, 140], [112, 128, 92], [138, 104, 124]],
};

export const ROADS = {
  road: [82, 84, 96], highway: [58, 60, 70], uses: [80, 168, 255], "used by": [236, 96, 196],
  backwards: [232, 112, 36], cycle: [214, 46, 46],
};
export const ROAD_LIFT = 0.012;
// Every import is always drawn, as a transit map after Vignelli's subway diagram: each building's
// roads are one line in one of LINES (no reds or oranges, which mean cycle and backwards), on a
// pale casing that keeps lines sharing a street apart. Sizes are in tiles; band is how much of a
// street a bundle may fill, fill how much of its lane a line takes once a street gets crowded.
// When something is selected, every road that isn't its own moves dim of the way to grey.
export const LINES = [[0, 57, 166], [0, 147, 60], [252, 204, 10], [185, 51, 173], [0, 161, 222],
  [153, 102, 51], [108, 190, 69], [0, 98, 100], [120, 80, 200], [196, 160, 0]];
export const TRANSIT = {
  width: 0.1, casing: 0.025, spacing: 0.14, band: 0.92, fill: 0.78,
  casing_colour: [246, 244, 238], grey: [150, 150, 156], dim: 0.72,
  station: 0.3, ring: 0.07, station_colour: [252, 252, 250], ring_colour: [30, 30, 34],
};
// The finished picture goes through an ordered dither on a coarse grid, like the terminal
// town's half-block pixels. pixel is in CSS pixels; levels is shades per colour channel.
export const DITHER = { pixel: 2, levels: 20, strength: 1 };

// Distances are in tiles; max is a multiple of the town's longer side. The first frame stands
// as near as keeps everything built inside frame: [half the width, [bottom, top]] of the screen,
// where the whole screen is -1 to 1 each way. The top stops short of the status strip.
export const CAMERA = {
  fov: 35, elevation_deg: 30, azimuth_deg: 45, frame: [0.92, [-0.86, 0.84]],
  min_distance: 3, max_distance: 3, max_polar_deg: 85,
  // Following a Clawd: follow_distance tiles back when it stands, plus follow_spread tiles for
  // each tile between it and where it is walking, so both stay in shot.
  follow_ease: 2.2, follow_distance: 26, follow_spread: 1.5,
  // Flying to a building stands at least this many of its heights back, so its roof is in shot.
  find_heights: 4,
  // How much of the island's rock (0 none, 1 down to its point) the first frame keeps in view.
  show_depth: 0.45,
};

// Clawds, Town Hall, edited buildings and districts are always named. The max_buildings tallest
// buildings are named too, fading out between fade.start and fade.end tiles from the camera.
export const LABEL = { fade: { start: 50, end: 62 }, lift: 0.35, district_lift: 0.6,
  max_scaffold: 8, max_buildings: 16 };

// Watch. SCARVES are watch's team palette, in the order watch.json assigns them.
export const SCARVES = [[165, 91, 91], [140, 113, 35], [165, 165, 74], [85, 89, 49],
  [103, 165, 41], [27, 89, 22], [49, 140, 49], [91, 165, 103]];
// A Clawd is boxes in voxels: [x, y, z, width, height, depth, part], feet at y = 0, facing +z.
export const CLAWD = {
  voxel: 0.11,
  colours: { body: [217, 119, 87], dark: [178, 92, 64], eyes: [28, 24, 22],
    reviewer: [150, 150, 156], glasses: [30, 26, 24], hat: [60, 60, 70] },
  body: [[0, 5, 0, 7, 2, 4, "body"], [0, 3.5, 0, 9, 1, 4, "body"], [0, 2.5, 0, 7, 1, 4, "dark"],
    [-1.5, 5.3, 2.05, 1, 1, 0.1, "eyes"], [1.5, 5.3, 2.05, 1, 1, 0.1, "eyes"]],
  legs: [
    [[-3, 1, 0, 1, 2, 1, "dark"], [-1, 1, 0, 1, 2, 1, "dark"], [1, 1, 0, 1, 2, 1, "dark"], [3, 1, 0, 1, 2, 1, "dark"]],
    [[-3, 1, 0, 1, 2, 1, "dark"], [-1, 1.5, 0, 1, 1, 1, "dark"], [1, 1, 0, 1, 2, 1, "dark"], [3, 1.5, 0, 1, 1, 1, "dark"]],
    [[-3, 1.5, 0, 1, 1, 1, "dark"], [-1, 1, 0, 1, 2, 1, "dark"], [1, 1.5, 0, 1, 1, 1, "dark"], [3, 1, 0, 1, 2, 1, "dark"]],
  ],
  scarf: [[0, 4.2, 0, 7.4, 0.6, 4.4, "scarf"], [2.4, 3.4, 2.3, 1, 1.4, 0.3, "scarf"]],
  glasses: [[-1.5, 5.3, 2.15, 1.6, 1.4, 0.12, "glasses"], [1.5, 5.3, 2.15, 1.6, 1.4, 0.12, "glasses"],
    [0, 5.5, 2.15, 1.4, 0.3, 0.12, "glasses"]],
  hat: [[0, 6.5, 0, 5, 1, 3.6, "hat"], [0, 7.5, 0, 3.4, 1, 2.6, "hat"], [0, 8.4, 0, 2, 0.8, 1.6, "hat"],
    [0, 9.1, 0, 0.8, 0.6, 0.8, "hat"]],
  bob_px: 1,
  // Seen from more than near tiles away a Clawd is drawn bigger, up to max_grow times, so it
  // stays findable in a wide shot. The beacon floats over its head; sizes are in voxels.
  near: 24, max_grow: 4,
  beacon: { colour: [255, 92, 40], size: 2.6, height: 12.5, bob: 0.9, speed: 4, spin: 2 },
};
// hammer.time is the longest a hammering lasts (crowd.WORK_TIME); a commit's is cut short.
export const POSES = { hammer: { time: 1.5, bounces: 6, height_px: 4 },
  hop: { heights_px: [15, 8, 4], time: 0.15 }, peer: { lean_deg: 18 } };
// Scaffolding is the team's scarf colour made brighter, so it stands out from the walls.
export const SCAFFOLD = { pole: 0.07, rail: 0.06, rail_every_px: 6, gap: 0.24, over_px: 3, brighten: 1.3,
  plank: 0.04, brace: 0.04, brace_steps: 7, mast: 0.08, crane_height: 1.1, jib: 1.3, counter: 0.3,
  cable: 0.02, drop: 0.7, hook: 0.1, worker: 0.07,
  colours: { pole: [150, 156, 166], plank: [176, 130, 80], brace: [120, 126, 136], crane: [246, 190, 40],
    weight: [80, 82, 90], cable: [40, 40, 44], load: [176, 130, 80], vest: [255, 128, 32],
    skin: [232, 186, 150], hat: [255, 214, 40] } };
// A building flashes toward colour when its first edit lands: flashes blinks over time seconds.
export const PULSE = { colour: [255, 244, 200], time: 1.6, flashes: 3, strength: 0.85 };
// A building edited again while already scaffolded: one short, softer blink.
export const PULSE_REPEAT = { colour: [255, 244, 200], time: 0.6, flashes: 1, strength: 0.45 };
export const SITE = { colour: [116, 84, 56], width: 0.7, height_px: 0.5, frame: 0.05, frame_px: 1.5 };
export const FLAG = { pole: [220, 220, 228], pole_height: 1.1, pole_width: 0.04,
  cloth_width: 0.36, cloth_height: 0.22 };
// Town Hall is an open pavilion over the hall tile, so Clawds can stand in it and streets can
// run through it: boxes are [x, y, z, width, height, depth, part] in tiles from the middle of
// the tile at ground level. Its flag is the beacon's orange. height is the top of the flagpole.
export const HALL = {
  colours: { stone: [232, 226, 212], roof: [150, 92, 76], pole: [220, 220, 228], flag: [255, 92, 40] },
  boxes: [
    [-0.62, 0.95, -0.62, 0.2, 1.9, 0.2, "stone"], [0.62, 0.95, -0.62, 0.2, 1.9, 0.2, "stone"],
    [-0.62, 0.95, 0.62, 0.2, 1.9, 0.2, "stone"], [0.62, 0.95, 0.62, 0.2, 1.9, 0.2, "stone"],
    [0, 2.0, 0, 1.64, 0.2, 1.64, "stone"], [0, 2.22, 0, 1.3, 0.24, 1.3, "roof"],
    [0, 2.45, 0, 0.8, 0.22, 0.8, "roof"], [0, 3.2, 0, 0.07, 1.3, 0.07, "pole"],
    [0.3, 3.62, 0, 0.54, 0.36, 0.05, "flag"],
  ],
  height: 3.85,
};
export const DROP = { height_px: 48, time: 0.42 };

// Round 3: the floating island. Decoration only; none of it carries data.
// The sky, top of the screen to bottom: [where, rgb]. BACKGROUND above is its fallback.
export const SKY = [[0, [74, 132, 214]], [0.55, [168, 210, 246]], [1, [236, 226, 236]]];
// The rock under the land, in tiles: layers of blocks, each layer taper tiles narrower per side
// (growing by taper_grow a layer), jag how much lower a block may hang than its layer.
export const ISLAND = {
  top: 0.2, block: 2, ring: 2, layer: 0.8, grow: 0.04, jag: 0.9, taper: 0.45, taper_grow: 0.3,
  earth_layers: 3, earth: [[132, 92, 58], [118, 82, 52], [144, 102, 64]],
  stone: [[112, 108, 112], [96, 92, 98], [126, 120, 122], [84, 80, 88]],
  bank: [86, 156, 70],
  // The organic outline: land is within reach (+ up to wobble, in blocks of wobble_cell) of
  // something built. The rock under it deepens slope tiles per tile from the coast.
  reach: 3, wobble: 2, wobble_cell: 3, slope: 0.85, lip: 0.4, earth_depth: 1.3,
};
// Waterfalls: edge water spills in falls width tiles wide every period tiles, offset along the
// edge. A fall drops `fall` of the island's depth, fading from water to fade.
export const FALLS = {
  period: 11, width: 2, offset: 4, thickness: 0.18, segment: 0.8, lip: 0.12, fall: 0.7,
  water: [96, 168, 232], fade: [226, 236, 246],
  streaks: 6, streak: [236, 246, 255], streak_size: [0.16, 0.6], speed: 0.9,
  mist: [244, 248, 252], mist_puffs: 5, mist_size: 0.5,
};
export const CLOUDS = {
  count: 16, puffs: 5, size: 4, near: 0.6, far: 1.3, low: -30, high: 8, spin: 0.004,
  colours: [[252, 252, 255], [238, 242, 250], [224, 230, 244]],
};
export const ROCKS = {
  count: 7, size: 2.4, near: 0.62, far: 0.95, low: -14, high: 4, grass: [92, 162, 74],
  bob: 0.35, speed: 0.4,
};
export const BRIDGE = { wood: [156, 112, 70], rail_colour: [112, 78, 48], deck: 0.12,
  inset: 0.5, rail: 0.07, rail_height: 0.26 };
// A real town: paving, plaza, kerbs, lamps, fences and small props. Decoration only.
// tints are added to grass per district, so folders read as neighbourhoods.
export const STREETS = {
  cobble: 0.92, plaza_radius: 2, plaza: [[206, 196, 176], [190, 180, 162]],
  tints: [[0, 0, 0], [14, 8, -10], [-12, 6, 8], [10, -6, 4], [-6, 12, -8], [16, 14, -4]],
  kerb: 0.05, kerb_colour: [204, 202, 196],
  lamp_chance: 0.09, lamp_height: 0.75, lamp_pole: 0.05, lamp_head: 0.11,
  lamp_post: [52, 54, 62], lamp_light: [255, 226, 140],
  prop_chance: 0.12,
  things: [[0.42, 0.12, 0.14, [140, 96, 58]], [0.2, 0.2, 0.2, [168, 128, 76]],
    [0.16, 0.24, 0.16, [120, 74, 44]], [0.3, 0.16, 0.22, [110, 120, 96]]],
  fence: { height: 0.22, rail: 0.04, post: 0.06, colour: [236, 228, 210] },
  // A street with nothing built within serve tiles is drawn as grass.
  serve: 2,
};
// Open grass of at least min_tiles becomes a park: hedges round it, a pond in its middle.
export const PARKS = { min_tiles: 40, pond_radius: 2, hedge: 0.26, bench_chance: 0.3,
  hedge_colours: [[52, 110, 50], [60, 120, 54]], bench: [140, 96, 58] };
// Age (days since a commit touched the file; Python picks the stage): walls desaturate and
// darken, and old ones gather cracks, moss, missing bricks and rubble. Counts are per building.
export const AGE = {
  fresh: { desat: 0, dark: 1.05, cracks: 0, moss: 0, holes: 0, rubble: 0 },
  weathered: { desat: 0.3, dark: 0.88, cracks: 1, moss: 3, holes: 0, rubble: 0 },
  old: { desat: 0.6, dark: 0.7, cracks: 3, moss: 7, holes: 2, rubble: 4 },
  crumbling: { desat: 0.8, dark: 0.55, cracks: 5, moss: 12, holes: 5, rubble: 12 },
  crack: [40, 34, 32], crack_width: 0.05,
  moss: [[74, 120, 52], [92, 138, 60], [62, 104, 48]], moss_size: 0.15,
  hole: 0.18, hole_colour: [30, 26, 26],
  rubble: [[128, 120, 112], [104, 98, 94], [150, 140, 126]], rubble_size: 0.13,
};
// Townsfolk walk the streets that serve buildings: count people, steps tiles per route,
// speed tiles a second. Boxes are [y, width, height, part]; side moves them off the kerb line.
export const FOLK = {
  count: 18, steps: 40, speed: 0.55, side: 0.28, bob: 0.03,
  shirts: [[70, 110, 180], [180, 70, 70], [80, 150, 90], [200, 170, 60], [140, 90, 160], [230, 230, 230]],
  legs: [52, 52, 64], skin: [232, 186, 150], size: 0.12,
};
