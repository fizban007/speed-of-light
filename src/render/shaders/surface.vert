in vec2 aSkin;  // finish, parameter

uniform vec3 uObjPos;   // object origin relative to the camera, at the camera's world time
uniform vec3 uObjBeta;  // object velocity / c
uniform sampler2D uFinishes;
uniform sampler2D uSkyVisibility;  // one texel per vertex

out vec4 vEvent;        // emission event, world axes, relative to the camera
out vec3 vPlayer;       // the same point in the player's frame, as displayed
out vec3 vLocal;        // object rest frame
out vec3 vNormal;
out vec2 vUv;
out float vSky;
flat out vec4 vSpectra;   // a, b, pattern, layer
flat out vec4 vRelief;    // tile, bump, roughness, f0
flat out vec3 vExtra;     // metal, translucency, parameter

#ifdef WIRE
uniform float uPixelSize;  // at unit distance
out float vCover;          // fraction of the drawn width that the wire really fills
#endif

void place(vec3 p) {
  vec3 q = uObjPos + (uViewMode == VIEW_GALILEAN ? p : contract(p, uObjBeta));
  float t = 0.0;
  if (uViewMode == VIEW_SEEN) t = retardedTime(q, uObjBeta);
  if (uViewMode == VIEW_MEASURED) t = dot(uBeta, q) / (1.0 - dot(uBeta, uObjBeta));

  vEvent = vec4(q + uObjBeta * t, t);
  vPlayer = uViewMode == VIEW_GALILEAN ? vEvent.xyz : boost(vEvent, uBeta).xyz;
  gl_Position = projectionMatrix * viewMatrix * vec4(vPlayer, 1.0);
}

void main() {
  place(position);
#ifdef GROUND
  vNormal = vec3(0.0, 1.0, 0.0);
#else
  vNormal = normal;
  vUv = uv;
#ifdef WIRE
  float radius = aSkin.y;
  float drawn = max(radius, 0.75 * uPixelSize * gl_Position.w);
  vCover = radius / drawn;
  place(position + (drawn - radius) * normal);
  vSky = 0.5 + 0.5 * normal.y;  // wires hang in the open
#else
  int width = textureSize(uSkyVisibility, 0).x;
  vSky = texelFetch(uSkyVisibility, ivec2(gl_VertexID % width, gl_VertexID / width), 0).r;
#endif
  int finish = int(aSkin.x);
  vSpectra = texelFetch(uFinishes, ivec2(0, finish), 0);
  vRelief = texelFetch(uFinishes, ivec2(1, finish), 0);
  vExtra = vec3(texelFetch(uFinishes, ivec2(2, finish), 0).xy, aSkin.y);
#endif
  vLocal = position;
}
