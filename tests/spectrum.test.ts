import { describe, expect, it } from 'vitest';
import {
  bakeLut, LUT, lutD, lutT, MATERIAL_NAMES, materialIndex, observedColor, REFLECTANCES, relativeLuminance, SUN_T,
} from '../src/physics/spectrum';

const Y = ([r, g, b]: readonly number[]) => 0.2126 * r + 0.7152 * g + 0.0722 * b;

describe('observedColor', () => {
  it('normalises sunlight on white to luminance 1', () => {
    expect(Y(observedColor(REFLECTANCES.white, SUN_T, 1))).toBeCloseTo(1, 3);
  });

  it('turns a Doppler-shifted blackbody into a blackbody at D*T', () => {
    const shifted = observedColor(REFLECTANCES.white, 4000, 1.7);
    observedColor(REFLECTANCES.white, 6800, 1).forEach((v, i) => expect(shifted[i]).toBeCloseTo(v, 9));
  });

  it('reddens and dims a receding white wall, and blues an approaching one', () => {
    const [r0, , b0] = observedColor(REFLECTANCES.white, SUN_T, 0.6);
    const [r1, , b1] = observedColor(REFLECTANCES.white, SUN_T, 1.6);
    expect(b0 / r0).toBeLessThan(0.4);
    expect(b1 / r1).toBeGreaterThan(1.3);
    expect(r1).toBeGreaterThan(r0);
  });
});

describe('materials outside the visible', () => {
  const albedo = (name: keyof typeof REFLECTANCES, D: number) =>
    Y(observedColor(REFLECTANCES[name], SUN_T, D)) / relativeLuminance(SUN_T * D);

  it('foliage lights up when its near-infrared is blueshifted into view', () => {
    expect(albedo('foliage', 1.6)).toBeGreaterThan(4 * albedo('foliage', 1));
  });

  it('hidden inks appear only at the right Doppler shift', () => {
    expect(albedo('infraredInk', 1)).toBeLessThan(0.05);
    expect(albedo('infraredInk', 1.8)).toBeGreaterThan(0.7);
    expect(albedo('ultravioletInk', 1)).toBeLessThan(0.05);
    expect(albedo('ultravioletInk', 0.55)).toBeGreaterThan(0.7);
  });

  it('keeps every reflectance physical', () => {
    for (const name of MATERIAL_NAMES.filter((n) => n !== 'rayleigh'))
      for (let nm = 20; nm < 40_000; nm *= 1.05) {
        expect(REFLECTANCES[name](nm)).toBeGreaterThanOrEqual(0);
        expect(REFLECTANCES[name](nm)).toBeLessThanOrEqual(1);
      }
  });
});

describe('bakeLut', () => {
  it('reproduces the direct integral', () => {
    const lut = bakeLut();
    const [d, j] = [170, 50];
    const m = materialIndex('brick');
    const texel = lut.slice(4 * (d + LUT.nD * (j + LUT.nT * m))).slice(0, 4);
    const direct = observedColor(REFLECTANCES.brick, lutT(j) / lutD(d), lutD(d));
    direct.forEach((v, i) => expect((texel[i] * Math.exp(texel[3])) / v).toBeCloseTo(1, 4));
  });
});
