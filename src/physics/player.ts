import { composeBoost, dot, gammaOf, length, scale, type Vec3 } from './lorentz';

export interface Input {
  /** -1..1 along the view heading and to its right */
  forward: number;
  right: number;
  sprint: boolean;
  /** coast: no thrust, no drag */
  cruise: boolean;
}

/** Axis-aligned footprint in the world frame. */
export interface Collider {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export const EYE_HEIGHT = 1.7;
const RADIUS = 0.35;

// Thrust and drag act on rapidity, so terminal rapidity = thrust / DRAG.
const DRAG = 0.9;
const WALK_THRUST = 1.08; // -> 0.83 c
const SPRINT_THRUST = 2.07; // -> 0.98 c
const STOP_DRAG = 1.8;

/**
 * The player lives in proper time: one second at the keyboard is one second on
 * their own clock, and gamma seconds in the world.
 */
export class Player {
  x = 0;
  z = 0;
  yaw = 0;
  pitch = 0;
  beta: Vec3 = [0, 0, 0];
  properTime = 0;
  worldTime = 0;
  /** world time * c, accumulated separately so that c can change mid-game */
  worldCt = 0;
  thomasWigner = true;

  constructor(
    private readonly colliders: readonly Collider[],
    private readonly bounds: Collider,
  ) {}

  get gamma() {
    return gammaOf(this.beta);
  }

  step(dTau: number, input: Input, c: number) {
    if (!input.cruise) this.accelerate(dTau, input);

    const g = this.gamma;
    this.properTime += dTau;
    this.worldTime += g * dTau;
    this.worldCt += g * dTau * c;

    const distance = length(this.beta) * g * dTau * c;
    const steps = Math.max(1, Math.ceil(distance / 0.3));
    const h = (g * dTau * c) / steps;
    for (let i = 0; i < steps; i++) this.advance(h);
  }

  private accelerate(dTau: number, input: Input) {
    const { forward, right } = input;
    const norm = Math.hypot(forward, right);
    const thrusting = norm > 0;

    const speed = length(this.beta);
    if (speed > 0) {
      const rapidity = Math.atanh(speed) * Math.exp(-(thrusting ? DRAG : STOP_DRAG) * dTau);
      this.beta = rapidity < 1e-3 && !thrusting ? [0, 0, 0] : scale(this.beta, Math.tanh(rapidity) / speed);
    }
    if (!thrusting) return;

    const dv = Math.tanh((input.sprint ? SPRINT_THRUST : WALK_THRUST) * dTau) / Math.max(norm, 1);
    const s = Math.sin(this.yaw);
    const k = Math.cos(this.yaw);
    const { beta, wigner } = composeBoost(this.beta, [
      dv * (-s * forward + k * right),
      0,
      dv * (-k * forward - s * right),
    ]);
    this.beta = beta;
    // An observer who does not turn keeps their axes fixed to gyroscopes, which
    // precess relative to the world while they accelerate sideways.
    if (this.thomasWigner) this.yaw -= wigner;
  }

  private advance(ct: number) {
    const x = this.x + this.beta[0] * ct;
    if (this.blocked(x, this.z)) this.beta = [0, 0, this.beta[2]];
    else this.x = x;
    const z = this.z + this.beta[2] * ct;
    if (this.blocked(this.x, z)) this.beta = [this.beta[0], 0, 0];
    else this.z = z;
  }

  private blocked(x: number, z: number) {
    const b = this.bounds;
    if (x < b.minX || x > b.maxX || z < b.minZ || z > b.maxZ) return true;
    return this.colliders.some(
      (o) => x > o.minX - RADIUS && x < o.maxX + RADIUS && z > o.minZ - RADIUS && z < o.maxZ + RADIUS,
    );
  }

  /** Doppler factor of the static world in the direction the player is looking. */
  dopplerAhead() {
    const c = Math.cos(this.pitch);
    const n: Vec3 = [-Math.sin(this.yaw) * c, Math.sin(this.pitch), -Math.cos(this.yaw) * c];
    return 1 / (this.gamma * (1 - dot(this.beta, n)));
  }
}
