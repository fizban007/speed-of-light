in vec2 vUv;
layout(location = 0) out vec4 outColor;
uniform sampler2D uSource;
uniform bool uUp;
void main() {
  vec2 t = 1.0 / vec2(textureSize(uSource, 0));
  vec3 c = vec3(0.0);
  if (uUp) {
    // 3x3 tent
    for (int i = -1; i <= 1; i++)
      for (int j = -1; j <= 1; j++)
        c += texture(uSource, vUv + vec2(i, j) * t).rgb * float((2 - abs(i)) * (2 - abs(j))) / 16.0;
  } else {
    for (int i = 0; i < 2; i++)
      for (int j = 0; j < 2; j++)
        c += 0.25 * texture(uSource, vUv + (vec2(i, j) * 2.0 - 1.0) * t).rgb;
  }
  outColor = vec4(c, 1.0);
}
