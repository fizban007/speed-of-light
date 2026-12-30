// Light arriving at a surface and leaving it for the eye. Everything that depends
// on angles is evaluated in the surface's rest frame.

uniform vec3 uCamPos;
uniform bool uScatter;    // relativistic light -> surface leg
uniform bool uNight;
uniform float uSkyT;
uniform float uSkyStrength;
uniform float uStreetLight;  // lamplight on the buildings opposite, for reflections
uniform float uBounce;       // share of sunlight the ground sends back up
uniform float uReflections;
uniform float uHaze;         // 1 / attenuation length in m
uniform sampler2D uShadowMap;
uniform mat4 uShadowMatrix;

// A row of identical lamps along z, at rest in a common frame moving with beta.
// spacing = 0 means a single lamp.
struct Lattice {
  vec3 pos;           // of one lamp, relative to the camera at the camera's world time
  vec3 beta;
  float spacing;      // in the lamps' rest frame
  float temperature;
  float strength;     // white-surface luminance at 1 m / whiteLuminance(temperature)
  float faint;        // subtracted from the illuminance, so distant lamps cost nothing
  float pulsePeriod;  // metres of ct, 0 = steady
  float pulsePhase;
  bool vehicle;       // carried by tram cars, which exist only inside uTrackZ
};
uniform Lattice uLattices[N_LATTICES];
uniform vec2 uTrackZ;
uniform vec3 uTramMin;    // tram body box relative to its lamp, rest frame
uniform vec3 uTramMax;

struct Surface {
  int a;               // spectra, and how much of the second
  int b;
  float mixB;
  float tone;          // brightness detail
  vec3 normal;         // with relief
  vec3 facing;         // of the underlying geometry
  float roughness;
  float f0;
  bool metal;
  float translucency;
  float sky;           // fraction of the sky's irradiance that gets here
  float bend;          // how far the normal turns within a pixel
  float alpha2;        // GGX width squared, set by illuminate()
};

// Where we are shading, set once by the fragment shader.
struct View {
  vec4 event;   // emission event relative to the camera, world axes
  vec3 beta;    // surface velocity
  float D;      // surface -> eye frequency ratio
  vec3 toEye;   // unit direction of the outgoing light, surface frame
};
View gView;

float flash(float phase) { return smoothstep(0.0, 0.01, phase) * (1.0 - smoothstep(0.08, 0.1, phase)); }

vec3 scatter(Surface s, float T) {
  vec3 c = vec3(0.0);
  if (s.mixB < 0.99) c += (1.0 - s.mixB) * observed(s.a, T, gView.D);
  if (s.mixB > 0.01) c += s.mixB * observed(s.b, T, gView.D);
  return s.tone * c;
}

float widest(vec3 v) { return max(length(dFdx(v)), length(dFdy(v))); }

// The next two keep small round things such as distant lamps from blinking as they
// slip between the samples. Both average over s.bend, the turn of the normal in a pixel.

// GGX width squared. A highlight smaller than a pixel is widened to give the same
// light on average (Tokuyoshi and Kaplanyan 2019).
float glossWidth(Surface s) {
  float a = max(s.roughness, 0.06) * max(s.roughness, 0.06);
  return min(a * a + s.bend * s.bend, 1.0);
}

// The normal at a pixel's centre can be nearly edge-on, or beyond the outline
// altogether, where everything reflects like a mirror. Turn it to the mean angle in
// the pixel; a curved surface shows each angle in proportion to its cosine.
vec3 visibleNormal(Surface s) {
  float nv = dot(s.normal, gView.toEye);
  float lo = clamp(nv - 0.5 * s.bend, 0.0, 1.0);
  float hi = clamp(max(nv, 0.0) + 0.5 * s.bend, 1e-3, 1.0);
  float mean = (hi * hi + hi * lo + lo * lo) / (1.5 * (hi + lo));
  return normalize(s.normal + (mean - nv) * gView.toEye);
}

// Microfacet (GGX) reflection times pi, without the Fresnel factor.
float gloss(vec3 n, vec3 l, float nl, float nv, float a2) {
  vec3 h = normalize(l + gView.toEye);
  float nh = max(dot(n, h), 0.0);
  float d = nh * nh * (a2 - 1.0) + 1.0;
  float v = 0.5 / (nl * sqrt(nv * nv * (1.0 - a2) + a2) + nv * sqrt(nl * nl * (1.0 - a2) + a2) + 1e-5);
  return a2 / (d * d) * v;
}

// A beam of world-frame wavevector k (nu = 1 at the source), solid angle `dilution`
// (over pi) in the source frame, hitting this surface. In the surface frame it is
// a blackbody at D1*T filling a solid angle smaller by D1^2, from an aberrated
// direction.
vec3 beam(Surface s, vec4 k, float T, float dilution) {
  if (uScatter) k = boost(k, gView.beta);
  float D1 = uScatter ? k.w : 1.0;
  vec3 l = -k.xyz / k.w;
  float nl = dot(s.normal, l);
  float facing = dot(s.facing, l);
  dilution /= D1 * D1;
  T *= D1;

  vec3 color = vec3(0.0);
  float diffuse = s.metal ? 0.0 : max(nl, 0.0) * smoothstep(-0.02, 0.06, facing);
  if (s.translucency > 0.0) diffuse = mix(diffuse, max(-nl, 0.0), s.translucency * step(nl, 0.0)) + 0.25 * s.translucency * abs(nl);
  if (diffuse > 0.0) color += diffuse * scatter(s, T);
  if (nl > 0.0 && facing > 0.0 && s.f0 > 0.0) {
    float nv = max(dot(s.normal, gView.toEye), 1e-3);
    float g = min(gloss(s.normal, l, nl, nv, s.alpha2), 400.0) * nl;
    float f = pow(1.0 - clamp(dot(gView.toEye, normalize(l + gView.toEye)), 0.0, 1.0), 5.0);
    if (g > 1e-3) color += s.metal ? g * scatter(s, T) : g * mix(s.f0, 1.0, f) * observed(MAT_WHITE, T, gView.D);
  }
  return dilution * color;
}

float staticShadow(vec3 world) {
  vec3 p = (uShadowMatrix * vec4(world, 1.0)).xyz;
  if (any(lessThan(p, vec3(0.0))) || any(greaterThan(p, vec3(1.0)))) return 1.0;
  // 3x3-texel box filter, weighted so that it slides smoothly between texels.
  ivec2 last = textureSize(uShadowMap, 0) - 1;
  vec2 texel = p.xy * vec2(last + 1) - 0.5;
  vec2 f = fract(texel);
  float lit = 0.0;
  for (int i = -1; i <= 2; i++)
    for (int j = -1; j <= 2; j++) {
      float w = (i == -1 ? 1.0 - f.x : i == 2 ? f.x : 1.0) * (j == -1 ? 1.0 - f.y : j == 2 ? f.y : 1.0);
      lit += w * step(p.z, texelFetch(uShadowMap, clamp(ivec2(floor(texel)) + ivec2(i, j), ivec2(0), last), 0).r);
    }
  return lit / 9.0;
}

bool onTrack(Lattice l, vec4 lampFrameEvent) {
  float z = boost(lampFrameEvent, -l.beta).z + l.pos.z + uCamPos.z;
  return z > uTrackZ.x && z < uTrackZ.y;
}

// Shadow of moving trams: follow the sunbeam back in the trams' rest frame,
// where they are fixed boxes and the Sun is aberrated.
float tramShadow(vec4 kSun) {
  for (int i = 0; i < N_LATTICES; i++) {
    Lattice l = uLattices[i];
    if (!l.vehicle || gView.beta == l.beta) continue;
    vec4 e = boost(gView.event - vec4(l.pos, 0.0), l.beta);
    vec4 k = boost(kSun, l.beta);
    vec3 d = -k.xyz / k.w;
    float nearest = round((e.z - d.z * e.x / d.x) / l.spacing);
    for (float j = -1.0; j <= 1.0; j++) {
      vec3 o = e.xyz - vec3(0.0, 0.0, (nearest + j) * l.spacing);
      vec3 t0 = (uTramMin - o) / d;
      vec3 t1 = (uTramMax - o) / d;
      vec3 lo = min(t0, t1);
      vec3 hi = max(t0, t1);
      float enter = max(max(lo.x, lo.y), lo.z);
      float leave = min(min(hi.x, hi.y), hi.z);
      if (leave > max(enter, 0.05) && onTrack(l, e + vec4(d, -1.0) * max(enter, 0.0))) return 0.0;
    }
  }
  return 1.0;
}

// Skylight blocked by a tram standing over or next to this point.
float tramCover() {
  float open = 1.0;
  for (int i = 0; i < N_LATTICES; i++) {
    Lattice l = uLattices[i];
    if (!l.vehicle || gView.beta == l.beta) continue;
    vec4 e = boost(gView.event - vec4(l.pos, 0.0), l.beta);
    e.z -= round(e.z / l.spacing) * l.spacing;
    vec3 gap = max(max(uTramMin - e.xyz, e.xyz - uTramMax), 0.0);
    if (onTrack(l, e)) open *= mix(0.15, 1.0, smoothstep(0.0, 1.8, length(gap.xz) + 0.3 * gap.y));
  }
  return open;
}

vec3 lampLight(Surface s) {
  vec3 sum = vec3(0.0);
  for (int i = 0; i < N_LATTICES; i++) {
    Lattice l = uLattices[i];
    if (l.strength <= 0.0) continue;
    vec4 e = boost(gView.event - vec4(l.pos, 0.0), l.beta);  // this surface event in the lamps' frame
    float nearest = l.spacing > 0.0 ? round(e.z / l.spacing) : 0.0;
    float reach = l.spacing > 0.0 ? 1.0 : 0.0;
    for (float j = -reach; j <= reach; j++) {
      float z = (nearest + j) * l.spacing;
      vec3 d = e.xyz - vec3(0.0, 0.0, z);
      float r = max(length(d), 0.05);
      float power = l.strength / (r * r) - l.faint;
      // Only the three nearest lamps are summed, so fade each out before it is dropped.
      if (l.spacing > 0.0) power *= smoothstep(1.5, 1.0, r / l.spacing);
      if (power <= 0.0) continue;
      float t = e.w - r;  // emission time, lamp frame
      if (l.pulsePeriod > 0.0) power *= flash(fract((t + l.pulsePhase) / l.pulsePeriod));
      if (power <= 0.0 || (l.vehicle && !onTrack(l, vec4(0.0, 0.0, z, t)))) continue;
      sum += beam(s, boost(vec4(d / r, 1.0), -l.beta), l.temperature, power);
    }
  }
  return sum;
}

// Skylight and light bounced off the ground fill hemispheres. Exact transfer needs
// an integral; this uses the temperature shift in the direction of the normal.
vec3 ambientLight(Surface s) {
  vec4 k = uScatter ? boost(vec4(-s.normal, 1.0), -gView.beta) : vec4(-s.normal, 1.0);
  float relief = clamp(1.0 + 0.6 * dot(s.normal - s.facing, vec3(0.0, 1.0, 0.0)), 0.4, 1.4);
  float bounce = uBounce * (0.5 - 0.42 * s.normal.y) * (0.25 + 1.5 * min(s.sky, 0.5));
  if (s.metal) return vec3(0.0);
  return uSkyStrength * s.sky * relief * scatter(s, uSkyT / k.w) + uSunStrength * bounce * scatter(s, uSunT / k.w);
}

// Share of an interval of width w around x that lies between lo and hi.
float within(float x, float lo, float hi, float w) {
  return clamp((min(x + 0.5 * w, hi) - max(x - 0.5 * w, lo)) / w, 0.0, 1.0);
}

float roofHeight(float house, float side) { return 13.0 + 4.0 * floor(3.0 * hash(vec2(house, side))); }

// What a ray leaving `world` in direction dir (world frame) runs into: sky, the
// ground, or the fronts of the houses across the street. D is the total shift.
// The ray stands for a cone, given by its radius at the start and half its opening
// angle, and everything is averaged over that.
vec3 surroundings(vec3 world, vec3 dir, float D, vec2 cone) {
  float ground = smoothstep(cone.y, -cone.y, dir.y);
  float side = dir.x < 0.0 ? -1.0 : 1.0;
  float t = (side * 17.0 - world.x) / (side * max(abs(dir.x), 1e-4));
  vec3 hit = world + dir * t;
  vec2 w = 2.0 * (cone.x + cone.y * t) * vec2(1.0 / max(abs(dir.x), 1e-4), 1.0);  // width along z and y
  float house = 0.0;
  if (t > 0.5) {
    float at = hit.z / 14.0;
    float beside = fract(at) < 0.5 ? -1.0 : 1.0;
    float share = max(0.5 - (0.5 - abs(fract(at) - 0.5)) * 14.0 / w.x, 0.0);  // of the house next door
    float roof = mix(roofHeight(floor(at), side), roofHeight(floor(at) + beside, side), share);
    roof = mix(roof, 17.0, smoothstep(14.0, 42.0, w.x));
    float row = within(hit.z, 20.0, 150.0, w.x) + within(hit.z, -150.0, -20.0, w.x);
    house = row * smoothstep(-0.5, 0.5, (roof - hit.y) / w.y) * (1.0 - ground);
  }
  vec3 color = vec3(0.0);
  if (ground > 0.0)
    color += ground * (uSunStrength * 0.28 * observed(MAT_CONCRETE, uSunT, D) + uStreetLight * observed(MAT_CONCRETE, 2700.0, D));
  if (house > 0.0) {
    float windows = stripes(hit.z / 3.2, 0.36, w.x / 3.2) * stripes((hit.y - 4.0) / 3.3, 0.6, w.y / 3.3);
    float wall = 1.0 - 0.85 * windows;
    float sun = side * uSunDir.x < 0.0 ? 0.55 : 0.12;
    color += house * wall * (uSunStrength * sun * observed(MAT_STUCCOCREAM, uSunT, D) + uStreetLight * observed(MAT_STUCCOCREAM, 2700.0, D));
  }
  float open = 1.0 - ground - house;
  return open > 0.0 ? color + open * skyRadiance(dir, D, cone.y > 0.1 ? 2 : 3) : color;
}

// Mirror image. I_nu/nu^3 is conserved along the whole path, so the reflected
// light is that of the surroundings with the two shifts multiplied.
vec3 reflection(Surface s) {
  vec4 k = vec4(-reflect(-gView.toEye, s.normal), 1.0);
  if (uScatter) k = boost(k, -gView.beta);
  vec3 dir = -k.xyz / k.w;
  // Derivatives must be taken before branching.
  vec2 cone = vec2(0.5 * widest(gView.event.xyz), 0.002 + 0.7 * s.roughness + 0.5 * widest(dir));
  if (uReflections <= 0.0 || s.f0 <= 0.0 || (s.roughness > 0.6 && !s.metal)) return vec3(0.0);

  float nv = clamp(dot(s.normal, gView.toEye), 0.0, 1.0);  // above 1, pow() would be undefined
  float f = s.metal ? 0.62 : s.f0 + (max(1.0 - s.roughness, s.f0) - s.f0) * pow(1.0 - nv, 5.0);
  float open = mix(1.0, min(2.0 * s.sky, 1.0), 0.4 + 0.6 * s.roughness);
  return uReflections * f * open * surroundings(gView.event.xyz + uCamPos, dir, gView.D / k.w, cone);
}

vec3 illuminate(Surface s) {
  vec3 world = gView.event.xyz + uCamPos;
  vec4 kSun = vec4(-uSunDir, 1.0);
  s.alpha2 = glossWidth(s);
  if (s.translucency == 0.0) s.normal = visibleNormal(s);  // leaves may face away
  if (s.sky > 0.0 && uSkyStrength > 0.0) s.sky *= tramCover();
  vec3 color = ambientLight(s) + lampLight(s) + reflection(s);
  float lit = uSunStrength > 0.0 ? staticShadow(world + 0.15 * s.facing + 0.06 * uSunDir) : 0.0;
  if (lit > 0.0) lit *= tramShadow(kSun);
  if (lit > 0.0) color += lit * beam(s, kSun, uSunT, uSunStrength);
  return color;
}

// Haze at rest in the world: the optical depth is invariant, and it scatters
// the same light as the sky near the horizon.
vec3 throughHaze(vec3 color) {
  if (uHaze <= 0.0) return color;
  vec3 path = gView.event.xyz;
  float clear = exp(-uHaze * length(path));
  float Dworld = 1.0 / seenPhoton(normalize(uViewMode == VIEW_GALILEAN ? path : boost(gView.event, uBeta).xyz)).w;
  vec3 dir = normalize(vec3(path.x, 0.02 * length(path), path.z));
  return color * clear + (1.0 - clear) * clearSky(dir, Dworld);
}
