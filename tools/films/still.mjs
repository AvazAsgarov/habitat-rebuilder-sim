/**
 * Draws the still pictures that the page shows until the field is there, one for each side.
 * Usage: node tools/films/still.mjs
 */
import { writeFileSync } from 'node:fs';
import { chromium } from '@playwright/test';
import { createServer } from 'vite';

const server = await createServer({
  logLevel: 'error',
  server: { port: Number(process.env.PORT ?? 4185), strictPort: true, hmr: false, watch: null },
  cacheDir: process.env.VITE_CACHE,
});
await server.listen();
const browser = await chromium.launch({
  channel: 'chrome',
  args: ['--ignore-gpu-blocklist', '--use-angle=d3d11', '--force-color-profile=srgb'],
});
try {
  const page = await browser.newPage();
  page.on('pageerror', (error) => console.error('PAGE', error.message));
  await page.goto(`${server.resolvedUrls.local[0]}tools/films/still/`);
  await page.waitForFunction(() => document.title === 'ready');
  for (const team of ['blue', 'red']) {
    const picture = Buffer.from(await page.evaluate((side) => window.draw(side), team), 'base64');
    writeFileSync(`src/ui/styles/field-${team}.webp`, picture);
    console.log(`field-${team}.webp: ${(picture.length / 1000).toFixed(1)} kB`);
  }
} finally {
  await browser.close();
  await server.close();
}
