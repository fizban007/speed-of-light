// One point per receiver, written to its own texel: is direction uDirection open?
uniform sampler2D uDepth;
uniform mat4 uDepthMatrix;
uniform vec3 uDirection;
uniform float uWeight;
uniform float uTwoSided;
uniform ivec2 uSize;
flat out float vLight;

void main() {
  float facing = dot(normal, uDirection);
  facing = max(mix(facing, abs(facing) * 0.5 + 0.25, uTwoSided), 0.0);
  vec3 p = (uDepthMatrix * vec4(position + 0.06 * normal + 0.03 * uDirection, 1.0)).xyz;
  float open = any(lessThan(p, vec3(0.0))) || any(greaterThan(p, vec3(1.0))) ? 1.0 : step(p.z, textureLod(uDepth, p.xy, 0.0).r);
  vLight = uWeight * facing * open;
  vec2 texel = vec2(gl_VertexID % uSize.x, gl_VertexID / uSize.x) + 0.5;
  gl_PointSize = 1.0;
  gl_Position = vec4(texel / vec2(uSize) * 2.0 - 1.0, 0.0, 1.0);
}
