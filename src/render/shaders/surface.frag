in vec4 vEvent;
in vec3 vPlayer;
in vec3 vLocal;
in vec3 vNormal;
in vec2 vUv;
in float vSky;
flat in vec4 vSpectra;
flat in vec4 vRelief;
flat in vec3 vExtra;
#ifdef WIRE
in float vCover;
#endif
layout(location = 0) out vec4 outColor;

uniform vec3 uObjPos;
uniform vec3 uObjBeta;
uniform vec2 uClipZ;      // world z range in which this object exists
uniform float uObjClock;  // object proper time in s, at the camera's world time
uniform float uC;         // m/s
uniform sampler2D uSigns;

float hand(vec2 p, float turns, float len, float width) {
  float a = 6.2831853 * turns;
  float along = dot(p, vec2(sin(a), cos(a)));
  float across = abs(dot(p, vec2(cos(a), -sin(a))));
  return below(across, width * (1.15 - 0.6 * along / len)) * below(abs(along - 0.42 * len), 0.58 * len);
}

float clockInk(vec2 p) {
  // The reading is the clock's proper time at the event we see.
  float t = uObjClock + boost(vec4(vEvent.xyz - uObjPos, vEvent.w), uObjBeta).w / uC;
  float r = length(p);
  float turn = atan(p.x, p.y) / 6.2831853;
  float major = below(abs(fract(turn * 10.0 + 0.5) - 0.5), 0.05) * below(abs(r - 0.80), 0.10);
  float minor = below(abs(fract(turn * 50.0 + 0.5) - 0.5), 0.12) * below(abs(r - 0.86), 0.04);
  float ring = below(abs(r - 0.925), 0.008);
  float hands = max(hand(p, t / 10.0, 0.78, 0.035), hand(p, t / 100.0, 0.5, 0.055));
  return max(max(max(major, minor), ring), max(hands, below(r, 0.06)));
}

// The room behind a pane, by following the line of sight in the building's (or
// tram's) rest frame. uv is in metres from the room's lower left corner.
vec3 room(vec2 uv, vec3 n, float seed, inout float glowing) {
  bool tram = seed < 0.0;
  vec3 size = tram ? vec3(1e3, 2.45, 2.3) : vec3(3.2, 3.2, 4.0);
  if (!tram) uv.x = mod(uv.x, 3.2);
  vec3 across = cross(vec3(0.0, 1.0, 0.0), n);
  vec3 d = -vec3(dot(gView.toEye, across), gView.toEye.y, -dot(gView.toEye, n));
  d.z = max(d.z, 1e-3);
  // Distances to the walls, floor and ceiling. They must not come out negative, or the
  // point lies in front of the pane, where the daylight below grows without limit: hence
  // no signed division, which fails for a level line of sight, and no uv beyond the walls.
  vec2 side = max(mix(uv, size.xy - uv, step(0.0, d.xy)), 0.0) / max(abs(d.xy), 1e-5);
  float back = size.z / d.z;
  float t = min(min(side.x, side.y), back);
  vec3 p = vec3(uv, 0.0) + d * t;
  float seats = stripes(p.x * 1.1, 0.8);  // out here because derivatives are undefined inside a branch

  float r1 = hash(vec2(seed, 1.7));
  float r2 = hash(vec2(seed, 9.2));
  bool lit = uNight ? (tram || r1 < 0.5) : false;
  float lampT = tram ? 4300.0 : mix(2500.0, 3300.0, r2);

  int mat = MAT_STUCCOCREAM;
  float tone = 0.8;
  if (t == side.y) {
    mat = d.y < 0.0 ? MAT_WOOD : MAT_WHITEPAINT;
  } else if (t == back) {
    if (r2 < 0.35) mat = MAT_STUCCOSAGE; else if (r2 > 0.7) mat = MAT_STUCCOROSE;
    // A picture, a cupboard
    if (!tram && abs(p.x - 0.8 - 1.2 * r1) < 0.35 && abs(p.y - 1.75) < 0.28) { mat = MAT_BLUEPAINT; tone = 0.6; }
    if (!tram && abs(p.x - 2.4 + 0.8 * r1) < 0.5 && p.y < 1.9) { mat = MAT_WOOD; tone = 0.5; }
    if (tram && p.y < 1.25) { mat = MAT_REDPAINT; tone = seats; }
  }
  // Curtains hang just inside
  float drawn = tram ? 0.0 : 0.25 + 0.45 * hash(vec2(seed, 4.4));
  vec2 c = uv + d.xy * (0.12 / d.z);
  if (!tram && abs(c.x - 1.6) > 0.62 - 0.4 * drawn && abs(c.x - 1.6) < 0.8 && uv.y > 0.0 && r2 < 0.8 && fract(seed * 0.37) < 0.75) {
    mat = MAT_WHITEPAINT;
    tone = 0.55 + 0.25 * sin(c.x * 60.0 + 2.0 * sin(c.x * 17.0));
    p.z = 0.12;
  }
  vec3 fromLamp = p - vec3(tram ? p.x : 1.6, size.y - 0.35, 0.5 * size.z);
  if (lit) {
    glowing = 1.0;
    float light = (tram ? 0.05 : 0.035) * (0.35 + 1.3 / (0.6 + dot(fromLamp, fromLamp)));
    return tone * light / whiteLuminance(lampT) * observed(mat, lampT, gView.D);
  }
  float daylight = 0.75 * exp(-p.z / 1.3) + 0.05;
  return tone * daylight * min(2.0 * vSky, 1.0) * uSkyStrength * observed(mat, uSkyT, gView.D);
}

// Shares of the pixel filled by glass and by pillars in a row of tram windows. The
// rest is rubber. uv is in metres from the end of the tram and from its floor.
vec2 tramWindows(vec2 uv) {
  vec2 w = max(vec2(length(vec2(dFdx(uv.x), dFdy(uv.x))), length(vec2(dFdx(uv.y), dFdy(uv.y)))), 1e-4);
  float x = (uv.x - WINDOW_START) / WINDOW_PITCH;
  float glass = stripes(x - 0.09 / WINDOW_PITCH, 1.0 - 0.18 / WINDOW_PITCH, w.x / WINDOW_PITCH);
  float pillar = stripes(x + 0.06 / WINDOW_PITCH, 0.12 / WINDOW_PITCH, w.x / WINDOW_PITCH);
  return vec2(glass * within(uv.y, WINDOW_SILL + 0.05, WINDOW_HEAD - 0.05, w.y), pillar);
}

void main() {
#ifdef CLIP_Z
  float worldZ = vEvent.z + uCamPos.z;
  if (worldZ < uClipZ.x || worldZ > uClipZ.y) discard;
#endif

  int pattern = int(vSpectra.z);
  float param = vExtra.z;
  vec2 uv = vUv / vRelief.x;
  vec4 detail = vec4(0.5, 0.5, 0.5, 0.0);
  if (vSpectra.w >= 0.0) detail = texture(uDetail, vec3(uv, vSpectra.w));

  float alpha = 1.0;
#ifdef WIRE
  alpha = vCover;
#endif
#ifdef LEAVES
  // Coverage averages away in the smaller mip levels; put some of it back.
  vec2 texels = fwidth(uv) * float(DETAIL_SIZE);
  float level = max(0.0, log2(max(texels.x, texels.y)));
  alpha = detail.a * (1.0 + 0.3 * level);
  alpha = clamp((alpha - 0.5) / max(fwidth(alpha), 1e-3) + 0.5, 0.0, 1.0);
  if (alpha < 0.05) discard;
  detail.a = 0.0;
#endif

  vec4 k = boost(seenPhoton(normalize(vPlayer)), uObjBeta);
  gView = View(vEvent, uObjBeta, 1.0 / k.w, k.xyz / k.w);

  Surface s;
  s.a = int(vSpectra.x);
  s.b = int(vSpectra.y);
  s.mixB = detail.a;
  s.tone = 2.0 * detail.b;
  s.facing = normalize(vNormal);
  s.normal = s.facing;
  s.roughness = vRelief.z;
  s.f0 = vRelief.w;
  s.metal = vExtra.x > 0.5;
  s.translucency = vExtra.y;
  s.sky = vSky;
  vec2 slope = vRelief.y * (2.0 * detail.xy - 1.0);
#ifdef LEAVES
  s.normal = normalize(s.normal + 0.9 * vec3(slope.x, 0.3 * slope.y, slope.y));
#else
  if (vSpectra.w >= 0.0 && vRelief.y > 0.0) s.normal = applyRelief(s.normal, vLocal, vUv, slope);
#endif

  vec3 light = vec3(0.0);  // radiance not due to scattering here
  if (pattern == PATTERN_WORN) {
    s.mixB = 0.7 * smoothstep(-0.06, -0.24, noise(vLocal.xz * 9.0 + vLocal.y * 5.0) - 0.52 + 0.8 * (detail.b - 0.5) + 0.25 * noise(vLocal.xz * 40.0));
  } else if (pattern == PATTERN_STRIPES) {
    s.mixB = stripes(vUv.x / 0.4, 0.5);
  } else if (pattern == PATTERN_WINDOW || pattern == PATTERN_TRAMWINDOWS) {
    float glowing = 0.0;
    light = room(vUv, s.facing, param, glowing);
    // Old panes are never quite flat.
    vec2 wave = vec2(noise(vLocal.xy * 1.7 + vLocal.z * 1.7 + param), noise(vLocal.yx * 1.3 + vLocal.z * 1.9 - param)) - 0.5;
    s.normal = normalize(s.normal + (param < 0.0 ? 0.0 : 0.012) * (wave.x * cross(vec3(0, 1, 0), s.facing) + vec3(0, wave.y, 0)));
  } else if (pattern == PATTERN_WATER) {
    float t = uObjClock + vEvent.w / uC;
    vec2 p = vLocal.xz * 3.0;
    vec2 wave = vec2(noise(p + vec2(0.0, 1.3 * t)), noise(p.yx + vec2(4.0, -1.1 * t))) + 0.5 * vec2(noise(2.3 * p + t), noise(2.3 * p.yx - t)) - 0.75;
    s.normal = normalize(s.normal + 0.12 * vec3(wave.x, 0.0, wave.y));
  } else if (pattern == PATTERN_CLOCK) {
    s.mixB = clockInk(vUv);
    if (uNight) light = (1.0 - s.mixB) * 0.05 / whiteLuminance(3200.0) * observed(MAT_WHITEPAINT, 3200.0, gView.D);
  } else if (pattern == PATTERN_SIGN) {
    s.mixB = smoothstep(0.35, 0.65, texture(uSigns, vec2(vUv.x, 1.0 - (param + 1.0 - vUv.y) / float(SIGN_ROWS))).r);
  } else if (pattern == PATTERN_GLOW && uNight) {
    light = 2.0 / whiteLuminance(param) * observed(MAT_WHITE, param, gView.D);
  } else if (pattern == PATTERN_BEACON) {
    Lattice b = uLattices[BEACON];
    light = 8.0 * flash(fract((vEvent.w + b.pulsePhase) / b.pulsePeriod)) / whiteLuminance(b.temperature) * observed(MAT_WHITE, b.temperature, gView.D);
  }

  // Before normalizing too: past the outline of a thin sliver, all normals end up alike.
  s.bend = max(widest(vNormal), widest(s.normal));
  vec3 color = illuminate(s) + light;
  if (pattern == PATTERN_TRAMWINDOWS) {
    vec2 share = tramWindows(vUv);
    s.a = s.b;
    s.metal = s.b == MAT_METAL;
    s.f0 = 0.04;
    s.roughness = s.metal ? 0.4 : 0.25;
    const float RUBBER = 0.05;  // about as bright as this much paint
    color = share.x * color + (share.y + RUBBER * (1.0 - share.x - share.y)) * illuminate(s);
  }
  outColor = vec4(clamp(throughHaze(color), 0.0, 6e4), alpha);
}
