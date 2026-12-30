in vec3 vDir;
layout(location = 0) out vec4 outColor;

void main() {
  vec3 n = normalize(vDir);
  vec4 k = seenPhoton(n);
  float D = 1.0 / k.w;
  vec3 dir = uViewMode == VIEW_GALILEAN ? n : -k.xyz * D;
  float disc = smoothstep(0.99985, 0.9999, dot(dir, uSunDir));
  vec3 color = skyRadiance(dir, D, 6);
  if (disc > 0.0) color += 300.0 * disc * uSunStrength * observed(MAT_WHITE, uSunT, D);
  outColor = vec4(clamp(color, 0.0, 6e4), 1.0);
}
