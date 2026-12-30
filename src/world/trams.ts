import type { BufferGeometry } from 'three';
import { gammaOf, type Vec3 } from '../physics/lorentz';
import type { FinishName, Skin } from './finishes';
import { noticeRow, STREET, TRAM } from './layout';
import { MeshBuilder } from './meshBuilder';

/** Endless line of identical trams at constant velocity along z. */
export interface TramLine {
  x: number;
  /** signed velocity / c along z */
  beta: number;
  /** distance between trams in the world frame */
  spacing: number;
  livery: { body: FinishName; band: FinishName; windows: FinishName };
}

export const TRAM_LINES: readonly TramLine[] = [
  { x: STREET.trackX, beta: 0.8, spacing: 60, livery: { body: 'tramCream', band: 'tramRed', windows: 'tramWindowsCream' } },
  // Bare aluminium: still visible when receding, because it reflects the ultraviolet
  { x: -STREET.trackX, beta: -0.4, spacing: 45, livery: { body: 'tramSilver', band: 'tramBlue', windows: 'tramWindowsSilver' } },
];

/** World z of one tram of the line at the given world time; the rest follow at multiples of the spacing. */
export function lineOffset(line: TramLine, worldCt: number): number {
  return (((line.beta * worldCt) % line.spacing) + line.spacing) % line.spacing;
}

/**
 * Current world positions of every tram whose light may still be reaching a
 * camera on the street. By the time a tram is seen it has moved on, so those
 * already past the end of the track count too.
 */
export function visibleTrams(line: TramLine, worldCt: number): number[] {
  const { halfLength } = STREET;
  const overrun = Math.abs(line.beta) * 2.1 * halfLength + TRAM.length;
  const lo = -halfLength - (line.beta < 0 ? overrun : TRAM.length);
  const hi = halfLength + (line.beta > 0 ? overrun : TRAM.length);
  const first = lineOffset(line, worldCt);
  const out: number[] = [];
  for (let i = Math.ceil((lo - first) / line.spacing); first + i * line.spacing <= hi; i++) out.push(first + i * line.spacing);
  return out;
}

export const lineGamma = (line: TramLine) => gammaOf([0, 0, line.beta]);

const HALF = TRAM.length / 2;
const NOSE = 1.5;
/** Half width of the body at each height, up to where the roof turns over. */
const SIDE: readonly (readonly [y: number, x: number])[] = [[0.35, 1.17], [0.6, 1.23], [1.3, 1.25], [2, 1.22], [2.6, 1.16], [2.85, 1.05]];

function halfWidth(y: number, z: number, inset = 0) {
  let k = 0;
  while (k < SIDE.length - 2 && y > SIDE[k + 1][0]) k++;
  const [[y0, x0], [y1, x1]] = [SIDE[k], SIDE[k + 1]];
  const w = x0 + ((x1 - x0) * (y - y0)) / (y1 - y0);
  const e = Math.max(0, (Math.abs(z) - (HALF - NOSE)) / NOSE);
  return w * (1 - 0.3 * e ** 2.2) - inset;
}
/** The ends lean back above the waist. */
const lean = (y: number) => 0.22 * Math.max(0, (y - 1.4) / 1.4) ** 1.5;
const leanedZ = (y: number, z: number) => z * (1 - (lean(y) * Math.max(0, (Math.abs(z) - (HALF - NOSE)) / NOSE)) / HALF);

/**
 * Built in the tram's rest frame, centred on the origin with rails at y = 0: a
 * closed dark shell with the panels, windows and doors standing a little proud
 * of it. Without the shell the joints between them let the daylight behind the
 * tram through, as dots that flicker when it moves (tests/trams.test.ts).
 */
export function buildTram({ body, band, windows }: TramLine['livery']): { solid: BufferGeometry; wires: BufferGeometry } {
  const mesh = new MeshBuilder();
  const wires = new MeshBuilder();
  const { start, pitch, count, sill, head } = TRAM.windows;

  // Shell. Its sides and ends share their edges exactly.
  const depth = 0.035;
  const [bottom, top] = [0.35, 2.85];
  for (const turn of [0, Math.PI])
    mesh.at([0, 0, 0], turn, () => {
      const y = (t: number) => bottom + (top - bottom) * t;
      mesh.surface((s, t) => {
        const z = HALF * (1 - 2 * s);
        return [halfWidth(y(t), z, depth), y(t), leanedZ(y(t), z)];
      }, 76, 16, 'rubber', (s, t) => [s * TRAM.length, y(t)]);
      mesh.surface((s, t) => {
        const x = 2 * s - 1;
        return [x * halfWidth(y(t), HALF, depth), y(t), HALF - lean(y(t)) + (0.22 - depth) * (1 - x * x)];
      }, 10, 16, 'rubber', (s, t) => [s * 2, y(t)]);
    });

  /** Piece of side wall between z0 and z1; the sides mirror each other. */
  const side = (z0: number, z1: number, y0: number, y1: number, skin: Skin, inset = 0, step = 0.16) => {
    for (const m of [-1, 1]) {
      mesh.surface(
        (s, t) => {
          const y = y0 + (y1 - y0) * t;
          const z = m > 0 ? z1 + (z0 - z1) * s : z0 + (z1 - z0) * s;
          return [m * halfWidth(y, z, inset), y, leanedZ(y, z)];
        },
        Math.ceil((z1 - z0) / step), Math.ceil((y1 - y0) / step), skin,
        (s, t) => [m > 0 ? HALF - z1 + (z1 - z0) * s : HALF + z0 + (z1 - z0) * s, y0 - TRAM.floor + (y1 - y0) * t],
      );
    }
  };
  // The trim strip covers the joint between the two colours.
  side(-HALF, HALF, bottom, 0.975, band);
  side(-HALF, HALF, 0.975, sill, body);
  side(-HALF, HALF, 0.95, 1.0, 'steel', -0.012);
  side(-HALF, HALF, head, top, band);
  // Pillars and rubber seals are far thinner than a pixel from a distance, so the
  // shader draws the whole row; as geometry they would flicker against the glass.
  side(-HALF + start - 0.06, HALF - start + 0.06, sill, head, [windows, -1]);
  for (let i = 0; i < count; i++) {
    const [z0, z1] = [-HALF + start + i * pitch, -HALF + start + (i + 1) * pitch];
    if (i === 1 || i === 6) {
      side(z0 + 0.1, z1 - 0.1, 0.42, sill - 0.03, 'steel', -0.02);
      for (const [p, q] of [[z0 + 0.18, (z0 + z1) / 2 - 0.03], [(z0 + z1) / 2 + 0.03, z1 - 0.18]]) side(p, q, 0.6, sill - 0.08, ['window', -1], -0.027);
    }
  }

  // Bowed ends
  for (const end of [0, Math.PI])
    mesh.at([0, 0, 0], end, () => {
      const face = (x0: number, x1: number, y0: number, y1: number, skin: Skin, out = 0, uv?: (s: number, t: number) => readonly [number, number]) =>
        mesh.surface(
          (s, t): Vec3 => {
            const y = y0 + (y1 - y0) * t;
            const w = halfWidth(y, HALF);
            const x = x0 + (x1 - x0) * s;
            return [x * w, y, HALF - lean(y) + 0.22 * (1 - x * x) + out];
          },
          Math.ceil((x1 - x0) * 5), Math.ceil((y1 - y0) / 0.3), skin, uv ?? ((s, t) => [0.6 + (x0 + (x1 - x0) * s) * 0.8 + 0.8, y0 - TRAM.floor + (y1 - y0) * t]));
      face(-1, 1, bottom, 0.975, band);
      face(-1, 1, 0.975, sill - 0.1, body);
      face(-1, 1, 0.95, 1.0, 'steel', 0.012);
      for (const [a, b] of [[-0.93, -0.03], [0.03, 0.93]]) face(a, b, sill - 0.04, 2.26, ['window', -1], 0.005);
      face(-1, 1, 2.3, top, band);
      face(-0.72, 0.72, 2.38, 2.7, ['signTram', noticeRow('tram')], 0.012, (s, t) => [s, 0.12 + 0.76 * t]);
      // The tram's own clock, headlamps, bumper and coupling
      const z = HALF + 0.24;
      mesh.at([0, 1.02, z], 0, () => mesh.dial([0, 0, 0], 0.27, 'clock'));
      mesh.surface((s, t) => [0.3 * Math.cos(2 * Math.PI * s) * (1 - 0.09 * t), 1.02 + 0.3 * Math.sin(2 * Math.PI * s) * (1 - 0.09 * t), z - 0.08 + 0.095 * t], 20, 1, 'iron', (s, t) => [s, t]);
      for (const x of [-0.55, 0.55]) mesh.ellipsoid([x, 0.72, HALF + 0.13], [0.11, 0.11, 0.06], ['lampGlass', 4500], 12);
      mesh.box([0, 0.42, HALF + 0.12], [1.5, 0.12, 0.28], 'rubber', 0.3);
    });

  // Roof, turning over from the top of the sides, which it overhangs
  const roof = (x: number, z: number) => {
    const w = halfWidth(top, z);
    return top + (TRAM.roof - top) * (1 - Math.min(1, Math.abs(x) / w) ** 2.6) * (1 - 0.35 * Math.max(0, (Math.abs(z) - HALF + NOSE) / NOSE) ** 2);
  };
  const eaves = 0.02;
  const roofZ = (t: number) => (0.5 - t) * 2 * (HALF - lean(top) + eaves);
  mesh.surface((s, t) => {
    const z = roofZ(t);
    const x = Math.sin((s - 0.5) * Math.PI) * (halfWidth(top, z) + eaves);
    return [x, roof(x, z), z];
  }, 14, 36, 'zinc', (s, t) => [s * 2.6, t * TRAM.length]);
  for (const turn of [0, Math.PI])
    mesh.at([0, 0, 0], turn, () => {
      mesh.surface((s, t) => {
        const z = roofZ(1 - t);
        return [halfWidth(top, z) - 0.08 + (0.08 + eaves) * s, top, z];
      }, 1, 36, 'rubber', (s, t) => [s * 0.1, t * TRAM.length]);
      mesh.surface((s, t) => {
        const x = 2 * s - 1;
        const z = HALF - lean(top) + 0.22 * (1 - x * x) * (1 - t);
        return [x * halfWidth(top, HALF), top + t * (roof(x * halfWidth(top, HALF), HALF) - top), z];
      }, 10, 2, 'zinc', (s, t) => [s * 2, t]);
    });
  mesh.box([0, TRAM.roof + 0.1, -3], [1.3, 0.3, 2], 'tramSilver', 0.4);
  mesh.box([0, TRAM.roof + 0.08, 2.2], [0.9, 0.2, 1.3], 'iron', 0.4);

  // Pantograph
  const wire = STREET.wireHeight;
  for (const x of [-0.35, 0.35]) wires.tube([[x, TRAM.roof + 0.15, 1.8], [x * 0.8, 4.35, 2.9], [x * 1.4, wire - 0.05, 2]], 0.022, 'iron', 5);
  wires.tube([[-0.28, 4.35, 2.9], [0.28, 4.35, 2.9]], 0.02, 'iron', 5);
  wires.tube([[-0.85, wire - 0.12, 2], [-0.6, wire - 0.02, 2], [0, wire - 0.02, 2], [0.6, wire - 0.02, 2], [0.85, wire - 0.12, 2]], 0.024, 'iron', 5);

  // Lamp, isotropic in the tram's rest frame
  mesh.lathe([0, TRAM.roof - 0.05, 0], [[0.2, 0], [0.18, 0.15], [0.08, 0.2], [0.08, 0.5]], 'iron', 10);
  mesh.ellipsoid([0, TRAM.lampHeight, 0], [0.2, 0.22, 0.2], ['lampGlass', 5000], 12);

  // Running gear
  mesh.box([0, 0.4, 0], [2, 0.18, TRAM.length - 1.2], 'rubber', 0.6);
  for (const z of [-3.6, 3.6]) {
    mesh.box([0, 0.36, z], [1.9, 0.22, 2.3], 'iron', 0.5);
    for (const dz of [-0.75, 0.75])
      for (const m of [-1, 1])
        mesh.at([m * 0.72, 0.33, z + dz], (m * Math.PI) / 2, () => {
          mesh.surface((s, t) => [0.33 * Math.cos(2 * Math.PI * s), 0.33 * Math.sin(2 * Math.PI * s), 0.12 * t], 18, 1, 'steel', (s, t) => [s, t]);
          mesh.surface((s, t) => [0.33 * (1 - t) * Math.cos(2 * Math.PI * s), 0.33 * (1 - t) * Math.sin(2 * Math.PI * s), 0.12], 18, 2, 'iron', (s, t) => [s, t]);
        });
  }
  return { solid: mesh.build(), wires: wires.build() };
}
