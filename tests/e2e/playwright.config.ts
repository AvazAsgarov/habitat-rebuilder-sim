import { defineConfig, type PlaywrightTestConfig } from '@playwright/test';

/** Two copies of the project can be tested side by side when each has its own port. */
const PORT = Number(process.env.PORT ?? 4173);

/**
 * Chrome plays every test but one. `PLAY_IN=firefox`, `webkit`, `edge` or `chrome` plays those with
 * `@everywhere` in the title in that browser: the way of a player through the game, with real keys,
 * and one whole match. The others check words and rules, and those come from the same code
 * everywhere.
 */
const { PLAY_IN } = process.env;
const browser = PLAY_IN ?? 'chrome';

type Use = PlaywrightTestConfig['use'];

/** GitHub's machines have no graphics card, and browsers draw without one only when asked to. */
const DRAW_WITHOUT_CARD = ['--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];

const BROWSERS: Record<string, Use> = {
  // Locally the installed Chrome; on GitHub the Chromium that Playwright downloads.
  chrome: {
    channel: process.env.CI ? undefined : 'chrome',
    launchOptions: { args: DRAW_WITHOUT_CARD },
  },
  edge: {
    channel: 'msedge',
    // With the stand-in of Windows the first picture of a match takes longer than a test waits.
    launchOptions: { args: [...DRAW_WITHOUT_CARD, '--use-angle=swiftshader'] },
  },
  firefox: {
    browserName: 'firefox',
    launchOptions: { firefoxUserPrefs: { 'webgl.force-enabled': true } },
  },
  webkit: { browserName: 'webkit' },
};
if (!BROWSERS[browser]) throw new Error(`Nobody knows how to play in "${browser}"`);

export default defineConfig({
  timeout: process.env.CI ? 180_000 : 60_000,
  // The same things have to happen, but without a graphics card one picture can take a second.
  expect: { timeout: process.env.CI ? 15_000 : 5_000 },
  retries: process.env.CI ? 1 : 0,
  fullyParallel: true,
  workers: process.env.CI ? 1 : 3,
  reporter: [
    ['list'],
    ['../groups/browser.ts'],
    ...(process.env.CI ? [['html', { open: 'never' }] as const] : []),
  ],
  use: {
    baseURL: `http://localhost:${PORT}`,
    actionTimeout: process.env.CI ? 60_000 : 10_000,
    // GitHub's machines have no graphics card: every pixel is drawn by the processor.
    viewport: process.env.CI ? { width: 640, height: 360 } : { width: 1280, height: 720 },
    // No test sees a wrong colour, so the report on the browsers has a picture of every test.
    screenshot: PLAY_IN ? 'on' : 'off',
  },
  projects: [
    {
      name: browser,
      use: BROWSERS[browser],
      ...(PLAY_IN ? { grep: /@everywhere/ } : { testIgnore: '**/whole-match.spec.ts' }),
    },
  ],
  webServer: {
    command: `npm run build && npm run preview -- --port ${PORT} --strictPort`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});
