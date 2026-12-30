// Runs in the page, loaded through the dev server by check-render.mjs.
import { DataTexture, DataUtils, FloatType, Mesh, RedFormat, Vector3 } from 'three';
import { add, apparentPosition, boost, dopplerFactor, length, scale, type Vec3 } from '../src/physics/lorentz';
import { observedColor, REFLECTANCES, relativeLuminance } from '../src/physics/spectrum';
import { surfaceMaterial } from '../src/render/materials';
import type { Player } from '../src/physics/player';
import type { ViewSettings, WorldView } from '../src/render/worldView';
import { MeshBuilder } from '../src/world/meshBuilder';

interface Check {
  name: string;
  error: number;
  limit: number;
  unit: string;
}

/** Position relative to the observer at the observer's current time, and velocity. */
interface Body {
  q: Vec3;
  u: Vec3;
}
interface Setup {
  lamp: Body;
  surface: Body;
  observer: Vec3;
  sun: { dir: Vec3; T: number; strength: number };
}

/**
 * Looks exactly level down the street. With an odd number of rows, the middle one then
 * sees everything along lines of sight that are level to within rounding, where a
 * division by the slope can blow up. Real highlights reach about 15.
 */
export function checkLevelView(): Check[] {
  const { view, player, settings } = (window as unknown as { game: { view: WorldView; player: Player; settings: ViewSettings } }).game;
  const [W, H] = [1281, 641];
  view.resize(W, H, 1);
  const row = new Uint16Array(4 * W);
  let brightest = 0;
  for (let i = 0; i < 60; i++) {
    player.pitch = 0;
    player.yaw = 0.0022 * (i % 20);
    player.x = 0.5 * Math.floor(i / 20);
    player.worldTime = 0.37 * i;
    player.worldCt = 10 * player.worldTime;
    view.render(player, settings, 10, 0);
    view.renderer.readRenderTargetPixels(view.post.hdr, 0, H >> 1, W, 1, row);
    for (let k = 1; k < row.length; k += 4) {
      const v = DataUtils.fromHalfFloat(row[k]);
      brightest = Number.isNaN(v) ? Infinity : Math.max(brightest, v);
    }
  }
  return [{ name: 'brightest pixel at eye level by day', error: brightest || Infinity, limit: 50, unit: 'times sunlit white' }];
}

export function runChecks(): Check[] {
  const { view } = (window as unknown as { game: { view: WorldView } }).game;
  const { uniforms: U, scene, camera, renderer, post } = view;
  const [W, H] = [post.hdr.width, post.hdr.height];
  const rows: Check[] = [];

  for (const child of scene.children) child.visible = false;
  U.uSkyStrength.value = 0;
  // Sky, haze, and light reflected by the town belong to one particular frame, so they have no place in these tests.
  U.uBounce.value = 0;
  U.uReflections.value = 0;
  U.uHaze.value = 0;
  U.uSunStrength.value = 0;
  for (const l of U.uLattices.value) Object.assign(l, { strength: 0, faint: 0, vehicle: false, spacing: 0, pulsePeriod: 0 });
  // Far outside the baked shadow map, so everything is lit.
  U.uCamPos.value.set(5000, 5000, 5000);

  const noSky = new DataTexture(new Float32Array(256 * 256), 256, 256, RedFormat, FloatType);
  noSky.needsUpdate = true;
  const addMesh = (build: (m: MeshBuilder) => void) => {
    const mesh = new MeshBuilder();
    build(mesh);
    const material = surfaceMaterial(U, noSky);
    const object = new Mesh(mesh.build(), material);
    object.frustumCulled = false;
    scene.add(object);
    return { object, set: (q: Vec3, u: Vec3) => (material.uniforms.uObjPos.value.set(...q), material.uniforms.uObjBeta.value.set(...u)) };
  };
  const lookAlong = (n: Vec3, dYaw = 0, dPitch = 0) =>
    camera.rotation.set(Math.asin(n[1]) + dPitch, Math.atan2(-n[0], -n[2]) + dYaw, 0);
  const draw = (beta: Vec3) => {
    U.uBeta.value.set(...beta);
    post.render(scene, camera, 0);
    const half = new Uint16Array(4 * W * H);
    renderer.readRenderTargetPixels(post.hdr, 0, 0, W, H, half);
    return Float32Array.from(half, DataUtils.fromHalfFloat);
  };

  // --- 1. Markers ---
  const T = 4500;
  const marker = addMesh((m) => m.ellipsoid([0, 0, 0], [0.12, 0.12, 0.12], ['lampGlass', T], 24));
  const cases: [string, Vec3, Vec3, Vec3][] = [
    ['at rest', [3, 1, -8], [0, 0, 0], [0, 0, 0]],
    ['static, observer 0.8c', [5, 1, -6], [0, 0, 0], [0, 0, -0.8]],
    ['static behind, observer 0.6c', [3, -1, 6], [0, 0, 0], [0, 0, -0.6]],
    ['static, observer 0.9c diagonal', [-6, 2, -4], [0, 0, 0], [0.5, 0, -0.75]],
    ['moving 0.8c, observer at rest', [2, 1, 3], [0, 0, 0.8], [0, 0, 0]],
    ['moving 0.5c, observer comoving', [4, 1, -5], [0, 0, -0.5], [0, 0, -0.5]],
    ['moving 0.7c across, observer 0.6c', [-3, 1, -7], [0.7, 0, 0], [0, 0, -0.6]],
  ];
  for (const [name, q, u, b] of cases) {
    marker.set(q, u);
    const p = apparentPosition(q, u, b);
    const n = scale(p, 1 / length(p));
    lookAlong(n, 0.15, 0.1);
    const pixels = draw(b);
    const green = (i: number) => pixels[4 * i + 1];
    // Centroid of the covered pixels, not of the light: brightness varies steeply across the marker.
    let [count, x, y] = [0, 0, 0];
    for (let i = 0; i < W * H; i++) {
      if (green(i) === 0) continue;
      count++;
      x += (i % W) + 0.5;
      y += Math.floor(i / W) + 0.5;
    }
    const ndc = new Vector3(...p).project(camera);
    const [px, py] = [((ndc.x + 1) / 2) * W, ((ndc.y + 1) / 2) * H];
    const error = count ? Math.hypot(x / count - px, y / count - py) : Infinity;
    rows.push({ name: `position, ${name}`, error, limit: 0.5, unit: 'px' });
    const D = dopplerFactor(n, u, b);
    const expected = (2 / relativeLuminance(T)) * observedColor(REFLECTANCES.white, T, D)[1];
    const drawn = green(Math.floor(py) * W + Math.floor(px));
    rows.push({ name: `radiance, ${name} (D = ${D.toFixed(2)})`, error: Math.abs(drawn / expected - 1), limit: 0.05, unit: 'relative' });
  }
  marker.object.visible = false;

  // --- 2. Same physics described from two frames ---
  // Velocities are along z, so the observer's axes need no Wigner rotation.
  const block = addMesh((m) => {
    m.box([-0.8, 0, 0], [1.5, 2, 3], 'brickwork', 0.1);
    m.box([0.8, 0, 0], [1.5, 2, 3], 'redWood', 0.1);
  });
  const picture = ({ lamp, sun, surface, observer }: Setup) => {
    const [lattice] = U.uLattices.value;
    lattice.pos.set(...lamp.q);
    lattice.beta.set(...lamp.u);
    lattice.temperature = 3500;
    lattice.strength = 40 / relativeLuminance(3500);
    U.uSunDir.value.set(...sun.dir);
    U.uSunT.value = sun.T;
    U.uSunStrength.value = sun.strength;
    block.set(surface.q, surface.u);
    return draw(observer);
  };
  const boostScene = (s: Setup, w: Vec3): Setup => {
    const line = ({ q, u }: Body): Body => {
      const [ux, uy, uz, g] = boost([...u, 1], w);
      const v = scale([ux, uy, uz], 1 / g);
      const [x, y, z, t] = boost([...q, 0], w);
      return { q: add([x, y, z], scale(v, -t)), u: v };
    };
    const [kx, ky, kz, nu] = boost([...scale(s.sun.dir, -1), 1], w);
    return {
      lamp: line(s.lamp),
      surface: line(s.surface),
      observer: line({ q: [0, 0, 0], u: s.observer }).u,
      sun: { dir: scale([kx, ky, kz], -1 / nu), T: s.sun.T * nu, strength: s.sun.strength / nu ** 2 },
    };
  };
  const base: Setup = {
    lamp: { q: [-2, 2.5, -4], u: [0, 0, 0] },
    surface: { q: [1, -1, -6], u: [0, 0, 0.5] },
    observer: [0, 0, -0.4],
    sun: { dir: scale([0.4, 0.7, 0.6], 1 / Math.hypot(0.4, 0.7, 0.6)), T: 5772, strength: 0.5 },
  };
  const seen = apparentPosition(base.surface.q, base.surface.u, base.observer);
  lookAlong(scale(seen, 1 / length(seen)));
  const reference = picture(base);
  const level = reference.reduce((s, v) => s + v, 0) / reference.length;
  for (const w of [0.3, -0.5, 0.8]) {
    const other = picture(boostScene(base, [0, 0, w]));
    const error = other.reduce((s, v, i) => s + Math.abs(v - reference[i]), 0) / other.length / level;
    rows.push({ name: `invariance, frame moving at ${w}c`, error: level > 1e-3 ? error : Infinity, limit: 1e-4, unit: 'relative' });
  }
  block.object.visible = false;

  // --- 3. Small shiny things must not blink as they move by fractions of a pixel ---
  const glass = addMesh((m) => m.ellipsoid([0, 0, 0], [0.11, 0.11, 0.06], ['lampGlass', T], 12));
  U.uNight.value = false;
  U.uReflections.value = 1;
  for (const l of U.uLattices.value) l.strength = 0;
  U.uSunT.value = 5772;
  U.uSunStrength.value = 1 / relativeLuminance(5772); // sunlit white = 1
  camera.rotation.set(0, 0, 0);
  // Sun in front: its highlight. Sun behind: only the sky mirrored in the lamp's outline.
  for (const [light, z, across] of [['highlight', 0.5, 4], ['highlight', 0.5, 8], ['outline', -10, 4], ['outline', -10, 8]] as const) {
    U.uSunDir.value.set(0.62, 0.62, z).normalize();
    const distance = (0.22 * H) / (across * 2 * Math.tan((camera.fov * Math.PI) / 360));
    const pixel = 0.22 / across;
    const peaks = Array.from({ length: 40 }, (_, i) => {
      glass.set([pixel * ((i * 0.618034) % 1), pixel * ((i * 0.754878) % 1), -distance], [0, 0, 0]);
      return draw([0, 0, 0]).reduce((max, v, k) => (k % 4 === 1 ? Math.max(max, v) : max), 0);
    }).sort((a, b) => a - b);
    const typical = peaks[peaks.length >> 1];
    rows.push({ name: `steadiness, ${light} of a lamp ${across} px across`, error: typical > 1e-3 ? peaks.at(-1)! - typical : Infinity, limit: 0.1, unit: 'of sunlit white' });
  }
  return rows;
}
