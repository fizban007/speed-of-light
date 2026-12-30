// Dev server plus headless Chromium, shared by the scripts here.
import { existsSync } from 'node:fs';
import puppeteer from 'puppeteer-core';
import { createServer } from 'vite';

const CANDIDATES = [
  process.env.CHROME,
  '/usr/bin/chromium',
  '/usr/bin/google-chrome-stable',
  '/usr/bin/google-chrome',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
];

export async function withPage(run, { width = 1280, height = 720 } = {}) {
  const executablePath = CANDIDATES.find((p) => p && existsSync(p));
  if (!executablePath) throw new Error('No Chrome or Chromium found; set CHROME=/path/to/chrome');

  const server = await createServer({ server: { port: 0 }, logLevel: 'error' });
  await server.listen();
  const browser = await puppeteer.launch({
    executablePath,
    // EGL without a display server reaches the real GPU; a virtual X display would give software rendering.
    args: ['--no-sandbox', '--ignore-gpu-blocklist', '--enable-gpu', '--ozone-platform=headless', '--use-angle=gl-egl', '--enable-unsafe-swiftshader'],
    env: { ...process.env, DISPLAY: undefined, WAYLAND_DISPLAY: undefined, LD_LIBRARY_PATH: undefined },
    defaultViewport: { width, height },
  });
  try {
    const page = await browser.newPage();
    const problems = [];
    page.on('console', (m) => {
      if (['error', 'warn'].includes(m.type()) && !m.text().includes('GPU stall due to ReadPixels')) problems.push(m.text());
    });
    page.on('pageerror', (e) => problems.push(String(e)));
    const open = async (query) => {
      await page.goto(`${server.resolvedUrls.local[0]}?${query}`);
      await page.waitForFunction(() => !document.querySelector('#loading'), { timeout: 30_000, polling: 50 });
      // A few frames, so shaders are compiled and exposure has settled.
      await page.evaluate(async () => {
        for (let i = 0; i < 4; i++) await new Promise(requestAnimationFrame);
      });
    };
    await run({ page, open, problems });
    if (problems.length) {
      console.error([...new Set(problems)].join('\n'));
      process.exitCode = 1;
    }
  } finally {
    await browser.close();
    await server.close();
  }
}
