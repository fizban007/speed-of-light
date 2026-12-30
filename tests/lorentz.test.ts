import { describe, expect, it } from 'vitest';
import {
  apparentPosition, boost, composeBoost, contract, dopplerFactor, dot, gammaOf, length, retardedTime, scale,
  type Event4, type Vec3,
} from '../src/physics/lorentz';

const interval = (e: Event4) => e[3] ** 2 - e[0] ** 2 - e[1] ** 2 - e[2] ** 2;
const b: Vec3 = [0.5, 0, -0.7];
const u: Vec3 = [-0.3, 0.2, 0.6];

describe('boost', () => {
  it('preserves the interval and is inverted by the opposite boost', () => {
    const e: Event4 = [3, -2, 5, 1.5];
    expect(interval(boost(e, b))).toBeCloseTo(interval(e), 9);
    boost(boost(e, b), scale(b, -1)).forEach((v, i) => expect(v).toBeCloseTo(e[i], 9));
  });
});

describe('moving points', () => {
  it('contracts lengths by gamma along the motion only', () => {
    expect(length(contract([0, 0, 2], [0, 0, 0.8]))).toBeCloseTo(1.2, 12);
    expect(length(contract([2, 0, 0], [0, 0, 0.8]))).toBeCloseTo(2, 12);
  });

  it('puts the emission event on the past light cone', () => {
    const q: Vec3 = [4, 1, -9];
    const t = retardedTime(q, u);
    expect(t).toBeLessThan(0);
    expect(length([q[0] + u[0] * t, q[1] + u[1] * t, q[2] + u[2] * t])).toBeCloseTo(-t, 9);
  });
});

describe('what a moving observer sees', () => {
  const beta = 0.8;
  const v: Vec3 = [0, 0, -beta];
  const angle = Math.PI / 3; // from the direction of motion, world frame
  const q: Vec3 = [10 * Math.sin(angle), 0, -10 * Math.cos(angle)];
  const p = apparentPosition(q, [0, 0, 0], v);

  it('follows the aberration formula', () => {
    const cos = Math.cos(angle);
    expect(-p[2] / length(p)).toBeCloseTo((cos + beta) / (1 + beta * cos), 9);
  });

  it('follows the Doppler formula, and apparent distance scales with D', () => {
    const D = gammaOf(v) * (1 + beta * Math.cos(angle));
    expect(dopplerFactor(scale(p, 1 / length(p)), [0, 0, 0], v)).toBeCloseTo(D, 9);
    expect(length(p)).toBeCloseTo(10 * D, 9);
  });

  it('depends only on relative motion', () => {
    const n: Vec3 = [0, 0, -1];
    expect(dopplerFactor(n, [0, 0, beta], [0, 0, 0])).toBeCloseTo(3, 9);
    expect(dopplerFactor(n, [0, 0, 0], v)).toBeCloseTo(3, 9);
    expect(dopplerFactor(n, v, v)).toBeCloseTo(1, 9);
  });
});

describe('composeBoost', () => {
  it('adds collinear velocities without rotation', () => {
    const { beta, wigner } = composeBoost([0, 0, -0.6], [0, 0, -0.6]);
    expect(beta[2]).toBeCloseTo(-1.2 / 1.36, 12);
    expect(wigner).toBeCloseTo(0, 12);
  });

  it('factorises B(d) B(b) as rotation times boost', () => {
    const d: Vec3 = [0.6, 0, 0.3];
    const { beta, wigner } = composeBoost(b, d);
    const e: Event4 = [1, 2, -3, 4];
    const lhs = boost(boost(e, b), d);
    const [x, y, z, t] = boost(e, beta);
    const [c, s] = [Math.cos(wigner), Math.sin(wigner)];
    [c * x + s * z, y, -s * x + c * z, t].forEach((v, i) => expect(v).toBeCloseTo(lhs[i], 9));
  });

  it('gives the Thomas precession rate for small sideways kicks', () => {
    const v: Vec3 = [0, 0, -0.9];
    const kick: Vec3 = [1e-5, 0, 0];
    const g = gammaOf(v);
    const { beta, wigner } = composeBoost(v, kick);
    const dBeta: Vec3 = [beta[0] - v[0], 0, beta[2] - v[2]];
    // omega_T = g^2/(g+1) a x v; y component of (dBeta x v)
    const thomas = (g * g) / (g + 1) * (dBeta[2] * v[0] - dBeta[0] * v[2]);
    expect(-wigner / thomas).toBeCloseTo(1, 4);
    expect(dot(beta, beta)).toBeLessThan(1);
  });
});
