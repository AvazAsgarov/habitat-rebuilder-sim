/** The strategy lab with matches that are over at once. */
import type { Page } from '@playwright/test';

export const labEntry = (page: Page) => page.getByRole('button', { name: /^Strategy lab/ });
export const openLab = async (page: Page): Promise<void> => {
  await page.locator('.group', { hasText: 'Think' }).click();
  await labEntry(page).click();
};

/** Every match at once: the plans are 100 points apart, and blocks first has nothing for 2 minutes. */
const MADE_UP = `
  self.onmessage = ({ data }) => {
    if (data.type !== 'play') return;
    const { plan, seed } = data;
    const most = { 'tree-by-tree': 900, 'blocks-first': 800, 'nearest-first': 700 }[plan] + seed;
    const isLate = plan === 'blocks-first';
    const seconds = Array.from({ length: 181 }, (_, at) => {
      const share = isLate ? Math.max(0, at - 120) / 60 : at / 180;
      return { total: Math.round(most * share), trees: Math.floor(6 * share), unfinished: 1, penalties: 0 };
    });
    for (const second of seconds) self.postMessage({ type: 'second', plan, seed, second });
    const result = { score: { total: most, items: [] }, log: [] };
    self.postMessage({ type: 'done', run: { plan, seed, seconds, result } });
  };
`;
/** Call it before the page opens. */
export const makeUpMatches = (page: Page) =>
  page.route(/\/lab-worker[^/]*\.js$/, (route) =>
    route.fulfill({ contentType: 'text/javascript', body: MADE_UP }),
  );
