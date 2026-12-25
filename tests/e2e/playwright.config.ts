import { defineConfig } from '@playwright/test';

/** Two copies of the project can be tested side by side when each has its own port. */
const PORT = Number(process.env.PORT ?? 4173);

export default defineConfig({
  timeout: process.env.CI ? 180_000 : 60_000,
  // The same things have to happen, but without a graphics card one picture can take a second.
  expect: { timeout: process.env.CI ? 15_000 : 5_000 },
  retries: process.env.CI ? 1 : 0,
  fullyParallel: true,
  workers: process.env.CI ? 1 : 3,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: `http://localhost:${PORT}`,
    actionTimeout: process.env.CI ? 60_000 : 10_000,
    // GitHub's machines have no graphics card: every pixel is drawn by the processor.
    viewport: process.env.CI ? { width: 640, height: 360 } : { width: 1280, height: 720 },
    // Locally the installed Chrome; on GitHub the Chromium that Playwright downloads.
    channel: process.env.CI ? undefined : 'chrome',
    launchOptions: { args: ['--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] },
  },
  webServer: {
    command: `npm run build && npm run preview -- --port ${PORT} --strictPort`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});
