import type { Vec3 } from '../physics/lorentz';
import type { MeshBuilder } from './meshBuilder';
import { random, type Random } from './random';

/** A street tree: recursive branching, with a pair of crossed leaf sprays at every twig. */
export function buildTree(wood: MeshBuilder, leaves: MeshBuilder, seed: number, size = 1) {
  const rnd = random(seed);
  const height = size * rnd.range(6.6, 8);
  const crown: Vec3 = [0, height * 0.64, 0];
  const radii: Vec3 = [height * 0.3, height * 0.36, height * 0.3];

  const trunk = path([0, -0.05, 0], [rnd.range(-0.04, 0.04), 1, rnd.range(-0.04, 0.04)], height * 0.72, 9, 0.06, rnd);
  wood.tube(trunk, trunk.map((_, i) => size * (i === 0 ? 0.24 : 0.17 * (1 - 0.75 * (i / 9)))), 'bark', 9);

  const limbs = 13;
  for (let i = 0; i < limbs; i++) {
    const f = i / (limbs - 1);
    const from = trunk[Math.round(3 + f * 6)];
    const a = i * 2.4 + rnd.range(-0.3, 0.3);
    const rise = 0.35 + 0.9 * f;
    const reach = height * (0.3 - 0.12 * f) * rnd.range(0.85, 1.15);
    const limb = path(from, [Math.cos(a), rise, Math.sin(a)], reach, 5, 0.12, rnd);
    wood.tube(limb, limb.map((_, k) => size * (0.06 * (1 - f * 0.5) * (1 - 0.8 * (k / 5)) + 0.006)), 'bark', 5);
    for (let k = 1; k <= 5; k++) {
      const twigs = k === 5 ? 3 : 2;
      for (let j = 0; j < twigs; j++) {
        const dir: Vec3 = [Math.cos(a) + rnd.range(-1.3, 1.3), rise + rnd.range(-0.7, 0.9), Math.sin(a) + rnd.range(-1.3, 1.3)];
        const twig = path(limb[k], dir, size * rnd.range(0.35, 0.85), 2, 0.1, rnd);
        wood.tube([twig[0], twig[2]], [0.014, 0.005], 'bark', 3);
        spray(leaves, twig[2], dir, size * rnd.range(0.75, 1.05), crown, radii, rnd);
        if (k > 2) spray(leaves, twig[1], [dir[2], rnd.range(-0.2, 0.7), -dir[0]], size * rnd.range(0.65, 0.95), crown, radii, rnd);
      }
    }
  }
}

/** Clipped shrub filling a box, for planters and hedges. */
export function buildShrub(leaves: MeshBuilder, center: Vec3, half: Vec3, count: number, rnd: Random) {
  for (let i = 0; i < count; i++) {
    const p = half.map((h, k) => center[k] + h * rnd.range(-0.9, 0.9)) as unknown as Vec3;
    spray(leaves, p, [rnd.range(-1, 1), rnd.range(0.2, 1.4), rnd.range(-1, 1)], rnd.range(0.28, 0.4), center, half, rnd);
  }
}

function path(from: Vec3, dir: Vec3, length: number, steps: number, wander: number, rnd: Random): Vec3[] {
  const points = [from];
  let d = dir;
  for (let i = 0; i < steps; i++) {
    const l = Math.hypot(...d);
    d = [d[0] / l + rnd.range(-wander, wander), d[1] / l + rnd.range(-wander, wander) + 0.03, d[2] / l + rnd.range(-wander, wander)];
    const m = length / steps / Math.hypot(...d);
    const p = points[i];
    points.push([p[0] + d[0] * m, p[1] + d[1] * m, p[2] + d[2] * m]);
  }
  return points;
}

function spray(leaves: MeshBuilder, base: Vec3, dir: Vec3, size: number, crown: Vec3, radii: Vec3, rnd: Random) {
  const l = Math.hypot(...dir) || 1;
  const up = dir.map((v) => (v / l) * size) as unknown as Vec3;
  const a = rnd.range(0, Math.PI);
  // Two directions perpendicular to the twig
  const h: Vec3 = Math.abs(dir[1] / l) > 0.9 ? [1, 0, 0] : [0, 1, 0];
  const p = perpendicular(up, h, size);
  const q = perpendicular(up, p, size);
  const tip = [0, 1, 2].map((k) => base[k] + 0.6 * up[k]);
  const n = [0, 1, 2].map((k) => (tip[k] - crown[k]) / radii[k] + (k === 1 ? 0.25 : 0));
  const m = Math.hypot(...n) || 1;
  // Rounded normals make the crown light as one volume rather than as loose cards.
  const normal = n.map((v) => v / m) as unknown as Vec3;
  for (const turn of [a, a + Math.PI / 2]) {
    const across = [0, 1, 2].map((k) => Math.cos(turn) * p[k] + Math.sin(turn) * q[k]) as unknown as Vec3;
    leaves.card(base, up, across, normal, 'leaves');
  }
}

function perpendicular(axis: Vec3, hint: Vec3, size: number): Vec3 {
  const c: Vec3 = [axis[1] * hint[2] - axis[2] * hint[1], axis[2] * hint[0] - axis[0] * hint[2], axis[0] * hint[1] - axis[1] * hint[0]];
  const l = Math.hypot(...c) || 1;
  return [(c[0] / l) * size, (c[1] / l) * size, (c[2] / l) * size];
}
