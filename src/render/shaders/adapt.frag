// The eye: a single texel holding the adapted log-luminance.
layout(location = 0) out vec4 outColor;
uniform sampler2D uMeter;
uniform sampler2D uPrevious;
uniform float uBlend;
void main() {
  vec2 m = textureLod(uMeter, vec2(0.5), 16.0).rg;
  float now = 2.0 * log2(max(m.r / max(m.g, 1e-4), 1e-5));
  float before = texelFetch(uPrevious, ivec2(0), 0).r;
  outColor = vec4(mix(before, now, uBlend), 0.0, 0.0, 1.0);
}
