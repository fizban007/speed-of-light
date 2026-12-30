// GPU time per frame for a few demanding views, at SIZE (default 1920x1080).
import { withPage } from './browser.mjs';

const VIEWS = {
  'day, street': 'z=100&t=3',
  'day, 0.8c': 'z=100&t=3&beta=0.8',
  'night, street': 'night&z=100&t=3',
  'night, square': 'night&z=25&yaw=-30&t=9.3',
};
const [width, height] = (process.env.SIZE ?? '1920x1080').split('x').map(Number);

await withPage(async ({ page, open }) => {
  for (const [name, query] of Object.entries(VIEWS)) {
    await open(`${query}&freeze&hud=0`);
    const result = await page.evaluate(() => {
      const { player, view, settings } = window.game;
      const gl = view.renderer.getContext();
      // Reading a pixel back waits for the GPU to finish the frame.
      const frame = () => {
        const start = performance.now();
        view.render(player, settings, 10, 0.016);
        gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
        return performance.now() - start;
      };
      for (let i = 0; i < 10; i++) frame();
      const times = Array.from({ length: 60 }, frame).sort((a, b) => a - b);
      const debug = gl.getExtension('WEBGL_debug_renderer_info');
      return { gpu: gl.getParameter(debug.UNMASKED_RENDERER_WEBGL), median: times[30], p95: times[57] };
    });
    if (name === Object.keys(VIEWS)[0]) console.log(`${result.gpu}, ${width}x${height}`);
    console.log(`${name.padEnd(16)} ${result.median.toFixed(1)} ms median, ${result.p95.toFixed(1)} ms p95`);
  }
}, { width, height });
