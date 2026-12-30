import { BufferAttribute, BufferGeometry } from 'three';
import type { Vec3 } from '../physics/lorentz';
import { FINISH_NAMES, type Skin } from './finishes';

type Uv = readonly [number, number];
type UvRange = readonly [u0: number, v0: number, u1: number, v1: number];
type Face = 'left' | 'right' | 'top' | 'bottom' | 'front' | 'back';

const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a: Vec3): Vec3 => {
  const l = Math.hypot(...a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};

/**
 * Accumulates finely tessellated geometry into one draw call. Straight edges
 * look curved to a moving observer and the shader only displaces vertices, so
 * no triangle may be large compared with its distance to the camera.
 *
 * Texture coordinates are in metres unless a method says otherwise.
 */
export class MeshBuilder {
  private readonly position: number[] = [];
  private readonly normal: number[] = [];
  private readonly uv: number[] = [];
  private readonly skin: number[] = [];
  private readonly index: number[] = [];
  private frame = { x: 0, y: 0, z: 0, cos: 1, sin: 0 };

  /** Runs `build` in local axes placed at (x, y, z) and turned by yaw about +y. Nests. */
  at([x, y, z]: Vec3, yaw: number, build: () => void) {
    const f = this.frame;
    const [c, s] = [Math.cos(yaw), Math.sin(yaw)];
    this.frame = {
      x: f.x + f.cos * x + f.sin * z,
      y: f.y + y,
      z: f.z - f.sin * x + f.cos * z,
      cos: f.cos * c - f.sin * s,
      sin: f.sin * c + f.cos * s,
    };
    build();
    this.frame = f;
  }

  /** Smooth parametric patch over s, t in [0, 1], facing df/ds x df/dt. */
  surface(f: (s: number, t: number) => Vec3, ns: number, nt: number, skin: Skin, uv: (s: number, t: number) => Uv) {
    const e = 1e-4;
    const first = this.count;
    for (let j = 0; j <= nt; j++)
      for (let i = 0; i <= ns; i++) {
        const s = i / ns;
        const t = j / nt;
        // One-sided where needed, and stepped off degenerate edges such as poles.
        const [s0, t0] = [Math.min(Math.max(s, 1e-3), 1 - 1e-3), Math.min(Math.max(t, 1e-3), 1 - 1e-3)];
        const n = unit(cross(sub(f(s0 + e, t0), f(s0 - e, t0)), sub(f(s0, t0 + e), f(s0, t0 - e))));
        this.vertex(f(s, t), n, uv(s, t), skin);
      }
    this.gridIndices(first, ns, nt);
  }

  /** Flat (or nearly flat) four-cornered patch; two corners may coincide. Faces (b - a) x (c - a). */
  patch(a: Vec3, b: Vec3, c: Vec3, d: Vec3, skin: Skin, maxEdge: number, uvRange?: UvRange) {
    const ns = Math.max(1, Math.ceil(Math.max(Math.hypot(...sub(b, a)), Math.hypot(...sub(d, c))) / maxEdge));
    const nt = Math.max(1, Math.ceil(Math.max(Math.hypot(...sub(c, a)), Math.hypot(...sub(d, b))) / maxEdge));
    const n = unit(cross(sub(b, c), sub(d, a))); // from the diagonals, so triangles work too
    const first = this.count;
    for (let j = 0; j <= nt; j++)
      for (let i = 0; i <= ns; i++) {
        const s = i / ns;
        const t = j / nt;
        const mix = (k: 0 | 1 | 2) => (1 - t) * ((1 - s) * a[k] + s * b[k]) + t * ((1 - s) * c[k] + s * d[k]);
        const p: Vec3 = [mix(0), mix(1), mix(2)];
        this.vertex(p, n, uvRange ? [uvRange[0] + s * (uvRange[2] - uvRange[0]), uvRange[1] + t * (uvRange[3] - uvRange[1])] : planar(p, n), skin);
      }
    this.gridIndices(first, ns, nt);
  }

  /** Parallelogram spanned by u and v, facing u x v. */
  quad(o: Vec3, u: Vec3, v: Vec3, skin: Skin, maxEdge: number, uvRange?: UvRange) {
    const add = (p: Vec3, q: Vec3): Vec3 => [p[0] + q[0], p[1] + q[1], p[2] + q[2]];
    this.patch(o, add(o, u), add(o, v), add(add(o, u), v), skin, maxEdge, uvRange);
  }

  /** Box from its centre; `faces` overrides the skin per face, null omits it. front is +z. */
  box(center: Vec3, size: Vec3, skin: Skin, maxEdge = 1, faces: Partial<Record<Face, Skin | null>> = {}) {
    const [w, h, d] = size;
    const [x, y, z] = [center[0] - w / 2, center[1] - h / 2, center[2] - d / 2];
    const quads: Record<Face, [Vec3, Vec3, Vec3]> = {
      front: [[x, y, z + d], [w, 0, 0], [0, h, 0]],
      back: [[x + w, y, z], [-w, 0, 0], [0, h, 0]],
      right: [[x + w, y, z + d], [0, 0, -d], [0, h, 0]],
      left: [[x, y, z], [0, 0, d], [0, h, 0]],
      top: [[x, y + h, z + d], [w, 0, 0], [0, 0, -d]],
      bottom: [[x, y, z], [w, 0, 0], [0, 0, d]],
    };
    for (const face of Object.keys(quads) as Face[]) {
      const s = faces[face] === undefined ? skin : faces[face];
      if (s) this.quad(...quads[face], s, maxEdge);
    }
  }

  /** Surface of revolution about a vertical axis; profile is [radius, height] from bottom to top. */
  lathe(base: Vec3, profile: readonly Uv[], skin: Skin, sides = 16, maxEdge = 0.5) {
    for (let k = 0; k + 1 < profile.length; k++) {
      const [r0, y0] = profile[k];
      const [r1, y1] = profile[k + 1];
      this.surface(
        (s, t) => {
          const a = 2 * Math.PI * s;
          const r = r0 + (r1 - r0) * t;
          return [base[0] + r * Math.sin(a), base[1] + y0 + (y1 - y0) * t, base[2] + r * Math.cos(a)];
        },
        sides,
        Math.max(1, Math.ceil(Math.hypot(r1 - r0, y1 - y0) / maxEdge)),
        skin,
        (s, t) => [s * 2 * Math.PI * Math.max(r0, r1), y0 + (y1 - y0) * t],
      );
    }
  }

  ellipsoid(center: Vec3, radii: Vec3, skin: Skin, sides = 16) {
    this.surface(
      (s, t) => {
        const [a, b] = [2 * Math.PI * s, Math.PI * (t - 0.5)];
        return [
          center[0] + radii[0] * Math.sin(a) * Math.cos(b),
          center[1] + radii[1] * Math.sin(b),
          center[2] + radii[2] * Math.cos(a) * Math.cos(b),
        ];
      },
      sides,
      Math.ceil(sides / 2),
      skin,
      (s, t) => [s * 2 * Math.PI * radii[0], t * Math.PI * radii[1]],
    );
  }

  /** Tube through a list of points, with a radius at each, which is also stored as the skin's parameter for wireMaterial(). */
  tube(points: readonly Vec3[], radii: number | readonly number[], skin: Skin, sides = 6) {
    const radius = (i: number) => (typeof radii === 'number' ? radii : radii[i]);
    const first = this.count;
    let along = 0;
    let side: Vec3 = [1, 0, 0];
    points.forEach((p, i) => {
      if (i) along += Math.hypot(...sub(p, points[i - 1]));
      const dir = unit(sub(points[Math.min(i + 1, points.length - 1)], points[Math.max(i - 1, 0)]));
      if (i === 0) side = Math.abs(dir[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0];
      const x = unit(cross(cross(dir, side), dir));
      const y = cross(dir, x);
      const own: Skin = typeof skin === 'string' ? [skin, radius(i)] : skin;
      side = x;
      for (let k = 0; k <= sides; k++) {
        const a = (2 * Math.PI * k) / sides;
        const n: Vec3 = [0, 1, 2].map((c) => Math.cos(a) * x[c] + Math.sin(a) * y[c]) as unknown as Vec3;
        const r = radius(i);
        this.vertex([p[0] + r * n[0], p[1] + r * n[1], p[2] + r * n[2]], n, [(k / sides) * 2 * Math.PI * radius(0), along], own);
      }
    });
    this.gridIndices(first, sides, points.length - 1);
  }

  /** Moulding: a profile of [height, projection] points extruded along x at the plane z. */
  moulding(x0: number, x1: number, y: number, z: number, profile: readonly Uv[], skin: Skin, maxEdge = 1) {
    for (let k = 0; k + 1 < profile.length; k++) {
      const [h0, p0] = profile[k];
      const [h1, p1] = profile[k + 1];
      this.patch([x0, y + h0, z + p0], [x1, y + h0, z + p0], [x0, y + h1, z + p1], [x1, y + h1, z + p1], skin, maxEdge);
    }
  }

  /** Disc facing +z; uv runs over [-1, 1]. */
  dial(center: Vec3, radius: number, skin: Skin) {
    this.surface(
      (s, t) => [center[0] - radius * (1 - t) * Math.sin(2 * Math.PI * s), center[1] + radius * (1 - t) * Math.cos(2 * Math.PI * s), center[2]],
      24,
      4,
      skin,
      (s, t) => [-(1 - t) * Math.sin(2 * Math.PI * s), (1 - t) * Math.cos(2 * Math.PI * s)],
    );
  }

  /** Leaf card standing on `base` along `up`; uv spans the whole detail map. Shaded with the given normal. */
  card(base: Vec3, up: Vec3, across: Vec3, normal: Vec3, skin: Skin) {
    const first = this.count;
    for (const [s, t] of [[0, 0], [1, 0], [0, 1], [1, 1]] as const)
      this.vertex([0, 1, 2].map((k) => base[k] + (s - 0.5) * across[k] + t * up[k]) as unknown as Vec3, normal, [s, t], skin);
    this.gridIndices(first, 1, 1);
  }

  build(): BufferGeometry {
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(this.position), 3));
    g.setAttribute('normal', new BufferAttribute(new Float32Array(this.normal), 3));
    g.setAttribute('uv', new BufferAttribute(new Float32Array(this.uv), 2));
    g.setAttribute('aSkin', new BufferAttribute(new Float32Array(this.skin), 2));
    g.setIndex(new BufferAttribute(new Uint32Array(this.index), 1));
    return g;
  }

  private get count() {
    return this.position.length / 3;
  }

  private vertex(p: Vec3, n: Vec3, uv: Uv, skin: Skin) {
    const f = this.frame;
    this.position.push(f.x + f.cos * p[0] + f.sin * p[2], f.y + p[1], f.z - f.sin * p[0] + f.cos * p[2]);
    this.normal.push(f.cos * n[0] + f.sin * n[2], n[1], -f.sin * n[0] + f.cos * n[2]);
    this.uv.push(uv[0], uv[1]);
    const [name, param] = typeof skin === 'string' ? [skin, 0] : skin;
    this.skin.push(FINISH_NAMES.indexOf(name), param);
  }

  private gridIndices(first: number, nu: number, nv: number) {
    for (let j = 0; j < nv; j++)
      for (let i = 0; i < nu; i++) {
        const a = first + j * (nu + 1) + i;
        const b = a + nu + 1;
        this.index.push(a, a + 1, b, a + 1, b + 1, b);
      }
  }
}

/** Projects along the dominant axis of the normal, so neighbouring pieces of a wall share one texture. */
function planar(p: Vec3, n: Vec3): Uv {
  const [ax, ay, az] = n.map(Math.abs);
  if (az >= ax && az >= ay) return [n[2] > 0 ? p[0] : -p[0], p[1]];
  if (ax >= ay) return [n[0] > 0 ? -p[2] : p[2], p[1]];
  return [p[0], n[1] > 0 ? -p[2] : p[2]];
}

/** Ground disc at y = 0 around the camera. Rings are spaced exponentially, so cells keep a constant angular size. */
export function groundDisc(inner: number, outer: number, rings: number, sectors: number): BufferGeometry {
  const position: number[] = [];
  const index: number[] = [];
  for (let j = 0; j <= rings; j++) {
    const r = j === 0 ? 0 : inner * (outer / inner) ** ((j - 1) / (rings - 1));
    for (let i = 0; i <= sectors; i++) {
      const a = (2 * Math.PI * i) / sectors;
      position.push(r * Math.sin(a), 0, r * Math.cos(a));
      if (j === rings || i === sectors) continue;
      const k = j * (sectors + 1) + i;
      index.push(k, k + sectors + 1, k + 1, k + sectors + 1, k + sectors + 2, k + 1);
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(position), 3));
  g.setIndex(index);
  return g;
}
