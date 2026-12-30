// Road, pavements, square and fields. Two flat discs follow the camera: one at
// road level, one raised by the kerb.
in vec4 vEvent;
in vec3 vPlayer;
layout(location = 0) out vec4 outColor;

uniform bool uRaised;
uniform sampler2D uGroundSky;  // baked over GROUND_X by GROUND_Z metres around the origin

vec4 detailAt(vec2 uv, vec2 dx, vec2 dy, int layer) { return textureGrad(uDetail, vec3(uv, float(layer)), dx, dy); }

void main() {
  vec2 p = vEvent.xz + uCamPos.xz;
  float x = abs(p.x);

  // Derivatives must be taken before branching or discarding.
  vec2 dx = dFdx(p);
  vec2 dy = dFdy(p);
  float footprint = max(length(dx), length(dy));
  float lane = stripes(p.y / 6.0, 0.5) * below(x, 0.07);
  float edgeLine = below(abs(x - 3.55), 0.05);
  float zebra = stripes((p.x + 0.25) / 1.0, 0.5) * below(abs(abs(p.y) - SQUARE_Z - 1.2), 1.4);
  float rail = below(abs(abs(x - TRACK_X) - 0.72), 0.035);
  float groove = below(abs(abs(x - TRACK_X) - 0.66), 0.022);
  float gutter = below(abs(x - 9.0), 0.14);
  if (uRaised != (x > ROAD_X)) discard;

  gView = View(vEvent, vec3(0.0), 0.0, vec3(0.0));
  vec4 k = seenPhoton(normalize(vPlayer));
  gView.D = 1.0 / k.w;
  gView.toEye = k.xyz / k.w;

  Surface s;
  s.metal = false;
  s.f0 = 0.04;
  s.translucency = 0.0;
  s.facing = vec3(0.0, 1.0, 0.0);

  int layer = LAYER_SLABS;
  float tile = 3.6;
  float bump = 1.0;
  bool square = abs(p.y) < SQUARE_Z && x > 9.2 && x < 41.0;
  s.a = MAT_CONCRETE;
  s.b = MAT_FOLIAGE;
  s.roughness = 0.8;
  if (!uRaised) {
    layer = LAYER_ASPHALT; tile = 2.2; s.a = MAT_ASPHALT; s.b = MAT_WHITEPAINT; s.roughness = 0.75;
  } else if (abs(x - TRACK_X) < 1.55) {
    layer = LAYER_SETTS; tile = 1.6; s.a = MAT_GRANITE;
  } else if (square) {
    layer = LAYER_FANS; tile = 4.0; s.a = MAT_GRANITE;
  } else if (x > 30.0) {
    layer = LAYER_GRASS; tile = 1.8; s.a = MAT_FOLIAGE; s.b = MAT_STRAW; s.roughness = 1.0; s.f0 = 0.0;
  }
  vec2 uv = vec2(p.x, -p.y) / tile;
  vec4 detail = detailAt(uv, vec2(dx.x, -dx.y) / tile, vec2(dy.x, -dy.y) / tile, layer);
  if (layer == LAYER_GRASS) {
    // A second, larger copy hides the repetition.
    vec4 far = detailAt(uv.yx * 0.23, vec2(-dx.y, dx.x) * 0.23 / tile, vec2(-dy.y, dy.x) * 0.23 / tile, layer);
    detail = mix(detail, far, 0.45);
    detail.a *= 0.55 + 0.5 * noise(p * 0.05);
  }

  float broad = 0.6 * noise(p * 0.35) + 0.4 * noise(p * 1.3 + 9.0);
  s.tone = 2.0 * detail.b * mix(0.84, 1.16, broad);
  s.mixB = detail.a;
  vec2 slope = bump * (2.0 * detail.xy - 1.0);

  if (!uRaised) {
    float paint = max(max(lane, edgeLine), zebra);
    float wear = smoothstep(0.25, 0.62, detail.b + 0.35 * noise(p * 3.0) - 0.05);
    s.mixB = paint * mix(0.25, 0.92, wear);
    s.tone = mix(s.tone, 1.0, 0.6 * s.mixB);
    // Tyre-polished lanes, dust near the kerb, a few patches of repair
    s.tone *= 1.0 - 0.10 * exp(-8.0 * pow(abs(x - 1.9) - 0.7, 2.0)) + 0.25 * smoothstep(3.4, 4.0, x);
    float repair = step(0.86, hash(floor(p / vec2(2.4, 5.0)))) * step(0.3, x);
    s.tone *= 1.0 - 0.22 * repair;
  } else if (layer == LAYER_SETTS) {
    if (rail > 0.5) { s.metal = true; s.a = MAT_METAL; s.mixB = 0.0; s.tone = 1.0; s.roughness = 0.3; slope = vec2(0.0); }
    s.tone *= 1.0 - 0.85 * groove;
  } else if (layer == LAYER_SLABS || layer == LAYER_FANS) {
    s.mixB = 0.0;
    if (layer == LAYER_SLABS) s.tone = mix(0.95, s.tone, 0.45);
    s.tone *= 1.0 - 0.3 * gutter;
  }
  s.normal = normalize(vec3(slope.x, 1.0, -slope.y));
  s.bend = widest(s.normal);

  s.sky = texture(uGroundSky, p / vec2(GROUND_X, GROUND_Z) + 0.5).r;
  outColor = vec4(clamp(throughHaze(illuminate(s)), 0.0, 6e4), 1.0);
}
