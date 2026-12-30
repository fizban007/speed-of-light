// Centre-weighted mean of sqrt(luminance), averaged by the mip chain. The square
// root lets bright areas count for more than a large dark sky does.
in vec2 vUv;
layout(location = 0) out vec4 outColor;
uniform sampler2D uHdr;
void main() {
  float weight = mix(0.2, 1.0, smoothstep(0.7, 0.1, length(vUv - 0.5)));
  float y = 0.0;
  for (int i = 0; i < 4; i++)
    for (int j = 0; j < 4; j++) {
      vec3 c = texture(uHdr, vUv + (vec2(i, j) - 1.5) / (4.0 * float(METER_SIZE))).rgb;
      y += sqrt(max(dot(c, vec3(0.2126, 0.7152, 0.0722)), 0.0));
    }
  outColor = vec4(weight * y / 16.0, weight, 0.0, 1.0);
}
