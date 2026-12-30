// Checks rendered HDR pixels, i.e. the shaders, against the unit-tested CPU physics.
// The checks themselves run in the page, in render-checks.ts:
//  1. Apparent position and radiance of glowing markers match lorentz.ts and spectrum.ts.
//  2. Lorentz invariance: describing the same lamp, sun, surface and observer from
//     another frame must give the same picture. This exercises the scattering code
//     without repeating its formulas.
//  3. The brightest pixel of a small lamp stays about as bright as it moves by fractions of a pixel.
//  4. The town seen exactly level has no pixels of absurd brightness.
import { withPage } from './browser.mjs';

await withPage(
  async ({ page, open }) => {
    await open('freeze&night&hud=0');
    const rows = await page.evaluate(async () => (await import('/scripts/render-checks.ts')).runChecks());
    await open('freeze&hud=0');
    rows.push(...(await page.evaluate(async () => (await import('/scripts/render-checks.ts')).checkLevelView())));
    let failed = 0;
    for (const { name, error, limit, unit } of rows) {
      const ok = error <= limit;
      if (!ok) failed++;
      console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}: ${error.toPrecision(2)} ${unit} (limit ${limit})`);
    }
    if (failed || !rows.length) process.exitCode = 1;
  },
  { width: 320, height: 240 },
);
