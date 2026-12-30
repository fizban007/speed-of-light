/**
 * Special-relativistic kinematics.
 *
 * Conventions used everywhere, including the shaders:
 *  - velocities are in units of c ("beta")
 *  - times are multiplied by c, so an event is (x, y, z, ct) in metres
 *  - boost(e, b) gives the components of e in a frame moving with velocity b
 */
export type Vec3 = readonly [number, number, number];
export type Event4 = readonly [number, number, number, number];

export const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const scale = (a: Vec3, s: number): Vec3 => [a[0] * s, a[1] * s, a[2] * s];
export const add = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const length = (a: Vec3) => Math.sqrt(dot(a, a));

export const gammaOf = (b: Vec3) => 1 / Math.sqrt(1 - dot(b, b));

export function boost(e: Event4, b: Vec3): Event4 {
  const g = gammaOf(b);
  const bp = b[0] * e[0] + b[1] * e[1] + b[2] * e[2];
  // (g - 1) / |b|^2 written so that it stays finite at b = 0
  const s = (g * g) / (1 + g) * bp - g * e[3];
  return [e[0] + s * b[0], e[1] + s * b[1], e[2] + s * b[2], g * (e[3] - bp)];
}

/** World-frame offset, at fixed world time, of a point with rest-frame offset r. */
export function contract(r: Vec3, u: Vec3): Vec3 {
  const g = gammaOf(u);
  return add(r, scale(u, (-g / (1 + g)) * dot(r, u)));
}

/**
 * A point passes through q (relative to the observer) at the observer's current
 * time and moves with velocity u. Returns c*dt < 0 of the emission event whose
 * light reaches the observer now.
 */
export function retardedTime(q: Vec3, u: Vec3): number {
  const a = 1 - dot(u, u);
  const qu = dot(q, u);
  return (qu - Math.sqrt(qu * qu + a * dot(q, q))) / a;
}

/** Where an observer moving with velocity b sees that point, in the observer's own frame. */
export function apparentPosition(q: Vec3, u: Vec3, b: Vec3): Vec3 {
  const t = retardedTime(q, u);
  const e = boost([q[0] + u[0] * t, q[1] + u[1] * t, q[2] + u[2] * t, t], b);
  return [e[0], e[1], e[2]];
}

/**
 * nu_observed / nu_emitted for light arriving from unit direction n (observer
 * frame), emitted by a surface with velocity u and received by an observer with
 * velocity b.
 */
export function dopplerFactor(n: Vec3, u: Vec3, b: Vec3): number {
  const kWorld = boost([-n[0], -n[1], -n[2], 1], scale(b, -1));
  return 1 / boost(kWorld, u)[3];
}

/**
 * An observer with world velocity b picks up an extra velocity d, measured in
 * their own (unrotated) frame: B(d) B(b) = R(wigner) B(beta).
 * Motion is in the horizontal x-z plane, so the Wigner rotation is an angle
 * about +y (right-handed, same sense as three.js yaw).
 */
export function composeBoost(b: Vec3, d: Vec3): { beta: Vec3; wigner: number } {
  const g = gammaOf(b);
  const bd = dot(b, d);
  const k = g / (1 + g);
  const n = 1 / (1 + bd);
  const beta: Vec3 = [
    n * (d[0] / g + b[0] * (1 + k * bd)),
    n * (d[1] / g + b[1] * (1 + k * bd)),
    n * (d[2] / g + b[2] * (1 + k * bd)),
  ];
  // Push the world image of the new frame's x axis through both boosts; what is
  // left over relative to a pure boost is the rotation.
  const ex = boost([1, 0, 0, 0], scale(beta, -1));
  const r = boost(boost(ex, b), d);
  return { beta, wigner: Math.atan2(-r[2], r[0]) };
}
