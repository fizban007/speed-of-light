// Screenshots of reproducible views; see applyUrl() in src/main.ts for the parameters.
//   npm run shot -- run='z=100&beta=0.8' night='night&t=12'   ->  shots/run.png, shots/night.png
// SIZE=640x360 overrides the default 1280x720.
import { mkdirSync } from 'node:fs';
import { withPage } from './browser.mjs';

const views = process.argv.slice(2).map((arg) => {
  const at = arg.indexOf('=');
  return [arg.slice(0, at), arg.slice(at + 1)];
});
if (!views.length) {
  console.error("usage: npm run shot -- name='z=100&beta=0.8' ...");
  process.exit(1);
}

const [width, height] = (process.env.SIZE ?? '1280x720').split('x').map(Number);
mkdirSync('shots', { recursive: true });
await withPage(async ({ page, open }) => {
  for (const [name, query] of views) {
    await open(`${query}&freeze&hud=0`);
    await page.screenshot({ path: `shots/${name}.png` });
    console.log(`shots/${name}.png`);
  }
}, { width, height });
