import type { Vec3 } from '../physics/lorentz';
import type { FinishName, Skin } from './finishes';
import { BEACON, noticeRow, STREET } from './layout';
import type { MeshBuilder } from './meshBuilder';
import type { Random } from './random';
import { buildShrub } from './vegetation';

type Uv = readonly [number, number];

const LAMP_POST: readonly Uv[] = [
  [0.2, 0], [0.2, 0.12], [0.15, 0.16], [0.15, 0.55], [0.17, 0.6], [0.1, 0.72], [0.075, 0.95], [0.06, 2.6], [0.085, 2.64],
  [0.085, 2.7], [0.05, 2.75], [0.045, 3.75], [0.1, 3.85], [0.12, 3.95], [0.06, 4.05], [0.05, 4.15], [0.14, 4.22], [0.15, 4.26], [0, 4.27],
];

export function streetLamp(mesh: MeshBuilder) {
  mesh.lathe([0, 0, 0], LAMP_POST, 'greenIron', 12, 0.35);
  // Six-sided lantern
  mesh.lathe([0, 0, 0], [[0.13, 4.27], [0.23, 4.78]], ['lampGlass', 2700], 6, 0.2);
  for (let k = 0; k < 6; k++) {
    const a = (k * Math.PI) / 3;
    mesh.tube([[0.135 * Math.sin(a), 4.26, 0.135 * Math.cos(a)], [0.238 * Math.sin(a), 4.79, 0.238 * Math.cos(a)]], 0.012, 'greenIron', 4);
  }
  mesh.lathe([0, 0, 0], [[0.26, 4.77], [0.27, 4.82], [0.13, 4.98], [0.1, 5.02], [0.05, 5.04], [0.035, 5.12], [0.045, 5.16], [0, 5.22]], 'greenIron', 6, 0.2);
  mesh.tube([[-0.35, 3.98, 0], [0.35, 3.98, 0]], 0.018, 'greenIron', 5);
}

/** Two-faced street clock on a post; the dials face +z and -z. */
export function streetClock(mesh: MeshBuilder) {
  mesh.lathe([0, 0, 0], [[0.17, 0], [0.17, 0.1], [0.12, 0.15], [0.12, 0.6], [0.14, 0.64], [0.07, 0.75], [0.055, 1.9], [0.08, 1.94], [0.08, 2], [0.05, 2.05], [0.05, 2.32]], 'iron', 12, 0.3);
  const y = 2.92;
  for (const side of [0, Math.PI])
    mesh.at([0, y, 0], side, () => {
      mesh.dial([0, 0, 0.125], 0.52, 'clock');
      // Drum and bezel, as a surface of revolution about z
      const ring: readonly Uv[] = [[0.6, 0], [0.62, 0.08], [0.6, 0.15], [0.55, 0.17], [0.515, 0.126]];
      for (let k = 0; k + 1 < ring.length; k++)
        mesh.surface(
          (s, t) => {
            const a = 2 * Math.PI * s;
            const r = ring[k][0] + (ring[k + 1][0] - ring[k][0]) * t;
            return [r * Math.cos(a), r * Math.sin(a), ring[k][1] + (ring[k + 1][1] - ring[k][1]) * t];
          }, 24, 1, 'iron', (s, t) => [s * 3.6, t * 0.1]);
    });
  mesh.lathe([0, y + 0.6, 0], [[0.09, 0], [0.05, 0.05], [0.035, 0.12], [0.05, 0.16], [0, 0.24]], 'brass', 8);
}

/** Seat facing +z. */
export function bench(mesh: MeshBuilder) {
  for (let i = 0; i < 4; i++) mesh.box([0, 0.45, -0.12 + i * 0.12], [1.7, 0.035, 0.1], 'wood', 0.45);
  for (let i = 0; i < 3; i++) mesh.box([0, 0.6 + i * 0.14, -0.22 - i * 0.03], [1.7, 0.1, 0.03], 'wood', 0.45);
  for (const x of [-0.7, 0.7]) {
    mesh.tube([[x, 0, 0.26], [x, 0.25, 0.2], [x, 0.43, 0.26]], 0.022, 'iron', 6);
    mesh.tube([[x, 0, -0.26], [x, 0.4, -0.18], [x, 0.98, -0.31]], 0.022, 'iron', 6);
    mesh.tube([[x, 0.43, 0.28], [x, 0.43, -0.2]], 0.02, 'iron', 6);
    mesh.tube([[x, 0.43, 0.26], [x, 0.64, 0.24], [x, 0.67, 0], [x, 0.66, -0.24]], 0.018, 'iron', 6);
  }
}

export function bin(mesh: MeshBuilder) {
  mesh.lathe([0, 0, 0], [[0.18, 0], [0.18, 0.06], [0.2, 0.08], [0.25, 0.78], [0.27, 0.8], [0.27, 0.85], [0.2, 0.86], [0.19, 0.6]], 'greenIron', 14, 0.25);
}

export function bollard(mesh: MeshBuilder) {
  mesh.lathe([0, 0, 0], [[0.1, 0], [0.1, 0.08], [0.075, 0.12], [0.06, 0.7], [0.085, 0.74], [0.085, 0.78], [0.06, 0.8], [0.065, 0.88], [0, 0.93]], 'iron', 10, 0.25);
}

export function planter(mesh: MeshBuilder, leaves: MeshBuilder, rnd: Random) {
  mesh.box([0, 0.3, 0], [1.5, 0.6, 0.55], 'greenWood', 0.5, { top: 'soil' });
  mesh.box([0, 0.6, 0], [1.56, 0.05, 0.61], 'greenWood', 0.5, { top: null });
  buildShrub(leaves, [0, 0.8, 0], [0.7, 0.3, 0.25], 46, rnd);
}

export function cafeTable(mesh: MeshBuilder, parasol: FinishName) {
  mesh.lathe([0, 0, 0], [[0.24, 0], [0.24, 0.02], [0.03, 0.05], [0.03, 0.7], [0.36, 0.72], [0.36, 0.745], [0, 0.746]], 'iron', 16, 0.3);
  for (const a of [0.4, 2.5, 4.6])
    mesh.at([0.72 * Math.sin(a), 0, 0.72 * Math.cos(a)], a, () => {
      mesh.lathe([0, 0.43, 0], [[0.19, 0], [0.2, 0.02], [0, 0.035]], 'wood', 12);
      for (const [x, z] of [[-0.14, -0.14], [0.14, -0.14], [-0.14, 0.14], [0.14, 0.14]])
        mesh.tube([[x * 1.25, 0, z * 1.25], [x, 0.44, z]], 0.012, 'iron', 5);
      mesh.tube([[-0.17, 0.44, 0.15], [-0.17, 0.78, 0.2], [-0.08, 0.87, 0.22], [0.08, 0.87, 0.22], [0.17, 0.78, 0.2], [0.17, 0.44, 0.15]], 0.012, 'iron', 5);
    });
  mesh.tube([[0, 0.74, 0], [0, 1.6, 0], [0, 2.5, 0]], 0.022, 'whiteWood', 6);
  for (const under of [false, true])
    mesh.surface(
      (s, t) => {
        const a = 2 * Math.PI * (under ? -s : s);
        const r = 1.35 * (1 - t);
        return [r * Math.sin(a), 2.12 + 0.4 * t ** 0.8 - (under ? 0.012 : 0), r * Math.cos(a)];
      }, 24, 4, parasol, (s) => [s * 3.6, 0]);
}

/** Tram stop shelter, open towards +z. */
export function shelter(mesh: MeshBuilder) {
  const [w, d, h] = [4, 1.3, 2.4];
  for (const x of [-w / 2, 0, w / 2]) for (const z of [0, -d]) mesh.box([x, h / 2, z], [0.06, h, 0.06], 'greenIron', 0.4);
  mesh.box([0, h + 0.05, -d / 2], [w + 0.4, 0.1, d + 0.4], 'greenIron', 0.5);
  mesh.surface((s, t) => [(s - 0.5) * (w + 0.4), h + 0.1 + 0.25 * Math.sin(Math.PI * t), 0.2 - t * (d + 0.4)], 8, 6, 'zinc', (s, t) => [s * w, t * d]);
  bench0(mesh, w - 0.8, -d + 0.3);
  mesh.quad([-1.6, 1.95, -d + 0.04], [3.2, 0, 0], [0, 0.4, 0], ['signTram', noticeRow('tram')], 0.5, [0, 0.1, 1, 0.9]);
}

function bench0(mesh: MeshBuilder, width: number, z: number) {
  for (let i = 0; i < 3; i++) mesh.box([0, 0.46, z - 0.12 + i * 0.12], [width, 0.035, 0.1], 'wood', 0.5);
  for (const x of [-width / 2 + 0.2, width / 2 - 0.2]) mesh.box([x, 0.22, z], [0.05, 0.44, 0.3], 'iron', 0.4);
}

export function gantry(mesh: MeshBuilder, facingStart: Skin, facingEnd: Skin) {
  for (const x of [-4.45, 4.45])
    for (const z of [-0.18, 0.18])
      mesh.tube(Array.from({ length: 16 }, (_, i): Vec3 => [x, i * 0.41, z]), 0.05, 'steel', 8);
  for (const x of [-4.45, 4.45])
    for (let y = 0.4, s = 1; y < 5.8; y += 0.6, s = -s) mesh.tube([[x, y, -0.18 * s], [x, y + 0.6, 0.18 * s]], 0.018, 'steel', 5);
  mesh.box([0, 5.2, 0], [8.8, 1.5, 0.14], 'steel', 0.3, { front: null, back: null });
  mesh.quad([-4.4, 4.45, 0.07], [8.8, 0, 0], [0, 1.5, 0], facingStart, 0.3, [0, 0, 1, 1]);
  mesh.quad([4.4, 4.45, -0.07], [-8.8, 0, 0], [0, 1.5, 0], facingEnd, 0.3, [0, 0, 1, 1]);
}

/** Stone portal facing +z over a track; trams appear and vanish at its dark mouth. */
export function tunnelPortal(mesh: MeshBuilder) {
  const [r, spring, w, h, d] = [1.75, 4.1, 5.6, 7.2, 8];
  mesh.quad([-r, -0.12, 0.01], [2 * r, 0, 0], [0, spring + r + 0.1, 0], 'void', 0.6);
  for (const side of [-1, 1]) {
    mesh.quad([side > 0 ? r : -w / 2, 0, 0.4], [w / 2 - r, 0, 0], [0, spring, 0], 'ashlar', 0.6);
    mesh.quad([side * r, 0, side > 0 ? 0 : 0.4], [0, 0, side * 0.4], [0, spring, 0], 'ashlar', 0.6);
    mesh.quad([(side * w) / 2, 0, side > 0 ? 0.4 : -d], [0, 0, -side * (d + 0.4)], [0, h, 0], 'brickwork', 0.8);
  }
  const arc = (s: number) => Math.PI * (1 - s);
  // Wall above the arch, its soffit, and the voussoirs
  mesh.surface((s, t) => {
    const a = arc(s);
    const inner: Vec3 = [r * Math.cos(a), spring + r * Math.sin(a), 0.4];
    return [inner[0] + t * ((s - 0.5) * w - inner[0]), inner[1] + t * (h - inner[1]), 0.4];
  }, 24, 5, 'ashlar', (s, t) => [(s - 0.5) * w, spring + r * Math.sin(arc(s)) * (1 - t) + t * (h - spring)]);
  for (const side of [-1, 1]) mesh.patch(...(side < 0
    ? [[-w / 2, spring, 0.4], [-r, spring, 0.4], [-w / 2, h, 0.4], [-w / 2, h, 0.4]] as const
    : [[r, spring, 0.4], [w / 2, spring, 0.4], [w / 2, h, 0.4], [w / 2, h, 0.4]] as const), 'ashlar', 0.6);
  mesh.surface((s, t) => [r * Math.cos(arc(s)), spring + r * Math.sin(arc(s)), 0.4 * t], 24, 1, 'stone', (s, t) => [s * 5.5, t * 0.4]);
  for (let k = 0; k < 13; k++) {
    const [a0, a1] = [arc(k / 13 + 0.004), arc((k + 1) / 13 - 0.004)];
    const [r0, r1] = [r - 0.03, r + (k === 6 ? 0.62 : 0.45)];
    const at = (rad: number, a: number): Vec3 => [rad * Math.cos(a), spring + rad * Math.sin(a), k === 6 ? 0.5 : 0.46];
    mesh.patch(at(r0, a0), at(r0, a1), at(r1, a0), at(r1, a1), 'stone', 0.4);
  }
  mesh.moulding(-w / 2, w / 2, h - 0.1, 0.4, [[0, 0], [0.08, 0.12], [0.2, 0.12], [0.3, 0.3], [0.4, 0.3], [0.45, 0]], 'stone', 0.6);
  mesh.box([0, h + 0.6, -d / 2 + 0.2], [w, 0.6, d + 0.3], 'brickwork', 0.9);
}

/** Lighthouse in the square. */
export function lighthouse(mesh: MeshBuilder) {
  const top = BEACON.y - 1.1;
  const bands = 6;
  const radius = (y: number) => 1.5 - 0.65 * (y / top) ** 0.7;
  mesh.lathe([0, 0, 0], [[2.3, 0], [2.3, 0.35], [2, 0.4], [2, 0.75], [1.7, 0.8]], 'ashlar', 28, 0.5);
  for (let k = 0; k < bands; k++) {
    const [y0, y1] = [0.8 + ((top - 0.8) * k) / bands, 0.8 + ((top - 0.8) * (k + 1)) / bands];
    mesh.lathe([0, 0, 0], [[radius(y0), y0], [radius((y0 + y1) / 2), (y0 + y1) / 2], [radius(y1), y1]], k % 2 ? 'redWood' : 'whiteWood', 28, 0.5);
  }
  mesh.lathe([0, top, 0], [[0.85, -0.35], [1.25, -0.05], [1.35, 0], [1.35, 0.1], [0, 0.11]], 'stone', 28);
  for (let k = 0; k < 20; k++) {
    const a = (k * Math.PI) / 10;
    mesh.tube([[1.27 * Math.sin(a), top + 0.1, 1.27 * Math.cos(a)], [1.27 * Math.sin(a), top + 0.95, 1.27 * Math.cos(a)]], 0.016, 'iron', 4);
  }
  for (const y of [0.5, 0.95]) mesh.tube(Array.from({ length: 33 }, (_, i): Vec3 => [1.27 * Math.sin((i * Math.PI) / 16), top + y, 1.27 * Math.cos((i * Math.PI) / 16)]), 0.02, 'iron', 4);
  mesh.ellipsoid([0, BEACON.y, 0], [0.55, 0.65, 0.55], 'beaconGlass', 20);
  for (let k = 0; k < 8; k++) {
    const a = (k * Math.PI) / 4;
    mesh.tube([[0.75 * Math.sin(a), top + 0.1, 0.75 * Math.cos(a)], [0.75 * Math.sin(a), top + 2, 0.75 * Math.cos(a)]], 0.025, 'iron', 5);
  }
  mesh.lathe([0, top + 1.95, 0], [[0.95, 0], [0.95, 0.08], [0.75, 0.35], [0.4, 0.62], [0.1, 0.74], [0.05, 1], [0.09, 1.08], [0, 1.18]], 'redWood', 24);
}

export function fountain(mesh: MeshBuilder) {
  mesh.lathe([0, 0, 0], [[3.4, 0], [3.4, 0.12], [3.1, 0.13], [3.05, 0.5], [3.2, 0.55], [3.2, 0.64], [2.8, 0.65], [2.8, 0.2]], 'stone', 40, 0.4);
  mesh.lathe([0, 0.5, 0], [[2.8, 0], [0, 0.001]], 'water', 40, 0.4);
  mesh.lathe([0, 0, 0], [[0.7, 0.3], [0.7, 0.7], [0.35, 0.85], [0.25, 1.3], [0.35, 1.6], [0.3, 1.65], [1.25, 1.95], [1.3, 2.02], [1.2, 2.04], [1.1, 1.95]], 'stone', 28, 0.4);
  mesh.lathe([0, 1.96, 0], [[1.12, 0], [0, 0.001]], 'water', 28, 0.3);
  mesh.lathe([0, 1.9, 0], [[0.18, 0], [0.12, 0.5], [0.2, 0.7], [0.5, 0.85], [0.5, 0.9], [0.1, 0.9], [0.12, 1.15], [0, 1.3]], 'stone', 20, 0.3);
}

/** Contact wires over both tracks, and the span wires that hold them. */
export function overheadWires(wires: MeshBuilder, spans: readonly number[]) {
  const { halfLength, trackX, wireHeight, frontX } = STREET;
  for (const x of [-trackX, trackX])
    wires.tube(Array.from({ length: 241 }, (_, i): Vec3 => [x, wireHeight, -halfLength + (i * halfLength) / 120]), 0.013, 'rubber', 4);
  for (const z of spans) {
    const sag = (x: number) => wireHeight + 0.25 + 1.3 * (x / frontX) ** 2;
    wires.tube(Array.from({ length: 35 }, (_, i): Vec3 => [i - 17, sag(i - 17), z]), 0.011, 'rubber', 4);
    for (const x of [-trackX, trackX]) wires.tube([[x, sag(x), z], [x, wireHeight, z]], 0.018, 'iron', 4);
  }
}
