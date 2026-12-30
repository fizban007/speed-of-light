// Spectral radiance lookup; see src/physics/spectrum.ts. LUT_* and MAT_* are
// injected as #defines.
uniform sampler3D uLut;
uniform bool uDoppler;
uniform bool uBeaming;

vec4 lutTexel(int material, float Tobs, float D) {
  vec2 p = (log(vec2(D, Tobs)) - vec2(LUT_LND0, LUT_LNT0)) / vec2(LUT_LND1 - LUT_LND0, LUT_LNT1 - LUT_LNT0);
  vec3 size = vec3(LUT_ND, LUT_NT, LUT_NM);
  return texture(uLut, (vec3(clamp(p, 0.0, 1.0) * (size.xy - 1.0), float(material)) + 0.5) / size);
}

float whiteLuminance(float T) { return exp(lutTexel(MAT_WHITE, T, 1.0).a); }

vec3 lut(int material, float Tobs, float D) {
  vec4 s = lutTexel(material, Tobs, D);
  return s.rgb * exp(s.a);
}

// Light that illuminated the material as a blackbody at T (material rest frame),
// seen with Doppler factor D. The two switches split the exact result into a
// pure frequency shift and the bolometric D^4 brightening.
vec3 observed(int material, float T, float D) {
  float d4 = D * D * D * D;
  if (uDoppler) return lut(material, T * D, D) * (uBeaming ? 1.0 : 1.0 / d4);
  return lut(material, T, 1.0) * (uBeaming ? d4 : 1.0);
}

float hash(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * 0.1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = p - i;
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}

float fbm(vec2 p, int octaves) {
  float sum = 0.0;
  float a = 0.5;
  for (int i = 0; i < octaves; i++) {
    sum += a * noise(p);
    p = mat2(1.6, 1.2, -1.2, 1.6) * p;
    a *= 0.5;
  }
  return sum;
}
