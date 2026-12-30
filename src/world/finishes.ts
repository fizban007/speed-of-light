import type { MaterialName } from '../physics/spectrum';

/** Photoscanned detail maps in public/textures, in array-layer order. See scripts/pack-textures.py. */
export const LAYERS = [
  'plaster', 'brick', 'ashlar', 'asphalt', 'setts', 'slabs', 'fans', 'rooftile', 'bark', 'grass', 'concrete', 'leaves',
] as const;
export type Layer = (typeof LAYERS)[number];

/** Order defines the PATTERN_* constants in the shaders. */
export const PATTERNS = ['plain', 'worn', 'stripes', 'window', 'clock', 'sign', 'glow', 'beacon', 'leaf', 'water', 'tramWindows'] as const;
export type Pattern = (typeof PATTERNS)[number];

export interface Finish {
  /** spectrum, and a second one blended in by the detail map's mask or by the pattern */
  a: MaterialName;
  b?: MaterialName;
  pattern?: Pattern;
  layer?: Layer;
  /** metres covered by one repeat of the detail map */
  tile?: number;
  /** relief strength of the detail map */
  bump?: number;
  roughness?: number;
  /** reflectance at normal incidence; metals use their spectrum instead */
  f0?: number;
  metal?: boolean;
  /** share of light passing through, for leaves and awnings */
  translucency?: number;
}

const stucco = (a: MaterialName): Finish => ({ a, layer: 'plaster', tile: 3, roughness: 0.95 });
const enamel = (a: MaterialName): Finish => ({ a, roughness: 0.35 });
const awning = (a: MaterialName): Finish => ({ a, b: 'whitePaint', pattern: 'stripes', translucency: 0.35 });
const lettering = (a: MaterialName, b: MaterialName): Finish => ({ a, b, pattern: 'sign', roughness: 0.5 });

export const FINISHES = {
  stuccoCream: stucco('stuccoCream'),
  stuccoOchre: stucco('stuccoOchre'),
  stuccoRose: stucco('stuccoRose'),
  stuccoSage: stucco('stuccoSage'),
  stuccoBlue: stucco('stuccoBlue'),
  stuccoGrey: stucco('stuccoGrey'),
  brickwork: { a: 'brick', b: 'mortar', layer: 'brick', tile: 2.1 },
  ashlar: { a: 'limestone', layer: 'ashlar', tile: 2.4, bump: 1.5, roughness: 0.85 },
  stone: { a: 'limestone', layer: 'concrete', tile: 2.5, roughness: 0.8 },
  concrete: { a: 'concrete', layer: 'concrete', tile: 3 },
  slate: { a: 'slate', layer: 'rooftile', tile: 3.2, roughness: 0.5 },
  rooftile: { a: 'clay', layer: 'rooftile', tile: 3.6 },
  zinc: { a: 'metal', layer: 'concrete', tile: 3, metal: true, roughness: 0.55 },

  bark: { a: 'bark', layer: 'bark', tile: 0.9 },
  leaves: { a: 'foliage', pattern: 'leaf', layer: 'leaves', tile: 1, roughness: 0.65, translucency: 0.55 },
  soil: { a: 'bark', layer: 'asphalt', tile: 1 },
  hills: { a: 'foliage', b: 'straw', layer: 'grass', tile: 90, bump: 0 },

  kerbWhite: { a: 'whitePaint', b: 'granite', pattern: 'worn', layer: 'concrete', tile: 1.7, roughness: 0.7 },
  kerbBlack: { a: 'blackPaint', b: 'granite', pattern: 'worn', layer: 'concrete', tile: 1.7, roughness: 0.7 },
  wood: { a: 'wood', layer: 'bark', tile: 0.6, bump: 0.15, roughness: 0.6 },
  iron: enamel('blackPaint'),
  greenIron: enamel('greenPaint'),
  whiteWood: enamel('whitePaint'),
  greenWood: enamel('greenPaint'),
  blueWood: enamel('bluePaint'),
  redWood: enamel('redPaint'),
  brass: { a: 'brass', metal: true, roughness: 0.3 },
  steel: { a: 'metal', metal: true, roughness: 0.35 },
  /** painted sheet metal: downpipes, gutters */
  pipe: { a: 'concrete', roughness: 0.5 },
  rubber: { a: 'blackPaint', roughness: 0.8 },
  void: { a: 'void' },
  window: { a: 'void', pattern: 'window', f0: 0.08, roughness: 0.03 },
  water: { a: 'void', pattern: 'water', f0: 0.03, roughness: 0.05 },
  awningRed: awning('redPaint'),
  awningGreen: awning('greenPaint'),
  awningBlue: awning('bluePaint'),

  tramCream: { a: 'stuccoCream', roughness: 0.25 },
  tramRed: { a: 'redPaint', roughness: 0.25 },
  tramBlue: { a: 'bluePaint', roughness: 0.25 },
  tramSilver: { a: 'metal', metal: true, roughness: 0.4 },
  /** a whole row of windows, with pillars of the second spectrum */
  tramWindowsCream: { a: 'void', b: 'stuccoCream', pattern: 'tramWindows', f0: 0.08, roughness: 0.03 },
  tramWindowsSilver: { a: 'void', b: 'metal', pattern: 'tramWindows', f0: 0.08, roughness: 0.03 },

  clock: { a: 'whitePaint', b: 'blackPaint', pattern: 'clock', roughness: 0.4 },
  signBlue: lettering('bluePaint', 'whitePaint'),
  signInfrared: lettering('blackPaint', 'infraredInk'),
  signUltraviolet: lettering('blackPaint', 'ultravioletInk'),
  signShop: lettering('greenPaint', 'stuccoCream'),
  signTram: lettering('blackPaint', 'yellowPaint'),
  /** param is the temperature of the lamp inside */
  lampGlass: { a: 'whitePaint', pattern: 'glow', roughness: 0.2 },
  beaconGlass: { a: 'whitePaint', pattern: 'beacon', roughness: 0.1 },
} satisfies Record<string, Finish>;

export type FinishName = keyof typeof FINISHES;
export const FINISH_NAMES = Object.keys(FINISHES) as FinishName[];

/** A finish, with the per-surface parameter some patterns take: seed, sign row, temperature. */
export type Skin = FinishName | readonly [FinishName, number];
