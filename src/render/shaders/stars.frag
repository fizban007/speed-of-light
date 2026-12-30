flat in vec3 vColor;
layout(location = 0) out vec4 outColor;
void main() {
  float r = length(gl_PointCoord - 0.5) * 2.0;
  outColor = vec4(min(vColor * max(1.0 - r, 0.0), 6e4), 1.0);
}
