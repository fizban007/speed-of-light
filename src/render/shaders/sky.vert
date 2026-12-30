out vec3 vDir;  // player-frame view direction
void main() {
  gl_Position = vec4(position.xy, 1.0, 1.0);  // on the far plane, behind everything
  vec3 v = vec3(position.x / projectionMatrix[0][0], position.y / projectionMatrix[1][1], -1.0);
  vDir = transpose(mat3(viewMatrix)) * v;
}
