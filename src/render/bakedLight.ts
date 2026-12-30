import {
  AdditiveBlending, BufferAttribute, BufferGeometry, Color, DepthTexture, DoubleSide, FloatType, GLSL3, HalfFloatType, Matrix4, Mesh,
  NearestFilter, LinearFilter, OrthographicCamera, Points, RedFormat, Scene, ShaderMaterial, Vector2, Vector3, WebGLRenderTarget,
  type DataArrayTexture, type Texture, type WebGLRenderer,
} from 'three';
import { LAYERS } from '../world/finishes';
import depthFrag from './shaders/depth.frag?raw';
import depthVert from './shaders/depth.vert?raw';
import visibilityFrag from './shaders/visibility.frag?raw';
import visibilityVert from './shaders/visibility.vert?raw';

/** Geometry at rest in one frame. Leaves are cut out by their detail map. */
export interface Occluders {
  solid: BufferGeometry;
  leaves?: BufferGeometry;
  /** half extents of the region of interest around `center` */
  half: Vector3;
  center: Vector3;
}

const SKY_DIRECTIONS = 56;

/**
 * Light that can be worked out once. Sun, sky and town are all at rest in the
 * world frame, so these results never change and are exact for any observer.
 */
export class LightBaker {
  constructor(
    private readonly renderer: WebGLRenderer,
    private readonly detail: DataArrayTexture,
  ) {}

  sunShadow(occluders: Occluders, sun: Vector3): { map: Texture; matrix: Matrix4 } {
    const depth = new DepthPass(this.renderer, occluders, this.detail, 2048, 4096);
    const matrix = depth.render(sun);
    return { map: depth.map, matrix };
  }

  /**
   * Fraction of the sky's irradiance reaching each receiving point, given its
   * surroundings: 1 for open ground, 1/2 for an open wall. One texel per vertex.
   */
  skyVisibility(occluders: Occluders, receivers: BufferGeometry, options: { twoSided?: boolean; width?: number; smooth?: boolean } = {}): Texture {
    const count = receivers.getAttribute('position').count;
    const width = options.width ?? 1024;
    const filter = options.smooth ? LinearFilter : NearestFilter;
    const target = new WebGLRenderTarget(width, Math.ceil(count / width), {
      type: HalfFloatType, format: RedFormat, minFilter: filter, magFilter: filter, depthBuffer: false,
    });
    const depth = new DepthPass(this.renderer, occluders, this.detail, 1024, 2048);
    const material = new ShaderMaterial({
      glslVersion: GLSL3,
      vertexShader: visibilityVert,
      fragmentShader: visibilityFrag,
      blending: AdditiveBlending,
      depthTest: false,
      depthWrite: false,
      uniforms: {
        uDepth: { value: depth.map },
        uDepthMatrix: { value: new Matrix4() },
        uDirection: { value: new Vector3() },
        uWeight: { value: 2 / SKY_DIRECTIONS },
        uTwoSided: { value: options.twoSided ? 1 : 0 },
        uSize: { value: new Vector2(target.width, target.height) },
      },
    });
    const points = new BufferGeometry();
    points.setAttribute('position', receivers.getAttribute('position'));
    points.setAttribute('normal', receivers.getAttribute('normal'));
    const { scene, camera } = still(new Points(points, material));

    this.renderer.setRenderTarget(target);
    this.renderer.clear();
    this.renderer.autoClear = false;
    for (let i = 0; i < SKY_DIRECTIONS; i++) {
      // Fibonacci points, uniform over the upper hemisphere
      const y = (i + 0.5) / SKY_DIRECTIONS;
      const a = i * 2.399963;
      const r = Math.sqrt(1 - y * y);
      const direction = material.uniforms.uDirection.value.set(r * Math.cos(a), y, r * Math.sin(a));
      this.renderer.autoClear = true;
      material.uniforms.uDepthMatrix.value.copy(depth.render(direction));
      this.renderer.autoClear = false;
      this.renderer.setRenderTarget(target);
      this.renderer.render(scene, camera);
    }
    this.renderer.autoClear = true;
    this.renderer.setRenderTarget(null);
    depth.dispose();
    material.dispose();
    return target.texture;
  }
}

/** Regular grid of points facing up, for baking onto flat ground. */
export function groundGrid(sizeX: number, sizeZ: number, columns: number, rows: number, heightAt: (x: number) => number): BufferGeometry {
  const position = new Float32Array(3 * columns * rows);
  const normal = new Float32Array(3 * columns * rows);
  for (let j = 0, k = 0; j < rows; j++)
    for (let i = 0; i < columns; i++, k += 3) {
      const x = ((i + 0.5) / columns - 0.5) * sizeX;
      position.set([x, heightAt(x), ((j + 0.5) / rows - 0.5) * sizeZ], k);
      normal[k + 1] = 1;
    }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(position, 3));
  g.setAttribute('normal', new BufferAttribute(normal, 3));
  return g;
}

function still(...objects: (Mesh | Points)[]) {
  const scene = new Scene();
  for (const o of objects) {
    o.frustumCulled = false;
    scene.add(o);
  }
  return { scene, camera: new OrthographicCamera(-1, 1, 1, -1, 0, 1) };
}

/** Orthographic depth map of the occluders seen from any direction. */
class DepthPass {
  private readonly target: WebGLRenderTarget;
  private readonly scene: Scene;
  private readonly camera = new OrthographicCamera();
  private readonly materials: ShaderMaterial[];

  constructor(private readonly renderer: WebGLRenderer, private readonly occluders: Occluders, detail: DataArrayTexture, width: number, height: number) {
    this.target = new WebGLRenderTarget(width, height, { minFilter: NearestFilter, magFilter: NearestFilter });
    this.target.depthTexture = new DepthTexture(width, height, FloatType);
    const material = (leaves: boolean) =>
      new ShaderMaterial({
        glslVersion: GLSL3,
        defines: { LAYER_LEAVES: LAYERS.indexOf('leaves'), ...(leaves ? { LEAVES: '' } : {}) },
        uniforms: { uDetail: { value: detail } },
        vertexShader: depthVert,
        fragmentShader: `uniform sampler2DArray uDetail;\n${depthFrag}`,
        side: DoubleSide,
      });
    this.materials = [material(false), material(true)];
    const meshes = [new Mesh(occluders.solid, this.materials[0])];
    if (occluders.leaves) meshes.push(new Mesh(occluders.leaves, this.materials[1]));
    this.scene = still(...meshes).scene;
    this.scene.background = new Color(0);
  }

  get map() {
    return this.target.depthTexture!;
  }

  /** Renders the view towards the source and returns the matrix from space to map coordinates and depth. */
  render(direction: Vector3): Matrix4 {
    const { half, center } = this.occluders;
    const distance = half.length();
    const camera = this.camera;
    camera.up.set(0, 0, 1);
    camera.position.copy(center).addScaledVector(direction, distance);
    camera.lookAt(center);
    camera.updateMatrixWorld();
    // Fit the box: project its half extents onto the camera's axes.
    const e = camera.matrixWorld.elements;
    const extent = (k: number) => Math.abs(e[k]) * half.x + Math.abs(e[k + 1]) * half.y + Math.abs(e[k + 2]) * half.z;
    camera.right = extent(0);
    camera.left = -camera.right;
    camera.top = extent(4);
    camera.bottom = -camera.top;
    camera.near = 0;
    camera.far = 2 * distance;
    camera.updateProjectionMatrix();
    this.renderer.setRenderTarget(this.target);
    this.renderer.render(this.scene, camera);
    return new Matrix4()
      .makeTranslation(0.5, 0.5, 0.5)
      .multiply(new Matrix4().makeScale(0.5, 0.5, 0.5))
      .multiply(camera.projectionMatrix)
      .multiply(camera.matrixWorldInverse);
  }

  dispose() {
    this.target.dispose();
    this.materials.forEach((m) => m.dispose());
  }
}
