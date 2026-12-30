in vec2 vUv;
layout(location = 0) out vec4 outColor;
void main() {
#ifdef LEAVES
  if (texture(uDetail, vec3(vUv, float(LAYER_LEAVES))).a < 0.5) discard;
#endif
  outColor = vec4(1.0);
}
