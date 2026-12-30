// The sky as a source: single-scattered sunlight, at rest in the world frame.
uniform vec3 uSunDir;
uniform float uSunT;
uniform float uSunStrength;
uniform float uClouds;

vec3 clearSky(vec3 dir, float D) {
  float up = max(dir.y, 0.0);
  float mu = max(dot(dir, uSunDir), 0.0);
  // Rayleigh blue overhead, white haze low down and near the Sun.
  float air = 0.13 * (0.75 + 0.75 * mu * mu) * mix(1.5, 1.0, sqrt(up));
  float haze = 0.30 * exp(-10.0 * up) + 0.22 * pow(mu, 40.0) + 0.05 * pow(mu, 6.0);
  return uSunStrength * (air * observed(MAT_RAYLEIGH, uSunT, D) + haze * observed(MAT_WHITE, uSunT, D));
}

// Radiance from world-frame direction dir, for light whose total frequency
// shift from the world frame to the eye is D.
vec3 skyRadiance(vec3 dir, float D, int octaves) {
  vec3 color = clearSky(dir, D);
  if (dir.y < 0.015 || uClouds <= 0.0) return color;
  vec2 p = dir.xz / (dir.y + 0.12) * 1.15 + 7.3;
  float warp = fbm(p * 0.9 + 3.1, 2);
  float n = fbm(p + 0.7 * warp, octaves);
  float cover = smoothstep(0.50, 0.72, n) * smoothstep(0.015, 0.16, dir.y) * uClouds;
  if (cover <= 0.0) return color;
  // Thick parts, and sides facing away from the Sun, are darker.
  float toSun = fbm(p + 0.7 * warp + 0.16 * normalize(uSunDir.xz), octaves);
  float lit = clamp(0.95 - 2.4 * (toSun - n) - 0.9 * (n - 0.55), 0.3, 1.2);
  return mix(color, 0.82 * lit * uSunStrength * observed(MAT_WHITE, uSunT, D), cover * 0.92);
}
