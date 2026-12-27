/** The films check themselves for words that are cut off. This tests the check: tools/films/inside.ts. */
import { expect, test } from '@playwright/test';
import { watcher } from '../../tools/films/inside';

/** What the check of the films finds on a page, after a second of the film. */
async function lookAt(page: import('@playwright/test').Page, body: string): Promise<string | null> {
  await page.setContent(`<style>* { margin: 0 } kbd, p { position: absolute }</style>${body}`);
  return page.evaluate(`(() => {
    const cutOff = (${String(watcher)})();
    cutOff(0);
    return cutOff(1);
  })()`);
}

test('finds a key that the picture cuts off, or that lies outside', async ({ page }) => {
  expect(await lookAt(page, '<kbd style="left: -8px">A</kbd>')).toBe('"A" on the left');
  expect(await lookAt(page, '<kbd style="left: 100%">6</kbd>')).toBe('"6" on the right');
  expect(await lookAt(page, '<p style="bottom: -9px">put down</p>')).toBe(
    '"put down" at the bottom',
  );
});

test('asks for room on both sides where a film wants it', async ({ page }) => {
  const strip = (left: string) =>
    `<div data-margin="0.04"><kbd style="left: ${left}">W</kbd></div>`;
  expect(await lookAt(page, strip('3%'))).toBe('"W" on the left');
  expect(await lookAt(page, strip('5%'))).toBeNull();
});

test('leaves out what nobody sees', async ({ page }) => {
  const outside = 'left: -50px';
  expect(await lookAt(page, `<p style="${outside}; opacity: 0">gone</p>`)).toBeNull();
  expect(await lookAt(page, `<p style="${outside}; visibility: hidden">gone</p>`)).toBeNull();
  const closed = 'clip-path: inset(-20% 100% -20% -5%)';
  expect(await lookAt(page, `<p style="${outside}; ${closed}">not laid yet</p>`)).toBeNull();
});
