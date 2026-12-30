import {
  AdditiveBlending, ClampToEdgeWrapping, Data3DTexture, DataTexture, DataUtils, DoubleSide, FloatType, GLSL3, HalfFloatType, LinearFilter,
  Matrix4, RGBAFormat, ShaderMaterial, Vector2, Vector3, type DataArrayTexture, type IUniform, type ShaderMaterialParameters, type Texture,
} from 'three';
import { bakeLut, LUT, MATERIAL_NAMES, materialIndex, SUN_T } from '../physics/spectrum';
import { FINISHES, FINISH_NAMES, LAYERS, PATTERNS, type Finish } from '../world/finishes';
import { STREET, TRAM } from '../world/layout';
import { DETAIL_SIZE } from './detail';
import { SIGN_ROWS, signTexture } from './signs';
import detailGlsl from './shaders/detail.glsl?raw';
import groundFrag from './shaders/ground.frag?raw';
import relativity from './shaders/relativity.glsl?raw';
import shading from './shaders/shading.glsl?raw';
import skyGlsl from './shaders/sky.glsl?raw';
import skyFrag from './shaders/sky.frag?raw';
import skyVert from './shaders/sky.vert?raw';
import spectral from './shaders/spectral.glsl?raw';
import starsFrag from './shaders/stars.frag?raw';
import starsVert from './shaders/stars.vert?raw';
import surfaceFrag from './shaders/surface.frag?raw';
import surfaceVert from './shaders/surface.vert?raw';

export const VIEW_MODES = ['seen', 'measured', 'galilean'] as const;
export type ViewMode = (typeof VIEW_MODES)[number];

/** Mirrors `struct Lattice` in shading.glsl. */
export interface LatticeUniform {
  pos: Vector3;
  beta: Vector3;
  spacing: number;
  temperature: number;
  strength: number;
  faint: number;
  pulsePeriod: number;
  pulsePhase: number;
  vehicle: boolean;
}

/** Fixed slots in uLattices. */
export const LATTICE = { lampsLeft: 0, lampsRight: 1, beacon: 2, trams: 3 } as const;
const N_LATTICES = 5;

/** Area around the origin, in metres, over which the ground's sky visibility is baked. */
export const GROUND_BAKE = { x: 100, z: 330 } as const;

const lattice = (): LatticeUniform => ({
  pos: new Vector3(),
  beta: new Vector3(),
  spacing: 0,
  temperature: SUN_T,
  strength: 0,
  faint: 0,
  pulsePeriod: 0,
  pulsePhase: 0,
  vehicle: false,
});

/** Uniform objects shared by reference between all world materials. */
export function createWorldUniforms(detail: DataArrayTexture) {
  const boxZ = TRAM.length / 2;
  return {
    uBeta: { value: new Vector3() },
    uCamPos: { value: new Vector3() },
    uViewMode: { value: 0 },
    uDoppler: { value: true },
    uBeaming: { value: true },
    uScatter: { value: true },
    uNight: { value: false },
    uC: { value: 10 },
    uLut: { value: lutTexture() },
    uFinishes: { value: finishTexture() },
    uDetail: { value: detail },
    uSigns: { value: signTexture() },
    uSunDir: { value: new Vector3(0.62, 0.62, 0.5).normalize() },
    uSunT: { value: SUN_T },
    uSunStrength: { value: 1 },
    uSkyT: { value: 9500 },
    uSkyStrength: { value: 0 },
    uClouds: { value: 1 },
    uStreetLight: { value: 0 },
    uBounce: { value: 0.2 },
    uReflections: { value: 1 },
    uHaze: { value: 1 / 3000 },
    uGroundSky: { value: null as Texture | null },
    uShadowMap: { value: null as Texture | null },
    uShadowMatrix: { value: new Matrix4() },
    uLattices: { value: Array.from({ length: N_LATTICES }, lattice) },
    uTrackZ: { value: new Vector2(-STREET.halfLength, STREET.halfLength) },
    uTramMin: { value: new Vector3(-TRAM.width / 2, TRAM.floor - TRAM.lampHeight, -boxZ) },
    uTramMax: { value: new Vector3(TRAM.width / 2, TRAM.roof - TRAM.lampHeight, boxZ) },
    uPixelRatio: { value: 1 },
    /** size of a pixel at unit distance */
    uPixelSize: { value: 1e-3 },
  };
}
export type WorldUniforms = ReturnType<typeof createWorldUniforms>;

export interface ObjectUniforms {
  /** object origin relative to the camera, and velocity */
  uObjPos: IUniform<Vector3>;
  uObjBeta: IUniform<Vector3>;
  uObjClock: IUniform<number>;
  uClipZ: IUniform<Vector2>;
  uSkyVisibility: IUniform<Texture>;
}

const float = (x: number) => x.toFixed(8);
const upper = (names: readonly string[], prefix: string) =>
  Object.fromEntries(names.map((n, i) => [`${prefix}_${n.toUpperCase()}`, i]));

const DEFINES = {
  ...upper(MATERIAL_NAMES, 'MAT'),
  ...upper(PATTERNS, 'PATTERN'),
  ...upper(LAYERS, 'LAYER'),
  N_LATTICES,
  BEACON: LATTICE.beacon,
  SIGN_ROWS,
  DETAIL_SIZE,
  TRACK_X: float(STREET.trackX),
  ROAD_X: float(STREET.roadHalfWidth),
  SQUARE_Z: float(STREET.squareHalf),
  WINDOW_START: float(TRAM.windows.start),
  WINDOW_PITCH: float(TRAM.windows.pitch),
  WINDOW_SILL: float(TRAM.windows.sill - TRAM.floor),
  WINDOW_HEAD: float(TRAM.windows.head - TRAM.floor),
  GROUND_X: float(GROUND_BAKE.x),
  GROUND_Z: float(GROUND_BAKE.z),
  LUT_ND: float(LUT.nD),
  LUT_NT: float(LUT.nT),
  LUT_NM: float(MATERIAL_NAMES.length),
  LUT_LND0: float(LUT.lnD[0]),
  LUT_LND1: float(LUT.lnD[1]),
  LUT_LNT0: float(LUT.lnT[0]),
  LUT_LNT1: float(LUT.lnT[1]),
};

const LIBRARY = [relativity, spectral].join('\n');
const LIT = [skyGlsl, detailGlsl, shading].join('\n');

function material(vertex: string, fragment: string, uniforms: object, extra: ShaderMaterialParameters = {}) {
  return new ShaderMaterial({
    glslVersion: GLSL3,
    uniforms: uniforms as Record<string, IUniform>,
    vertexShader: `${LIBRARY}\n${vertex}`,
    fragmentShader: `${LIBRARY}\n${fragment}`,
    ...extra,
    defines: { ...DEFINES, ...extra.defines },
  });
}

type SurfaceMaterial = ShaderMaterial & { uniforms: ObjectUniforms & WorldUniforms };

/** A surface moving uniformly with its own rest frame. One material per moving object. */
export function surfaceMaterial(world: WorldUniforms, skyVisibility: Texture, options: { clipZ?: Vector2; leaves?: boolean } = {}): SurfaceMaterial {
  const object: ObjectUniforms = {
    uObjPos: { value: new Vector3() },
    uObjBeta: { value: new Vector3() },
    uObjClock: { value: 0 },
    uClipZ: { value: options.clipZ ?? new Vector2() },
    uSkyVisibility: { value: skyVisibility },
  };
  return material(surfaceVert, `${LIT}\n${surfaceFrag}`, { ...world, ...object }, {
    defines: { ...(options.clipZ ? { CLIP_Z: '' } : {}), ...(options.leaves ? { LEAVES: '' } : {}) },
    ...(options.leaves ? { side: DoubleSide, alphaToCoverage: true } : {}),
  }) as SurfaceMaterial;
}

/**
 * For the thin rods and cables of an object that has the given material. A bright
 * cable thinner than a pixel would flash whenever it happened to cross one of the
 * pixel's samples, so it is drawn wider and correspondingly transparent.
 */
export function wireMaterial(object: SurfaceMaterial): ShaderMaterial {
  return material(surfaceVert, `${LIT}\n${surfaceFrag}`, object.uniforms, {
    defines: { ...object.defines, WIRE: '' },
    transparent: true,
    depthWrite: false,
  });
}

export function groundMaterial(world: WorldUniforms, raised: boolean): SurfaceMaterial {
  return material(surfaceVert, `${LIT}\n${groundFrag}`, {
    ...world,
    uObjPos: { value: new Vector3() },
    uObjBeta: { value: new Vector3() },
    uRaised: { value: raised },
  }, { defines: { GROUND: '' } }) as SurfaceMaterial;
}

/** Drawn last, on the far plane, so that only visible sky is shaded. */
const BACKDROP = { depthWrite: false } as const;
export const skyMaterial = (world: WorldUniforms) => material(skyVert, `${skyGlsl}\n${skyFrag}`, { ...world }, BACKDROP);
export const starsMaterial = (world: WorldUniforms) =>
  material(starsVert, starsFrag, { ...world }, { ...BACKDROP, blending: AdditiveBlending });

function lutTexture() {
  const half = Uint16Array.from(bakeLut(), DataUtils.toHalfFloat);
  const texture = new Data3DTexture(half, LUT.nD, LUT.nT, MATERIAL_NAMES.length);
  texture.format = RGBAFormat;
  texture.type = HalfFloatType;
  texture.minFilter = texture.magFilter = LinearFilter;
  texture.wrapS = texture.wrapT = texture.wrapR = ClampToEdgeWrapping;
  texture.needsUpdate = true;
  return texture;
}

/** One row per finish; surface.vert unpacks it. */
function finishTexture() {
  const data = FINISH_NAMES.flatMap((name) => {
    const f: Finish = FINISHES[name];
    return [
      materialIndex(f.a), materialIndex(f.b ?? f.a), PATTERNS.indexOf(f.pattern ?? 'plain'), f.layer ? LAYERS.indexOf(f.layer) : -1,
      f.tile ?? 1, f.bump ?? 1, f.roughness ?? 0.9, f.f0 ?? 0.04,
      f.metal ? 1 : 0, f.translucency ?? 0, 0, 0,
    ];
  });
  const texture = new DataTexture(new Float32Array(data), 3, FINISH_NAMES.length, RGBAFormat, FloatType);
  texture.needsUpdate = true;
  return texture;
}
