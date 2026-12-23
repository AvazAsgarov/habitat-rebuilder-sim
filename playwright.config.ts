import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: 'tests/e2e',
  timeout: process.env.CI ? 180_000 : 60_000,
  retries: process.env.CI ? 1 : 0,
  fullyParallel: true,
  workers: process.env.CI ? 1 : 3,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: 'http://localhost:4173',
    actionTimeout: process.env.CI ? 60_000 : 10_000,
    // GitHub's machines have no graphics card: every pixel is drawn by the processor.
    viewport: process.env.CI ? { width: 640, height: 360 } : { width: 1280, height: 720 },
    // Locally the installed Chrome; on GitHub the Chromium that Playwright downloads.
    channel: process.env.CI ? undefined : 'chrome',
    launchOptions: { args: ['--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] },
  },
  webServer: {
    command: 'npm run build && npm run preview -- --port 4173 --strictPort',
    url: 'http://localhost:4173',
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});
