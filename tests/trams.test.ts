import { expect, test } from 'vitest';
import { STREET } from '../src/world/layout';
import { buildTram, TRAM_LINES } from '../src/world/trams';

/**
 * Back faces are not drawn, so a gap between two panels shows the sunlit street
 * behind the tram. From a distance that is a row of dots which flicker as it moves.
 */
test('a tram has no gaps to see through', () => {
  const { solid: g } = buildTram(TRAM_LINES[0].livery);
  const p = g.getAttribute('position').array;
  const index = g.getIndex()!.array;
  let seed = 1;
  const random = (lo: number, hi: number) => {
    seed = (seed * 16807) % 2147483647;
    return lo + ((hi - lo) * seed) / 2147483647;
  };

  const gaps: string[] = [];
  for (let n = 0; n < 6000; n++) {
    // From someone in the street to a point in the middle of the body
    const eye = [random(1.8, 9) * (n % 2 ? 1 : -1), 1.7 - STREET.kerb, random(-25, 25)];
    const to = [random(-0.7, 0.7), random(0.5, 2.8), random(-5.6, 5.6)];
    const d = to.map((v, k) => v - eye[k]);
    let nearest = Infinity;
    let front = false;
    for (let i = 0; i < index.length; i += 3) {
      const [a, b, c] = [3 * index[i], 3 * index[i + 1], 3 * index[i + 2]];
      const [ux, uy, uz] = [p[b] - p[a], p[b + 1] - p[a + 1], p[b + 2] - p[a + 2]];
      const [vx, vy, vz] = [p[c] - p[a], p[c + 1] - p[a + 1], p[c + 2] - p[a + 2]];
      // Moeller-Trumbore; det > 0 means the triangle faces the eye
      const [px, py, pz] = [d[1] * vz - d[2] * vy, d[2] * vx - d[0] * vz, d[0] * vy - d[1] * vx];
      const det = ux * px + uy * py + uz * pz;
      if (det === 0) continue;
      const [ox, oy, oz] = [eye[0] - p[a], eye[1] - p[a + 1], eye[2] - p[a + 2]];
      const s = (ox * px + oy * py + oz * pz) / det;
      if (s < 0 || s > 1) continue;
      const [qx, qy, qz] = [oy * uz - oz * uy, oz * ux - ox * uz, ox * uy - oy * ux];
      const r = (d[0] * qx + d[1] * qy + d[2] * qz) / det;
      const t = (vx * qx + vy * qy + vz * qz) / det;
      if (r < 0 || s + r > 1 || t < 0 || t >= nearest) continue;
      nearest = t;
      front = det > 0;
    }
    if (!front) gaps.push(eye.map((v, k) => (v + nearest * d[k]).toFixed(2)).join(' '));
  }
  expect(gaps).toEqual([]);
});
