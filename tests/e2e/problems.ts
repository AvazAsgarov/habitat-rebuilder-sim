import { expect, test as base } from '@playwright/test';

/** Every test fails when the browser reports an error, unless it empties the list. */
export const test = base.extend<{ problems: string[] }>({
  problems: [
    async ({ page }, use) => {
      const problems: string[] = [];
      if (process.env.CI) {
        await page.addInitScript(() => {
          const settings = JSON.stringify({ version: 1, data: { quality: 'fast' } });
          if (!localStorage.getItem('habitat-rebuilder:settings')) {
            localStorage.setItem('habitat-rebuilder:settings', settings);
          }
        });
      }
      page.on('pageerror', (error) => problems.push(error.message));
      page.on('console', (message) => message.type() === 'error' && problems.push(message.text()));
      await use(problems);
      expect(problems, 'errors in the browser console').toEqual([]);
    },
    { auto: true },
  ],
});
export { expect };
