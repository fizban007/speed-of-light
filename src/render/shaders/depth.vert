out vec2 vUv;
void main() {
#ifdef LEAVES
  vUv = uv;
#endif
  gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0);
}
