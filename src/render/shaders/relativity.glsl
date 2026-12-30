// GLSL mirror of src/physics/lorentz.ts. Events are (x, y, z, ct) in metres,
// relative to the camera's current event, in world-frame axes.

#define VIEW_SEEN 0      // on the camera's past light cone: what an eye or camera records
#define VIEW_MEASURED 1  // simultaneous in the player's frame: length contraction, no light delay
#define VIEW_GALILEAN 2  // c -> infinity, for reference

uniform vec3 uBeta;    // player velocity / c
uniform int uViewMode;

vec4 boost(vec4 e, vec3 b) {
  float g = 1.0 / sqrt(1.0 - dot(b, b));
  float bp = dot(b, e.xyz);
  return vec4(e.xyz + (g * g / (1.0 + g) * bp - g * e.w) * b, g * (e.w - bp));
}

vec3 contract(vec3 r, vec3 u) {
  float g = 1.0 / sqrt(1.0 - dot(u, u));
  return r - u * dot(r, u) * g / (1.0 + g);
}

float retardedTime(vec3 q, vec3 u) {
  float a = 1.0 - dot(u, u);
  float qu = dot(q, u);
  return (qu - sqrt(qu * qu + a * dot(q, q))) / a;
}

// World-frame wavevector (k, nu) of light seen arriving from unit direction n
// in the player's frame, normalised to unit observed frequency.
vec4 seenPhoton(vec3 n) { return boost(vec4(-n, 1.0), -uBeta); }
