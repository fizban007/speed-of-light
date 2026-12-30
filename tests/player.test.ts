import { describe, expect, it } from 'vitest';
import { length } from '../src/physics/lorentz';
import { Player, type Input } from '../src/physics/player';

const idle: Input = { forward: 0, right: 0, sprint: false, cruise: false };
const open = { minX: -1e6, maxX: 1e6, minZ: -1e6, maxZ: 1e6 };
const run = (p: Player, seconds: number, input: Partial<Input>) => {
  for (let i = 0; i < seconds * 100; i++) p.step(0.01, { ...idle, ...input }, 10);
};

describe('Player', () => {
  it('approaches but never reaches c', () => {
    const p = new Player([], open);
    run(p, 60, { forward: 1, sprint: true });
    expect(length(p.beta)).toBeGreaterThan(0.97);
    expect(length(p.beta)).toBeLessThan(1);
  });

  it('ages less than the world', () => {
    const p = new Player([], open);
    p.beta = [0, 0, -0.8];
    run(p, 3, { cruise: true });
    expect(p.properTime).toBeCloseTo(3, 6);
    expect(p.worldTime).toBeCloseTo(5, 6);
    expect(-p.z).toBeCloseTo(0.8 * 10 * 5, 6);
  });

  it('turns by Thomas-Wigner rotation when strafing at speed, unless disabled', () => {
    const turn = (thomasWigner: boolean) => {
      const p = new Player([], open);
      p.thomasWigner = thomasWigner;
      p.beta = [0, 0, -0.9];
      run(p, 0.5, { right: 1 });
      return p.yaw;
    };
    expect(Math.abs(turn(true))).toBeGreaterThan(0.05);
    expect(turn(false)).toBe(0);
  });

  it('is stopped by walls even at one large step per frame', () => {
    const p = new Player([{ minX: -5, maxX: 5, minZ: -20.2, maxZ: -20 }], open);
    p.beta = [0, 0, -0.98];
    for (let i = 0; i < 40; i++) p.step(0.05, { ...idle, forward: 1, sprint: true }, 10);
    expect(p.z).toBeGreaterThan(-20);
  });
});
