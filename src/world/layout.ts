/** Dimensions shared by geometry, traffic, collisions and shaders. World frame, metres. */
export const STREET = {
  halfLength: 150,
  /** the road lies between the kerbs; everything beyond is raised by `kerb` */
  roadHalfWidth: 4,
  kerb: 0.12,
  trackX: 7,
  /** building line */
  frontX: 17,
  /** half length of the open square in the middle */
  squareHalf: 20,
  lampX: 10.6,
  lampSpacing: 25,
  lampHeight: 4.55,
  wireHeight: 5.5,
} as const;

/** Tram dimensions in the tram's own rest frame, above the rails. */
export const TRAM = {
  length: 12,
  width: 2.5,
  floor: 0.35,
  roof: 3.2,
  lampHeight: 3.85,
  /** rows of side windows: centre of the first pillar from the end, distance between pillars, and heights */
  windows: { start: 0.75, pitch: 10.5 / 8, count: 8, sill: 1.45, head: 2.5 },
} as const;

export const BEACON = { x: 26, y: 12.3, z: 0 } as const;

const NOTICES = {
  limit: 'SPEED LIMIT  c = 10 m/s',
  infrared: 'FASTER! ONLY THE BLUESHIFTED READ THIS',
  ultraviolet: 'LOOKING BACK? THIS SIGN IS ULTRAVIOLET',
  kerb: 'KERB BLOCKS ARE 1 m LONG',
  tram: 'c  CENTRAL',
} as const;
const SHOPS = [
  'LORENTZ & SONS  CLOCKMAKERS', 'CAFÉ MINKOWSKI', 'DOPPLER RECORDS', 'THOMAS & WIGNER  TAILORS', 'BOULANGERIE POINCARÉ',
  'NOETHER BOOKS', 'MICHELSON OPTICIANS', 'THE TWIN PARADOX  BAR', 'TERRELL PHOTO STUDIO', 'MUON EXPRESS DELIVERY',
] as const;

export const SIGN_TEXTS: readonly string[] = [...Object.values(NOTICES), ...SHOPS];
export const noticeRow = (key: keyof typeof NOTICES) => Object.keys(NOTICES).indexOf(key);
export const shopRow = (i: number) => Object.keys(NOTICES).length + (i % SHOPS.length);
