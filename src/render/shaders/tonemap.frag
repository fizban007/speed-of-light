in vec2 vUv;
layout(location = 0) out vec4 outColor;
uniform sampler2D uHdr;
uniform sampler2D uBloom;
uniform float uBloomAmount;
uniform sampler2D uAdapted;
uniform float uExposure;    // stops
uniform float uAdaptation;  // 0 = fixed exposure, 1 = fully compensated

vec3 aces(vec3 x) { return clamp(x * (2.51 * x + 0.03) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }

void main() {
  float adapted = texelFetch(uAdapted, ivec2(0), 0).r;
  // Neutral at log2(0.25), the metered level of the town by day at rest.
  float stops = uExposure - uAdaptation * (adapted + 2.0);
  vec3 c = texture(uHdr, vUv).rgb + uBloomAmount * texture(uBloom, vUv).rgb;  // glare in the eye
  c = aces(c * exp2(stops));
  c = mix(12.92 * c, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
  float dither = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5;
  outColor = vec4(c + dither / 255.0, 1.0);
}
