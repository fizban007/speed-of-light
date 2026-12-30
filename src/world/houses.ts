import type { FinishName, Skin } from './finishes';
import type { MeshBuilder } from './meshBuilder';
import type { Random } from './random';

export const BAY = 3.2;
const GROUND = 4;
const STOREY = 3.3;
const EDGE = 1.1;

export interface House {
  bays: number;
  /** storeys above the ground floor */
  storeys: number;
  depth: number;
  wall: FinishName;
  trim: FinishName;
  frames: FinishName;
  roof: 'mansard' | 'gable';
  shop?: { sign: number; joinery: FinishName; awning?: FinishName };
  balconies: 'none' | 'some' | 'floor';
  shutters?: FinishName;
}

export function randomHouse(rnd: Random, index: number): Omit<House, 'bays'> {
  const wall = rnd.pick<FinishName>(['stuccoCream', 'stuccoOchre', 'stuccoRose', 'stuccoSage', 'stuccoBlue', 'stuccoGrey', 'brickwork', 'brickwork', 'ashlar', 'ashlar']);
  const formal = wall === 'ashlar' || rnd.chance(0.35);
  return {
    storeys: rnd.int(2, 4),
    depth: 12,
    wall,
    trim: wall === 'stuccoGrey' || wall === 'stuccoCream' ? 'concrete' : 'stone',
    frames: rnd.pick<FinishName>(['whiteWood', 'whiteWood', 'greenWood']),
    roof: formal ? 'mansard' : 'gable',
    shop: rnd.chance(0.7)
      ? {
          sign: index,
          joinery: rnd.pick<FinishName>(['greenWood', 'blueWood', 'redWood', 'iron']),
          awning: rnd.chance(0.6) ? rnd.pick<FinishName>(['awningRed', 'awningGreen', 'awningBlue']) : undefined,
        }
      : undefined,
    balconies: formal ? rnd.pick(['floor', 'some'] as const) : rnd.pick(['none', 'none', 'some'] as const),
    shutters: !formal && rnd.chance(0.55) ? rnd.pick<FinishName>(['greenWood', 'blueWood', 'whiteWood']) : undefined,
  };
}

/** Builds facing +z, with the front wall in the plane z = 0 and centred on x = 0. */
export function buildHouse(mesh: MeshBuilder, house: House, rnd: Random, signRow: (i: number) => number) {
  const { bays, storeys, depth, wall, trim } = house;
  const half = (bays * BAY) / 2;
  const top = GROUND + storeys * STOREY;
  const seed = () => rnd.int(0, 999);

  if (house.shop) shopFront(mesh, house, house.shop, half, seed, signRow);
  else stoneGroundFloor(mesh, house, half, seed);

  mesh.moulding(-half, half, GROUND - 0.18, 0, [[0, 0], [0.06, 0.1], [0.12, 0.1], [0.18, 0.18], [0.24, 0.18], [0.26, 0]], trim, EDGE);

  for (let floor = 0; floor < storeys; floor++) {
    const y = GROUND + floor * STOREY;
    const continuous = house.balconies === 'floor' && floor === 0;
    for (let bay = 0; bay < bays; bay++) {
      const x = -half + (bay + 0.5) * BAY;
      const balcony = continuous || (house.balconies === 'some' && (bay + floor) % 2 === 0);
      windowBay(mesh, house, x, y, STOREY, { width: 1.15, sill: balcony ? 0.12 : 0.75, head: 2.65, seed: seed() });
      if (balcony && !continuous) balconyAt(mesh, x, y + 0.05, 2, 0.75);
    }
    if (continuous) balconyAt(mesh, 0, y + 0.05, 2 * half - 0.3, 0.85);
  }

  // Corner stones, cornice
  for (const side of [-1, 1])
    for (let y = GROUND + 0.35, k = 0; y < top - 0.5; y += 0.42, k++)
      mesh.box([side * (half - (k % 2 ? 0.17 : 0.27)), y + 0.19, 0], [k % 2 ? 0.34 : 0.54, 0.38, 0.09], trim, EDGE, { back: null });
  mesh.moulding(-half, half, top - 0.42, 0, [[0, 0], [0.05, 0.08], [0.16, 0.08], [0.26, 0.3], [0.34, 0.34], [0.42, 0.42], [0.46, 0.42], [0.48, 0]], trim, EDGE);
  for (let x = -half + 0.2; x < half; x += 0.4) mesh.box([x, top - 0.28, 0.13], [0.16, 0.16, 0.12], trim, EDGE, { back: null, top: null });

  // Party walls and back
  for (const side of [-1, 1])
    mesh.quad([side * half, 0, side > 0 ? 0 : -depth], [0, 0, -side * depth], [0, top, 0], wall, EDGE * 1.5);
  mesh.quad([half, 0, -depth], [-2 * half, 0, 0], [0, top, 0], wall, EDGE * 1.5);
  for (let floor = 0; floor <= storeys; floor++)
    for (let bay = 0; bay < bays; bay++) {
      const x = half - (bay + 0.5) * BAY;
      mesh.quad([x + 0.55, 0.9 + floor * STOREY, -depth - 0.02], [-1.1, 0, 0], [0, 1.7, 0], ['window', seed()], EDGE, [1.05, 0.8, 2.15, 2.5]);
    }

  if (house.roof === 'mansard') mansard(mesh, house, half, top, seed);
  else gable(mesh, house, half, top);
  chimneys(mesh, half, top, depth, rnd);
}

interface Opening {
  width: number;
  sill: number;
  head: number;
  seed: number;
}

/** One bay of wall around a recessed window with frame, glazing bars, surround and sill. */
function windowBay(mesh: MeshBuilder, house: House, x: number, y: number, height: number, o: Opening) {
  const { wall, trim, frames, shutters } = house;
  const [l, r] = [x - BAY / 2, x + BAY / 2];
  const [a, b] = [x - o.width / 2, x + o.width / 2];
  const [s, h] = [y + o.sill, y + o.head];
  mesh.quad([l, y, 0], [a - l, 0, 0], [0, height, 0], wall, EDGE);
  mesh.quad([b, y, 0], [r - b, 0, 0], [0, height, 0], wall, EDGE);
  mesh.quad([a, y, 0], [b - a, 0, 0], [0, o.sill, 0], wall, EDGE);
  mesh.quad([a, h, 0], [b - a, 0, 0], [0, y + height - h, 0], wall, EDGE);
  glazing(mesh, a, b, s, h, 0.2, frames, o.seed, x - BAY / 2, y);

  // Surround, keystone and sill
  const t = 0.16;
  for (const [cx, w] of [[a - t / 2, t], [b + t / 2, t]]) mesh.box([cx, (s + h) / 2, 0.02], [w, h - s, 0.07], trim, EDGE, { back: null });
  mesh.box([x, h + t / 2, 0.025], [o.width + 2 * t, t, 0.08], trim, EDGE, { back: null });
  mesh.box([x, h + t / 2 + 0.02, 0.05], [0.2, t + 0.1, 0.1], trim, EDGE, { back: null });
  mesh.box([x, s - 0.05, 0.05], [o.width + 0.45, 0.1, 0.24], trim, EDGE);

  if (shutters)
    for (const side of [-1, 1]) {
      const cx = x + side * (o.width / 2 + t + 0.3);
      mesh.box([cx, (s + h) / 2, 0.03], [0.54, h - s, 0.05], shutters, EDGE, { back: null });
      for (let k = 0; k < 2; k++)
        mesh.box([cx, s + (h - s) * (0.27 + 0.46 * k), 0.06], [0.4, (h - s) * 0.38, 0.02], shutters, EDGE, { back: null });
    }
}

/** Reveals, frame, bars and pane of an opening [a, b] x [s, h], set back by `recess`. (roomX, roomY) is the corner of the room behind. */
function glazing(mesh: MeshBuilder, a: number, b: number, s: number, h: number, recess: number, frames: FinishName, seed: number, roomX: number, roomY: number, bars = 1) {
  const z = -recess;
  const wall: Skin = 'stuccoGrey';
  mesh.quad([a, s, 0], [0, 0, z], [0, h - s, 0], wall, EDGE);
  mesh.quad([b, s, z], [0, 0, -z], [0, h - s, 0], wall, EDGE);
  mesh.quad([a, h, 0], [0, 0, z], [b - a, 0, 0], wall, EDGE);
  mesh.quad([a, s, z], [0, 0, -z], [b - a, 0, 0], wall, EDGE);
  mesh.quad([a, s, z], [b - a, 0, 0], [0, h - s, 0], ['window', seed], EDGE, [a - roomX, s - roomY, b - roomX, h - roomY]);

  const f = 0.07;
  const none = { back: null } as const;
  for (const cx of [a + f / 2, b - f / 2]) mesh.box([cx, (s + h) / 2, z + 0.03], [f, h - s, 0.06], frames, EDGE, none);
  for (const cy of [s + f / 2, h - f / 2]) mesh.box([(a + b) / 2, cy, z + 0.03], [b - a, f, 0.06], frames, EDGE, none);
  for (let k = 1; k <= bars; k++) mesh.box([a + ((b - a) * k) / (bars + 1), (s + h) / 2, z + 0.03], [0.06, h - s, 0.05], frames, EDGE, none);
  mesh.box([(a + b) / 2, s + (h - s) * 0.68, z + 0.03], [b - a, 0.05, 0.05], frames, EDGE, none);
}

function balconyAt(mesh: MeshBuilder, x: number, y: number, width: number, reach: number) {
  mesh.box([x, y, reach / 2], [width, 0.12, reach], 'stone', EDGE);
  for (const side of [-1, 1]) mesh.box([x + side * (width / 2 - 0.3), y - 0.2, 0.2], [0.14, 0.3, 0.4], 'stone', EDGE);
  const rail = (p: readonly [number, number], q: readonly [number, number]) => {
    const n = Math.max(1, Math.round(Math.hypot(q[0] - p[0], q[1] - p[1]) / 0.8));
    for (const [h, r] of [[0.14, 0.014], [0.98, 0.022]])
      mesh.tube(Array.from({ length: n + 1 }, (_, i) => [p[0] + ((q[0] - p[0]) * i) / n, y + h, p[1] + ((q[1] - p[1]) * i) / n] as const), r, 'iron', 4);
    const m = Math.round(Math.hypot(q[0] - p[0], q[1] - p[1]) / 0.13);
    for (let i = 0; i <= m; i++) {
      const [bx, bz] = [p[0] + ((q[0] - p[0]) * i) / m, p[1] + ((q[1] - p[1]) * i) / m];
      mesh.tube([[bx, y + 0.06, bz], [bx, y + 0.98, bz]], 0.011, 'iron', 3);
    }
  };
  const [l, r, z] = [x - width / 2 + 0.05, x + width / 2 - 0.05, reach - 0.06];
  rail([l, 0], [l, z]);
  rail([l, z], [r, z]);
  rail([r, z], [r, 0]);
}

function shopFront(mesh: MeshBuilder, house: House, shop: NonNullable<House['shop']>, half: number, seed: () => number, signRow: (i: number) => number) {
  const { bays, trim } = house;
  const { joinery, awning } = shop;
  const door = Math.floor(bays / 2);
  for (let i = 0; i <= bays; i++) {
    const x = -half + i * BAY;
    const edge = i === 0 ? 0.2 : i === bays ? -0.2 : 0;
    mesh.box([x + edge, GROUND / 2 - 0.1, -0.05], [0.4, GROUND - 0.2, 0.3], trim, EDGE);
    mesh.box([x + edge, 0.25, -0.02], [0.48, 0.5, 0.34], trim, EDGE);
  }
  for (let bay = 0; bay < bays; bay++) {
    const [a, b] = [-half + bay * BAY + 0.2, -half + (bay + 1) * BAY - 0.2];
    const mid = (a + b) / 2;
    if (bay === door) {
      const [l, r] = [mid - 0.55, mid + 0.55];
      doorAt(mesh, mid, 1.1, 2.3, -0.5, joinery, seed());
      for (const [p, q] of [[a, l], [r, b]]) {
        mesh.box([(p + q) / 2, 0.3, -0.12], [q - p, 0.6, 0.1], joinery, EDGE);
        glazing(mesh, p, q, 0.6, 3, 0.12, joinery, seed(), a - 0.2, 0, 0);
        mesh.box([p === a ? q : p, 1.5, -0.3], [0.06, 3, 0.4], joinery, EDGE);
      }
      glazing(mesh, l, r, 2.35, 3, 0.12, joinery, seed(), a - 0.2, 0, 0);
    } else {
      mesh.box([mid, 0.3, -0.06], [b - a, 0.6, 0.12], joinery, EDGE);
      for (let k = 0; k < 3; k++) mesh.box([a + ((k + 0.5) * (b - a)) / 3, 0.3, 0.01], [(b - a) / 3 - 0.16, 0.36, 0.03], joinery, EDGE, { back: null });
      glazing(mesh, a, b, 0.6, 3, 0.12, joinery, seed(), a - 0.2, 0, 2);
    }
    if (awning) {
      const [hi, lo, reach] = [2.98, 2.5, 1.25];
      mesh.patch([a, lo, reach], [b, lo, reach], [a, hi, 0.05], [b, hi, 0.05], awning, 0.5);
      mesh.patch([b, lo - 0.015, reach], [a, lo - 0.015, reach], [b, hi - 0.015, 0.05], [a, hi - 0.015, 0.05], awning, 0.5);
      mesh.quad([a, lo - 0.2, reach], [b - a, 0, 0], [0, 0.2, 0], awning, 0.5);
    }
  }
  // Fascia with the name of the shop
  mesh.box([0, 3.42, 0.03], [2 * half, 0.72, 0.16], joinery, EDGE);
  mesh.moulding(-half, half, 3.76, 0.1, [[0, 0], [0.05, 0.08], [0.09, 0.08], [0.1, -0.1]], joinery, EDGE);
  const w = Math.min(2 * half - 0.8, 6.4);
  mesh.quad([-w / 2, 3.12, 0.125], [w, 0, 0], [0, 0.6, 0], ['signShop', signRow(shop.sign)], 0.6, [0, 0.21, 1, 0.79]);
}

function stoneGroundFloor(mesh: MeshBuilder, house: House, half: number, seed: () => number) {
  const { bays } = house;
  const stone: House = { ...house, wall: 'ashlar', shutters: undefined };
  const door = Math.floor(bays / 2);
  for (let bay = 0; bay < bays; bay++) {
    const x = -half + (bay + 0.5) * BAY;
    if (bay !== door) {
      windowBay(mesh, stone, x, 0, GROUND, { width: 1.3, sill: 1, head: 3.1, seed: seed() });
      continue;
    }
    const [a, b, h] = [x - 0.75, x + 0.75, 3];
    mesh.quad([x - BAY / 2, 0, 0], [BAY / 2 - 0.75, 0, 0], [0, GROUND, 0], 'ashlar', EDGE);
    mesh.quad([b, 0, 0], [BAY / 2 - 0.75, 0, 0], [0, GROUND, 0], 'ashlar', EDGE);
    mesh.quad([a, h, 0], [1.5, 0, 0], [0, GROUND - h, 0], 'ashlar', EDGE);
    mesh.quad([a, 0, 0], [0, 0, -0.4], [0, h, 0], 'stone', EDGE);
    mesh.quad([b, 0, -0.4], [0, 0, 0.4], [0, h, 0], 'stone', EDGE);
    mesh.quad([a, h, 0], [0, 0, -0.4], [1.5, 0, 0], 'stone', EDGE);
    doorAt(mesh, x, 1.5, 2.4, -0.3, 'greenWood', seed());
    glazing(mesh, a, b, 2.42, h, 0.3, 'whiteWood', seed(), x - BAY / 2, 0, 2);
    for (const cx of [a - 0.14, b + 0.14]) mesh.box([cx, h / 2, 0.05], [0.28, h, 0.14], 'stone', EDGE);
    mesh.box([x, h + 0.16, 0.09], [2.3, 0.32, 0.22], 'stone', EDGE);
    mesh.box([x, 0.06, 0.2], [1.8, 0.12, 0.5], 'stone', EDGE);
  }
  mesh.moulding(-half, half, 0, 0, [[0, 0.08], [0.55, 0.08], [0.62, 0]], 'stone', EDGE);
}

function doorAt(mesh: MeshBuilder, x: number, width: number, height: number, z: number, wood: FinishName, seed: number) {
  mesh.box([x, height / 2, z - 0.03], [width, height, 0.06], wood, 0.8);
  const leaf = width / (width > 1.3 ? 2 : 1);
  for (let cx = x - width / 2 + leaf / 2; cx < x + width / 2; cx += leaf) {
    mesh.quad([cx - leaf / 2 + 0.14, 1.15, z + 0.006], [leaf - 0.28, 0, 0], [0, height - 1.35, 0], ['window', seed], 1, [1, 1.15, 1 + leaf - 0.28, height - 0.2]);
    mesh.box([cx, 0.6, z + 0.01], [leaf - 0.28, 0.75, 0.03], wood, 1, { back: null });
    mesh.ellipsoid([cx + leaf / 2 - 0.08, 1.05, z + 0.06], [0.03, 0.03, 0.03], 'brass', 6);
  }
}

function mansard(mesh: MeshBuilder, house: House, half: number, top: number, seed: () => number) {
  const { depth, bays, frames, wall } = house;
  const [rise, set] = [2.7, 1.1];
  const y = top + 0.05;
  mesh.patch([-half, y, 0.05], [half, y, 0.05], [-half, y + rise, -set], [half, y + rise, -set], 'slate', EDGE);
  mesh.patch([half, y, -depth], [-half, y, -depth], [half, y + rise, -depth + set], [-half, y + rise, -depth + set], 'slate', EDGE * 1.5);
  mesh.quad([-half, y + rise, -set], [2 * half, 0, 0], [0, 0, -(depth - 2 * set)], 'zinc', 2);
  mesh.box([0, y + rise, -set + 0.05], [2 * half, 0.12, 0.2], 'zinc', EDGE);
  for (const side of [-1, 1]) mesh.box([side * (half - 0.17), y + rise / 2 + 0.1, -depth / 2], [0.34, rise + 0.3, depth - 0.1], wall, EDGE * 1.5, { bottom: null });
  for (let bay = 0; bay < bays; bay++) {
    const x = -half + (bay + 0.5) * BAY;
    const [w, h, z] = [1.3, 1.75, -0.12];
    for (const side of [-1, 1]) mesh.box([x + side * (w / 2 - 0.09), y + 0.2 + h / 2, z - 0.5], [0.18, h, 1], 'stone', EDGE, { bottom: null });
    glazing(mesh, x - w / 2 + 0.18, x + w / 2 - 0.18, y + 0.3, y + h, -z + 0.06, frames, seed(), x - BAY / 2, y);
    mesh.box([x, y + 0.25, z], [w, 0.12, 0.2], 'stone', EDGE);
    // Segmental zinc hood
    mesh.surface(
      (s, t) => {
        const a = (s - 0.5) * 1.9;
        return [x + 0.85 * Math.sin(a), y + h + 0.32 + 0.6 * (Math.cos(a) - 0.75) * 0.9, z + 0.1 - 1.3 * t];
      }, 8, 2, 'zinc', (s, t) => [s * 1.6, t * 1.3]);
    mesh.quad([x - w / 2, y + h, z], [w, 0, 0], [0, 0.42, 0], 'stone', EDGE);
  }
}

function gable(mesh: MeshBuilder, house: House, half: number, top: number) {
  const { depth, wall } = house;
  const rise = 3.4;
  const mid = -depth / 2;
  const eave = top + 0.02;
  mesh.patch([-half - 0.1, eave, 0.5], [half + 0.1, eave, 0.5], [-half - 0.1, top + rise, mid], [half + 0.1, top + rise, mid], 'rooftile', EDGE);
  mesh.patch([half + 0.1, eave, -depth - 0.4], [-half - 0.1, eave, -depth - 0.4], [half + 0.1, top + rise, mid], [-half - 0.1, top + rise, mid], 'rooftile', EDGE * 1.5);
  mesh.quad([-half - 0.1, eave - 0.02, -0.02], [2 * half + 0.2, 0, 0], [0, 0, 0.52], 'whiteWood', EDGE);
  mesh.patch([half, top, 0], [half, top, -depth], [half, top + rise, mid], [half, top + rise, mid], wall, EDGE * 1.5);
  mesh.patch([-half, top, -depth], [-half, top, 0], [-half, top + rise, mid], [-half, top + rise, mid], wall, EDGE * 1.5);
  // Gutter, downpipe and ridge
  const line = (y: number, z: number) => Array.from({ length: 2 * Math.ceil(half) + 1 }, (_, i) => [-half + (i * half) / Math.ceil(half), y, z] as const);
  mesh.tube(line(eave - 0.02, 0.53), 0.075, 'pipe', 8);
  mesh.tube(line(top + rise + 0.02, mid), 0.12, 'rooftile', 6);
  const pipe = half - 0.12;
  mesh.tube(Array.from({ length: Math.ceil(top) + 1 }, (_, i) => [pipe, (i * top) / Math.ceil(top), 0.16] as const), 0.05, 'pipe', 8);
}

function chimneys(mesh: MeshBuilder, half: number, top: number, depth: number, rnd: Random) {
  for (const side of [-1, 1]) {
    const z = -depth * rnd.range(0.35, 0.6);
    const h = 4.4;
    mesh.box([side * (half - 0.35), top + h / 2, z], [0.6, h, 1.8], 'brickwork', EDGE, { bottom: null });
    mesh.box([side * (half - 0.35), top + h, z], [0.72, 0.12, 1.92], 'stone', EDGE);
    for (let k = 0; k < 4; k++) mesh.lathe([side * (half - 0.35), top + h + 0.05, z - 0.66 + k * 0.44], [[0.11, 0], [0.09, 0.4], [0.12, 0.42], [0.12, 0.48], [0.07, 0.48]], 'rooftile', 8);
  }
}
