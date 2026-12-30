import { CanvasTexture, LinearMipmapLinearFilter } from 'three';
import { SIGN_TEXTS } from '../world/layout';

export const SIGN_ROWS = SIGN_TEXTS.length;

/** White-on-black text masks, one row per sign; the shader maps them onto two materials. */
export function signTexture() {
  const [width, row] = [1024, 168];
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = row * SIGN_ROWS;
  const g = canvas.getContext('2d')!;
  g.fillStyle = '#000';
  g.fillRect(0, 0, width, canvas.height);
  g.fillStyle = '#fff';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  SIGN_TEXTS.forEach((text, i) => {
    let size = 110;
    do g.font = `700 ${size}px system-ui, sans-serif`;
    while (g.measureText(text).width > width * 0.94 && size-- > 20);
    g.fillText(text, width / 2, row * (i + 0.5));
  });
  const texture = new CanvasTexture(canvas);
  texture.minFilter = LinearMipmapLinearFilter;
  texture.anisotropy = 8;
  return texture;
}
