// Photoscanned relief and brightness; see scripts/pack-textures.py.
uniform sampler2DArray uDetail;  // normal.xy, tone / 2, mask

// Pulse train, 1 where fract(x) < duty, averaged over a pixel that spans w.
float stripes(float x, float duty, float w) {
  w = max(w, 1e-4);
  vec2 e = x + vec2(-0.5, 0.5) * w;
  vec2 s = floor(e) * duty + min(fract(e), duty);
  return clamp((s.y - s.x) / w, 0.0, 1.0);
}

float stripes(float x, float duty) { return stripes(x, duty, fwidth(x)); }

float below(float x, float limit) {
  float w = max(fwidth(x), 1e-4);
  return clamp((limit - x) / w + 0.5, 0.0, 1.0);
}

// Tangent frame from screen derivatives, so meshes need no tangents.
vec3 applyRelief(vec3 n, vec3 p, vec2 uv, vec2 slope) {
  vec3 dpx = dFdx(p);
  vec3 dpy = dFdy(p);
  vec2 dux = dFdx(uv);
  vec2 duy = dFdy(uv);
  vec3 u = cross(dpy, n) * dux.x + cross(n, dpx) * duy.x;
  vec3 v = cross(dpy, n) * dux.y + cross(n, dpx) * duy.y;
  float scale = inversesqrt(max(max(dot(u, u), dot(v, v)), 1e-20));
  return normalize(n + scale * (slope.x * u + slope.y * v));
}
