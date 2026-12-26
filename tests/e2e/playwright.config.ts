import { defineConfig, type PlaywrightTestConfig } from '@playwright/test';

/** Two copies of the project can be tested side by side when each has its own port. */
const PORT = Number(process.env.PORT ?? 4173);

/**
 * Chrome plays every test. `PLAY_IN=firefox`, `webkit` or `edge` plays those with `@everywhere` in
 * the title in another browser: the way of a player through the game, with real keys. The others
 * check words and rules, and those come from the same code everywhere.
 */
const PLAY_IN = process.env.PLAY_IN ?? 'chrome';

type Use = PlaywrightTestConfig['use'];

/** Chrome and Edge refuse to draw without a graphics card unless they are asked to. */
const chromium: Use = {
  browserName: 'chromium',
  launchOptions: { args: ['--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] },
};

const BROWSERS: Record<string, Use> = {
  // Locally the installed Chrome; on GitHub the Chromium that Playwright downloads.
  chrome: { ...chromium, channel: process.env.CI ? undefined : 'chrome' },
  edge: { ...chromium, channel: 'msedge' },
  firefox: { browserName: 'firefox' },
  webkit: { browserName: 'webkit' },
};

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
    // Nobody has seen these browsers play yet, so the report brings a picture of every test.
    screenshot: PLAY_IN === 'chrome' ? 'off' : 'on',
  },
  projects: [
    {
      name: PLAY_IN,
      use: BROWSERS[PLAY_IN],
      grep: PLAY_IN === 'chrome' ? undefined : /@everywhere/,
    },
  ],
  webServer: {
    command: `npm run build && npm run preview -- --port ${PORT} --strictPort`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});
