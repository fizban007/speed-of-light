import { DataArrayTexture, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping } from 'three';
import { LAYERS } from '../world/finishes';

export const DETAIL_SIZE = 1024;

/**
 * Loads the detail maps into one array texture. Each file is a greyscale 2x2
 * mosaic (normal x | normal y / tone | mask), which survives lossy compression
 * better than colour channels do.
 */
export async function loadDetail(): Promise<DataArrayTexture> {
  const n = DETAIL_SIZE;
  const data = new Uint8Array(4 * n * n * LAYERS.length);
  await Promise.all(
    LAYERS.map(async (name, layer) => {
      const response = await fetch(`${import.meta.env.BASE_URL}textures/${name}.webp`);
      if (!response.ok) throw new Error(`Could not load the ${name} texture (HTTP ${response.status})`);
      const image = await createImageBitmap(await response.blob(), { colorSpaceConversion: 'none' });
      const canvas = new OffscreenCanvas(2 * n, 2 * n);
      const g = canvas.getContext('2d', { willReadFrequently: true })!;
      g.drawImage(image, 0, 0);
      const mosaic = new Uint32Array(g.getImageData(0, 0, 2 * n, 2 * n).data.buffer);
      let out = 4 * n * n * layer;
      // Images run from the top down, texture coordinates from the bottom up.
      for (let y = n - 1; y >= 0; y--)
        for (let x = 0, top = y * 2 * n, low = (y + n) * 2 * n; x < n; x++, top++, low++) {
          data[out++] = mosaic[top] & 255;
          data[out++] = mosaic[top + n] & 255;
          data[out++] = mosaic[low] & 255;
          data[out++] = mosaic[low + n] & 255;
        }
    }),
  );
  const texture = new DataArrayTexture(data, n, n, LAYERS.length);
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.magFilter = LinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = 8;
  texture.needsUpdate = true;
  return texture;
}
