in float aTemperature;
in float aFlux;
flat out vec3 vColor;
uniform float uPixelRatio;
void main() {
  vec4 k = boost(vec4(-position, 1.0), uBeta);
  vec3 n = uViewMode == VIEW_GALILEAN ? position : -k.xyz / k.w;
  float D = 1.0 / seenPhoton(n).w;
  // Drawn at fixed size, so the shrinking solid angle (D^-2) goes into the brightness.
  vColor = max(observed(MAT_WHITE, aTemperature, D) * aFlux / (whiteLuminance(aTemperature) * D * D), 0.0);
  gl_PointSize = 2.0 * uPixelRatio;
  gl_Position = (projectionMatrix * viewMatrix * vec4(n * 100.0, 1.0)).xyww;  // on the far plane
}
