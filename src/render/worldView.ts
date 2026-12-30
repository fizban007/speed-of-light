import {
  BufferAttribute, BufferGeometry, Mesh, PerspectiveCamera, PlaneGeometry, Points, Scene, Vector2, Vector3, WebGLRenderer,
  type DataArrayTexture,
} from 'three';
import { EYE_HEIGHT, type Player } from '../physics/player';
import { relativeLuminance } from '../physics/spectrum';
import { BEACON, STREET, TRAM } from '../world/layout';
import { groundDisc } from '../world/meshBuilder';
import type { Town } from '../world/town';
import { buildTram, lineGamma, lineOffset, TRAM_LINES, visibleTrams } from '../world/trams';
import { groundGrid, LightBaker, type Occluders } from './bakedLight';
import {
  createWorldUniforms, GROUND_BAKE, groundMaterial, LATTICE, skyMaterial, starsMaterial, surfaceMaterial, VIEW_MODES, wireMaterial, type ViewMode,
} from './materials';
import { PostProcess } from './postprocess';

export interface ViewSettings {
  view: ViewMode;
  doppler: boolean;
  beaming: boolean;
  scatter: boolean;
  night: boolean;
  exposure: number;
}

const BEACON_SECONDS = 5;
const CLOCK_WRAP = 1000; // s; a whole number of turns of every clock hand

/** lamp strength giving a white surface at 1 m the stated luminance (sunlit white = 1) */
const strength = (luminance: number, T: number) => luminance / relativeLuminance(T);

/**
 * Draws the world as experienced by the player. The three.js camera stays at
 * the origin with the player's orientation; the shaders place everything in the
 * player's frame.
 */
export class WorldView {
  readonly uniforms;
  readonly scene = new Scene();
  readonly camera = new PerspectiveCamera(75, 1, 0.1, 1e5);
  readonly post: PostProcess;
  readonly renderer: WebGLRenderer;
  /** town, its leaves, and the two ground levels: all at rest in the world */
  private readonly fixed;
  private readonly road;
  private readonly pavement;
  private readonly stars: Points;
  private readonly tramPools;
  private night: boolean | undefined;

  constructor(canvas: HTMLCanvasElement, town: Town, detail: DataArrayTexture) {
    this.renderer = new WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
    this.post = new PostProcess(this.renderer);
    this.camera.rotation.order = 'YXZ';
    this.uniforms = createWorldUniforms(detail);
    const u = this.uniforms;

    const baker = new LightBaker(this.renderer, detail);
    const street: Occluders = {
      solid: town.solid,
      leaves: town.leaves,
      center: new Vector3(0, 12, 0),
      half: new Vector3(50, 14, STREET.halfLength + 22),
    };
    const shadow = baker.sunShadow(street, u.uSunDir.value);
    u.uShadowMap.value = shadow.map;
    u.uShadowMatrix.value.copy(shadow.matrix);
    const columns = 5 * GROUND_BAKE.x;
    const kerb = (x: number) => (Math.abs(x) > STREET.roadHalfWidth ? STREET.kerb : 0);
    const grid = groundGrid(GROUND_BAKE.x, GROUND_BAKE.z, columns, 5 * GROUND_BAKE.z, kerb);
    u.uGroundSky.value = baker.skyVisibility(street, grid, { width: columns, smooth: true });

    const add = <T extends Mesh | Points>(object: T, order: number) => {
      object.frustumCulled = false; // bounding volumes know nothing about aberration
      object.renderOrder = order;
      this.scene.add(object);
      return object;
    };
    add(new Mesh(new PlaneGeometry(2, 2), skyMaterial(u)), 5);
    this.stars = add(new Points(starField(3500), starsMaterial(u)), 6);

    const solid = surfaceMaterial(u, baker.skyVisibility(street, town.solid));
    const leaves = surfaceMaterial(u, baker.skyVisibility(street, town.leaves, { twoSided: true }), { leaves: true });
    add(new Mesh(town.solid, solid), 0);
    add(new Mesh(town.leaves, leaves), 3);
    add(new Mesh(town.wires, wireMaterial(solid)), 7);
    this.fixed = [solid, leaves];
    this.road = groundMaterial(u, false);
    this.pavement = groundMaterial(u, true);
    const disc = groundDisc(0.25, 6000, 150, 200);
    add(new Mesh(disc, this.road), 1);
    add(new Mesh(disc, this.pavement), 1);

    const track = new Vector2(-STREET.halfLength, STREET.halfLength);
    this.tramPools = TRAM_LINES.map((line) => {
      const { solid, wires } = buildTram(line.livery);
      const sky = baker.skyVisibility({ solid, center: new Vector3(0, 2.5, 0), half: new Vector3(2, 3.5, 7) }, solid);
      return Array.from({ length: visibleTrams(line, 0).length + 2 }, () => {
        const material = surfaceMaterial(u, sky, { clipZ: track });
        const meshes = [add(new Mesh(solid, material), 0), add(new Mesh(wires, wireMaterial(material)), 7)];
        return { meshes, uniforms: material.uniforms };
      });
    });
  }

  resize(width: number, height: number, pixelRatio: number) {
    this.renderer.setPixelRatio(pixelRatio);
    this.renderer.setSize(width, height, false);
    this.post.setSize(Math.round(width * pixelRatio), Math.round(height * pixelRatio));
    this.uniforms.uPixelRatio.value = pixelRatio;
    this.uniforms.uPixelSize.value = (2 * Math.tan((this.camera.fov * Math.PI) / 360)) / (height * pixelRatio);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
  }

  render(player: Player, settings: ViewSettings, c: number, dt: number) {
    const u = this.uniforms;
    u.uBeta.value.set(...player.beta);
    const step = Math.min(1, Math.max(0, (Math.abs(player.x) - STREET.roadHalfWidth) / 0.35 + 0.5));
    u.uCamPos.value.set(player.x, EYE_HEIGHT + STREET.kerb * step, player.z);
    u.uC.value = c;
    u.uViewMode.value = VIEW_MODES.indexOf(settings.view);
    const relativistic = settings.view !== 'galilean';
    u.uDoppler.value = relativistic && settings.doppler;
    u.uBeaming.value = relativistic && settings.beaming;
    u.uScatter.value = relativistic && settings.scatter;
    this.camera.rotation.set(player.pitch, player.yaw, 0);

    this.setNight(settings.night);
    this.placeStaticWorld(player, c);
    this.placeTrams(player);

    this.post.exposure = settings.exposure;
    this.post.render(this.scene, this.camera, dt);
  }

  private setNight(night: boolean) {
    if (night === this.night) return;
    this.night = night;
    const u = this.uniforms;
    u.uNight.value = night;
    u.uSunT.value = night ? 4100 : 5772;
    u.uSunStrength.value = strength(night ? 0.0025 : 1, u.uSunT.value);
    u.uSkyStrength.value = strength(night ? 0.0012 : 0.3, u.uSkyT.value);
    u.uClouds.value = night ? 0 : 1;
    u.uStreetLight.value = night ? strength(0.03, 2700) : 0;
    this.stars.visible = night;

    const lattices = u.uLattices.value;
    for (const i of [LATTICE.lampsLeft, LATTICE.lampsRight]) {
      lattices[i].spacing = STREET.lampSpacing;
      lattices[i].temperature = 2700;
      lattices[i].strength = night ? strength(2.5, 2700) : 0;
    }
    lattices[LATTICE.beacon].temperature = 9000;
    // By day only the lamp itself is seen to flash: its light is lost in the sunshine, except for glints on every window.
    lattices[LATTICE.beacon].strength = night ? strength(200, 9000) : 0;
    TRAM_LINES.forEach((line, i) => {
      const l = lattices[LATTICE.trams + i];
      l.vehicle = true;
      l.beta.set(0, 0, line.beta);
      l.spacing = line.spacing * lineGamma(line);
      l.temperature = 5000;
      l.strength = night ? strength(9, 5000) : 0;
    });
    for (const l of lattices) l.faint = strength(night ? 0.004 : 0.02, l.temperature);
    this.post.dimming = night ? 1.6 : 0;
    this.post.resetAdaptation();
  }

  private placeStaticWorld(player: Player, c: number) {
    const cam = this.uniforms.uCamPos.value;
    const lattices = this.uniforms.uLattices.value;
    for (const { uniforms } of this.fixed) {
      uniforms.uObjPos.value.copy(cam).negate();
      uniforms.uObjClock.value = player.worldTime % CLOCK_WRAP;
    }
    this.road.uniforms.uObjPos.value.set(0, -cam.y, 0);
    this.pavement.uniforms.uObjPos.value.set(0, STREET.kerb - cam.y, 0);

    const lampZ = -STREET.halfLength + STREET.lampSpacing / 2;
    lattices[LATTICE.lampsLeft].pos.set(-STREET.lampX, STREET.kerb + STREET.lampHeight, lampZ).sub(cam);
    lattices[LATTICE.lampsRight].pos.set(STREET.lampX, STREET.kerb + STREET.lampHeight, lampZ).sub(cam);
    const beacon = lattices[LATTICE.beacon];
    beacon.pos.set(BEACON.x, STREET.kerb + BEACON.y, BEACON.z).sub(cam);
    beacon.pulsePeriod = BEACON_SECONDS * c;
    beacon.pulsePhase = player.worldCt % beacon.pulsePeriod;
  }

  private placeTrams(player: Player) {
    const cam = this.uniforms.uCamPos.value;
    TRAM_LINES.forEach((line, i) => {
      this.uniforms.uLattices.value[LATTICE.trams + i].pos
        .set(line.x, STREET.kerb + TRAM.lampHeight, lineOffset(line, player.worldCt))
        .sub(cam);
      const positions = visibleTrams(line, player.worldCt);
      const clock = (player.worldTime / lineGamma(line)) % CLOCK_WRAP;
      this.tramPools[i].forEach(({ meshes, uniforms }, k) => {
        for (const mesh of meshes) mesh.visible = k < positions.length;
        if (k >= positions.length) return;
        uniforms.uObjPos.value.set(line.x, STREET.kerb, positions[k]).sub(cam);
        uniforms.uObjBeta.value.set(0, 0, line.beta);
        uniforms.uObjClock.value = clock;
      });
    });
  }
}

function starField(count: number) {
  const direction = new Float32Array(count * 3);
  const temperature = new Float32Array(count);
  const flux = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    const y = 2 * Math.random() - 1;
    const a = 2 * Math.PI * Math.random();
    const r = Math.sqrt(1 - y * y);
    direction.set([r * Math.cos(a), y, r * Math.sin(a)], 3 * i);
    temperature[i] = 2800 * Math.exp(2.2 * Math.random() ** 2.5);
    // Euclidean source counts, N(>F) ~ F^-3/2
    flux[i] = Math.min(0.004 * Math.random() ** (-2 / 3), 0.4);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(direction, 3));
  g.setAttribute('aTemperature', new BufferAttribute(temperature, 1));
  g.setAttribute('aFlux', new BufferAttribute(flux, 1));
  return g;
}
