/**
 * Spectral colour of blackbody light scattered by moving surfaces.
 *
 * I_nu / nu^3 is Lorentz invariant, so a blackbody at T seen with Doppler
 * factor D is exactly a blackbody at D*T. Light at T reflected by a surface of
 * reflectance R(lambda), then seen with Doppler factor D, is
 *
 *     I_obs(lambda) = R(lambda * D) * B(lambda, D * T).
 *
 * Every light in the game is a (diluted) blackbody, so this one formula covers
 * emission, scattering by moving surfaces, and the moving observer.
 *
 * Only kinematics uses the game's slow c. Photon energies, and hence colours,
 * keep their real-world values.
 */

const HC_OVER_K = 1.438776877e7; // nm K
export const SUN_T = 5772;

/** Spectral radiance per unit wavelength, arbitrary units. */
export function planck(nm: number, T: number): number {
  const l = nm / 1000;
  return 1 / (l ** 5 * Math.expm1(HC_OVER_K / (nm * T)));
}

// CIE 1931 colour matching functions, multi-lobe fit of Wyman, Sloan & Shirley (2013).
const lobe = (x: number, mu: number, s1: number, s2: number) =>
  Math.exp(-0.5 * ((x - mu) / (x < mu ? s1 : s2)) ** 2);
const xBar = (l: number) =>
  1.056 * lobe(l, 599.8, 37.9, 31.0) + 0.362 * lobe(l, 442.0, 16.0, 26.7) - 0.065 * lobe(l, 501.1, 20.4, 26.2);
const yBar = (l: number) => 0.821 * lobe(l, 568.8, 46.9, 40.5) + 0.286 * lobe(l, 530.9, 16.3, 31.1);
const zBar = (l: number) => 1.217 * lobe(l, 437.0, 11.8, 36.0) + 0.681 * lobe(l, 459.0, 26.0, 13.8);

const STEP = 5;
export const WAVELENGTHS = Array.from({ length: (780 - 380) / STEP + 1 }, (_, i) => 380 + i * STEP);

/** Linear sRGB response at each wavelength. */
const RGB_BAR = WAVELENGTHS.map((l) => {
  const [x, y, z] = [xBar(l), yBar(l), zBar(l)];
  return [
    3.2406 * x - 1.5372 * y - 0.4986 * z,
    -0.9689 * x + 1.8758 * y + 0.0415 * z,
    0.0557 * x - 0.204 * y + 1.057 * z,
  ] as const;
});
const Y_BAR = WAVELENGTHS.map(yBar);

const luminance = (T: number) => WAVELENGTHS.reduce((sum, l, i) => sum + Y_BAR[i] * planck(l, T), 0);
const SUN_LUMINANCE = luminance(SUN_T);

/** Luminance of a blackbody at T relative to one at the Sun's temperature. */
export const relativeLuminance = (T: number) => luminance(T) / SUN_LUMINANCE;

/** Linear sRGB of the scattered light; sunlight on a white surface at rest has luminance 1. */
export function observedColor(reflectance: Reflectance, T: number, D: number): [number, number, number] {
  const rgb: [number, number, number] = [0, 0, 0];
  WAVELENGTHS.forEach((l, i) => {
    const s = (reflectance(l * D) * planck(l, D * T)) / SUN_LUMINANCE;
    for (let k = 0; k < 3; k++) rgb[k] += s * RGB_BAR[i][k];
  });
  return rgb;
}

/** Reflectance against rest-frame wavelength in nm. Must be sensible from far UV to thermal IR. */
export type Reflectance = (nm: number) => number;

const edge = (l: number, at: number, width: number) => 1 / (1 + Math.exp(-(l - at) / width));
const bump = (l: number, at: number, width: number) => Math.exp(-0.5 * ((l - at) / width) ** 2);
const band = (l: number, from: number, to: number, width: number) => edge(l, from, width) * (1 - edge(l, to, width));

/** Near-infrared absorption by water and hydroxyl in minerals, and by C-H bonds in paint binders. */
const hydrated = (l: number) => (1 - 0.3 * bump(l, 1440, 60)) * (1 - 0.5 * bump(l, 1930, 80)) * (1 - 0.3 * bump(l, 2250, 80));
const binder = (l: number) => (1 - 0.35 * bump(l, 1200, 50)) * (1 - 0.65 * bump(l, 1720, 70)) * (1 - 0.7 * bump(l, 2310, 110));

// Pigments, and the lime wash they colour. Mixing is multiplicative, as absorption is.
const lime: Reflectance = (l) => (0.08 + 0.64 * edge(l, 400, 30)) * hydrated(l);
const hematite: Reflectance = (l) => (0.05 + 0.75 * edge(l, 585, 16)) * (1 - 0.4 * bump(l, 870, 60));
const goethite: Reflectance = (l) => (0.05 + 0.75 * edge(l, 535, 24)) * (1 - 0.4 * bump(l, 915, 80));
const greenEarth: Reflectance = (l) => 0.12 + 0.3 * bump(l, 535, 50) + 0.45 * edge(l, 760, 40);
const cobalt: Reflectance = (l) => 0.1 + 0.45 * bump(l, 465, 50) + 0.6 * edge(l, 700, 14);
const tint = (pigment: Reflectance, amount: number): Reflectance => (l) => lime(l) ** (1 - amount) * pigment(l) ** amount;

/**
 * Materials differ outside the visible as well as inside it: approaching blue-
 * shifts their infrared into view, receding red-shifts their ultraviolet.
 */
export const REFLECTANCES = {
  white: () => 1,
  /** Rayleigh scattering, relative to 550 nm; capped in the far UV */
  rayleigh: (l) => Math.min((550 / l) ** 4, 10),
  /** a cavity: window panes and tunnel mouths have no colour of their own */
  void: () => 0.004,

  asphalt: (l) => 0.075 + 0.1 * edge(l, 900, 200),
  concrete: (l) => (0.08 + 0.36 * edge(l, 420, 60) + 0.06 * edge(l, 900, 150)) * hydrated(l),
  granite: (l) => (0.12 + 0.15 * edge(l, 420, 80) + 0.06 * edge(l, 620, 80)) * hydrated(l),
  slate: (l) => (0.07 + 0.05 * edge(l, 420, 60) + 0.06 * edge(l, 1000, 200)) * hydrated(l),
  limestone: (l) => (0.1 + 0.36 * edge(l, 430, 45) + 0.14 * edge(l, 580, 40)) * hydrated(l),
  mortar: (l) => (0.08 + 0.34 * edge(l, 430, 50) + 0.06 * edge(l, 600, 50)) * hydrated(l),
  /** hematite: red edge, then the 870 nm ferric band */
  brick: (l) => (0.05 + 0.24 * edge(l, 590, 22) + 0.2 * edge(l, 1000, 60)) * (1 - 0.45 * bump(l, 870, 60)) * hydrated(l),
  clay: (l) => (0.06 + 0.32 * edge(l, 585, 22) + 0.2 * edge(l, 1000, 60)) * (1 - 0.4 * bump(l, 870, 60)) * hydrated(l),
  stuccoCream: tint(goethite, 0.16),
  stuccoOchre: tint(goethite, 0.45),
  stuccoRose: tint(hematite, 0.3),
  stuccoSage: tint(greenEarth, 0.5),
  stuccoBlue: tint(cobalt, 0.4),
  stuccoGrey: (l) => 0.75 * lime(l),

  /** chlorophyll green bump, the 710 nm "red edge", and leaf-water bands */
  foliage: (l) =>
    0.035 +
    0.095 * bump(l, 555, 34) +
    0.48 * edge(l, 712, 11) * (1 - 0.65 * bump(l, 1450, 70)) * (1 - 0.8 * bump(l, 1940, 90)) * (1 - 0.85 * edge(l, 2300, 200)),
  /** dead grass: chlorophyll gone, cellulose left */
  straw: (l) => (0.05 + 0.13 * edge(l, 520, 40) + 0.12 * edge(l, 640, 40) + 0.2 * edge(l, 800, 80)) * binder(l),
  bark: (l) => (0.07 + 0.11 * edge(l, 600, 80) + 0.25 * edge(l, 850, 90)) * hydrated(l),
  wood: (l) => (0.05 + 0.2 * edge(l, 560, 40) + 0.12 * edge(l, 650, 50) + 0.25 * edge(l, 850, 80)) * binder(l),

  /** TiO2 white: absorbs strongly below 400 nm */
  whitePaint: (l) => 0.05 + 0.75 * edge(l, 405, 7) * binder(l),
  blackPaint: () => 0.03,
  yellowPaint: (l) => 0.07 + 0.65 * edge(l, 515, 14) * binder(l),
  redPaint: (l) => 0.045 + 0.42 * edge(l, 600, 10) * binder(l),
  greenPaint: (l) => 0.025 + 0.05 * bump(l, 515, 38) + 0.4 * edge(l, 760, 25) * binder(l),
  bluePaint: (l) => 0.04 + 0.24 * bump(l, 460, 42) + 0.45 * edge(l, 790, 30) * binder(l),
  /** bare aluminium, which stays bright into the UV */
  metal: (l) => 0.2 + 0.4 * edge(l, 150, 15) + 0.15 * edge(l, 1000, 150),
  brass: (l) => 0.3 + 0.55 * edge(l, 505, 22),

  /** black to the eye at rest; bright once blueshifted by D ~ 1.4-2.2 */
  infraredInk: (l) => 0.03 + 0.92 * band(l, 830, 1200, 12),
  /** black to the eye at rest; bright once redshifted by D ~ 0.45-0.7 */
  ultravioletInk: (l) => 0.03 + 0.92 * band(l, 250, 365, 6),
} satisfies Record<string, Reflectance>;

export type MaterialName = keyof typeof REFLECTANCES;
export const MATERIAL_NAMES = Object.keys(REFLECTANCES) as MaterialName[];
export const materialIndex = (name: MaterialName) => MATERIAL_NAMES.indexOf(name);

/**
 * Lookup table over (ln D, ln T_obs = ln D*T, material). Texels hold
 * (rgb / Y, ln Y), with Y the luminance of a white surface at T_obs: the first
 * is of order the reflectance and the second is smooth, so half floats and
 * linear filtering are accurate over the ~30 decades that beaming can span.
 */
export const LUT = {
  nD: 256,
  nT: 96,
  lnD: [-4, 4],
  lnT: [Math.log(400), Math.log(300_000)],
} as const;

export const lutD = (i: number) => Math.exp(LUT.lnD[0] + ((LUT.lnD[1] - LUT.lnD[0]) * i) / (LUT.nD - 1));
export const lutT = (j: number) => Math.exp(LUT.lnT[0] + ((LUT.lnT[1] - LUT.lnT[0]) * j) / (LUT.nT - 1));

export function bakeLut(): Float32Array {
  const { nD, nT } = LUT;
  const nL = WAVELENGTHS.length;
  const out = new Float32Array(4 * nD * nT * MATERIAL_NAMES.length);

  // Response-weighted Planck spectra, normalised to the luminance of white.
  const weights = new Float64Array(nT * nL * 3);
  const lnY = new Float64Array(nT);
  for (let j = 0; j < nT; j++) {
    const B = WAVELENGTHS.map((l) => planck(l, lutT(j)));
    const Y = B.reduce((sum, b, i) => sum + b * Y_BAR[i], 0);
    lnY[j] = Math.log(Y / SUN_LUMINANCE);
    B.forEach((b, i) => RGB_BAR[i].forEach((r, k) => (weights[(j * nL + i) * 3 + k] = (b * r) / Y)));
  }

  const R = new Float64Array(nL);
  MATERIAL_NAMES.forEach((name, m) => {
    for (let d = 0; d < nD; d++) {
      const D = lutD(d);
      for (let i = 0; i < nL; i++) R[i] = REFLECTANCES[name](WAVELENGTHS[i] * D);
      for (let j = 0; j < nT; j++) {
        let r = 0;
        let g = 0;
        let b = 0;
        for (let i = 0, w = j * nL * 3; i < nL; i++, w += 3) {
          r += R[i] * weights[w];
          g += R[i] * weights[w + 1];
          b += R[i] * weights[w + 2];
        }
        out.set([r, g, b, lnY[j]], 4 * (d + nD * (j + nT * m)));
      }
    }
  });
  return out;
}
