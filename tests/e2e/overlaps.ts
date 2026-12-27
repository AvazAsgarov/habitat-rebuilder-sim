/** Finds plates of the match display that lie on each other or reach out of the window. */
import type { Page } from '@playwright/test';

const PLATES = [
  '.match :is(.scoreboard, .plate, .message, .banner, .card, .bot-line)',
  '.speed-line',
].join();

/**
 * All pairs, measured at one moment. What has to stand there at that moment is named by `also`: a
 * card comes from the side and leaves by itself.
 */
export const overlaps = (page: Page, also = '.match'): Promise<readonly string[]> =>
  page.evaluate(
    ([selector, wanted]) => {
      const it = document.querySelector(wanted);
      if (!it?.checkVisibility() || it.getAnimations().length) return [`no ${wanted} at rest`];
      const plates = [...document.querySelectorAll(selector)]
        .filter((plate) =>
          plate.checkVisibility({ opacityProperty: true, visibilityProperty: true }),
        )
        .map((plate) => ({ name: plate.className, box: plate.getBoundingClientRect() }));
      const outside = plates
        .filter(({ box }) => box.top < -1 || box.bottom > innerHeight + 1 || box.left < -1)
        .map(({ name }) => `${name} and the edge of the window`);
      const pairs = plates.flatMap(({ name, box }, i) =>
        plates.slice(i + 1).flatMap((other) => {
          const wide = Math.min(box.right, other.box.right) - Math.max(box.left, other.box.left);
          const high = Math.min(box.bottom, other.box.bottom) - Math.max(box.top, other.box.top);
          if (wide <= 1 || high <= 1) return [];
          return [`${name} and ${other.name}: ${Math.round(wide)} x ${Math.round(high)}`];
        }),
      );
      return [...outside, ...pairs];
    },
    [PLATES, also] as const,
  );
