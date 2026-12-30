import {
  AdditiveBlending, FloatType, GLSL3, HalfFloatType, LinearFilter, LinearMipmapLinearFilter, Mesh, NearestFilter, OrthographicCamera,
  PlaneGeometry, RGBAFormat, Scene, ShaderMaterial, WebGLRenderTarget, type Camera, type IUniform, type WebGLRenderer,
} from 'three';
import adaptFrag from './shaders/adapt.frag?raw';
import bloomFrag from './shaders/bloom.frag?raw';
import fullscreenVert from './shaders/fullscreen.vert?raw';
import meterFrag from './shaders/meter.frag?raw';
import tonemapFrag from './shaders/tonemap.frag?raw';

const METER_SIZE = 64;
const EYE_SECONDS = 0.35;
const BLOOM_LEVELS = 6;

/** HDR rendering, glare, automatic exposure and tone mapping. */
export class PostProcess {
  exposure = 0;
  /** stops below neutral that the scene should settle at; night should still look like night */
  dimming = 0;
  /** below 1 so that beaming still looks brighter after the eye adapts */
  adaptation = 0.92;

  readonly hdr = new WebGLRenderTarget(1, 1, { type: HalfFloatType, format: RGBAFormat, samples: 4 });
  private readonly meter = new WebGLRenderTarget(METER_SIZE, METER_SIZE, {
    type: HalfFloatType,
    generateMipmaps: true,
    minFilter: LinearMipmapLinearFilter,
    magFilter: LinearFilter,
    depthBuffer: false,
  });
  private adapted = [0, 1].map(
    () => new WebGLRenderTarget(1, 1, { type: FloatType, minFilter: NearestFilter, magFilter: NearestFilter, depthBuffer: false }),
  );
  /** half, quarter, ... size copies of the frame */
  private readonly bloom = Array.from(
    { length: BLOOM_LEVELS },
    () => new WebGLRenderTarget(1, 1, { type: HalfFloatType, minFilter: LinearFilter, magFilter: LinearFilter, depthBuffer: false }),
  );
  private readonly quad = new Mesh(new PlaneGeometry(2, 2));
  private readonly scene = new Scene();
  private readonly camera = new OrthographicCamera(-1, 1, 1, -1, 0, 1);

  private readonly meterPass = pass(meterFrag, { uHdr: { value: this.hdr.texture } });
  private readonly adaptPass = pass(adaptFrag, {
    uMeter: { value: this.meter.texture },
    uPrevious: { value: null },
    uBlend: { value: 1 },
  });
  private readonly shrinkPass = pass(bloomFrag, { uSource: { value: null }, uUp: { value: false } });
  private readonly growPass = pass(bloomFrag, { uSource: { value: null }, uUp: { value: true } });
  private readonly tonemapPass = pass(tonemapFrag, {
    uHdr: { value: this.hdr.texture },
    uBloom: { value: this.bloom[0].texture },
    uBloomAmount: { value: 0.08 / BLOOM_LEVELS },
    uAdapted: { value: null },
    uExposure: { value: 0 },
    uAdaptation: { value: 0 },
  });
  private settled = false;

  constructor(private readonly renderer: WebGLRenderer) {
    this.quad.frustumCulled = false;
    this.scene.add(this.quad);
    this.growPass.blending = AdditiveBlending;
  }

  setSize(width: number, height: number) {
    this.hdr.setSize(width, height);
    this.bloom.forEach((t, i) => t.setSize(Math.max(1, width >> (i + 1)), Math.max(1, height >> (i + 1))));
  }

  /** Forget the previous brightness, e.g. after switching between day and night. */
  resetAdaptation() {
    this.settled = false;
  }

  render(world: Scene, camera: Camera, dt: number) {
    this.renderer.setRenderTarget(this.hdr);
    this.renderer.render(world, camera);

    this.draw(this.meterPass, this.meter);
    const [previous, next] = this.adapted;
    this.adaptPass.uniforms.uPrevious.value = previous.texture;
    this.adaptPass.uniforms.uBlend.value = this.settled ? 1 - Math.exp(-dt / EYE_SECONDS) : 1;
    this.draw(this.adaptPass, next);
    this.adapted = [next, previous];
    this.settled = true;

    this.spreadGlare();

    this.tonemapPass.uniforms.uAdapted.value = next.texture;
    this.tonemapPass.uniforms.uExposure.value = this.exposure - this.dimming;
    this.tonemapPass.uniforms.uAdaptation.value = this.adaptation;
    this.draw(this.tonemapPass, null);
  }

  /** Each level is blurred up into the next larger one, so level 0 ends as a sum over all scales. */
  private spreadGlare() {
    const chain = [this.hdr, ...this.bloom];
    for (let i = 1; i < chain.length; i++) {
      this.shrinkPass.uniforms.uSource.value = chain[i - 1].texture;
      this.draw(this.shrinkPass, chain[i]);
    }
    this.renderer.autoClear = false;
    for (let i = chain.length - 1; i > 1; i--) {
      this.growPass.uniforms.uSource.value = chain[i].texture;
      this.draw(this.growPass, chain[i - 1]);
    }
    this.renderer.autoClear = true;
  }

  private draw(material: ShaderMaterial, target: WebGLRenderTarget | null) {
    this.quad.material = material;
    this.renderer.setRenderTarget(target);
    this.renderer.render(this.scene, this.camera);
  }
}

function pass(fragmentShader: string, uniforms: Record<string, IUniform>) {
  return new ShaderMaterial({
    glslVersion: GLSL3,
    defines: { METER_SIZE },
    vertexShader: fullscreenVert,
    fragmentShader,
    uniforms,
    transparent: false,
    depthTest: false,
    depthWrite: false,
  });
}
