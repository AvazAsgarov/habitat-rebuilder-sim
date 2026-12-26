/**
 * Tells the camera what the match display hides, and moves the news out of the way of the view from
 * above: there the containers lie right below the scoreboard.
 */
import type { Edges } from '../../render/types';
import { edgesBehind, edgesFromAbove, type DisplaySize } from '../logic/display-edges';
import { onChange } from './dom';

/**
 * In the size of the text: the banner below the scoreboard, the hint above the keys, and the
 * narrowest column that both fit in.
 */
const NEWS = { banner: 2.6, hint: 2.9, width: 12.3 } as const;

export interface DisplayParts {
  readonly display: HTMLElement;
  readonly left: HTMLElement;
  readonly counters: HTMLElement;
  readonly board: HTMLElement;
  readonly banner: HTMLElement;
  readonly hint: HTMLElement;
  /** The cards or the penalty list, whichever is there. Both are as wide. */
  readonly cards: () => HTMLElement;
  readonly keys: HTMLElement;
}

export function placeNews(parts: DisplayParts, report: (edges: Edges) => void) {
  const { display, left, counters, board, banner, hint, cards, keys } = parts;
  const overKeys = hint.parentElement!;
  let isAbove = false;

  const putBeside = onChange((isBeside: boolean) => {
    display.classList.toggle('has-news-beside', isBeside);
    if (isBeside) return left.append(banner, hint);
    board.append(banner);
    overKeys.append(hint);
  });

  const measure = (): void => {
    const { width, height } = display.getBoundingClientRect();
    if (width === 0) return;
    const rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
    // Not every mode has counters.
    const column = left.getBoundingClientRect().left + NEWS.width * rem;
    const size: DisplaySize = {
      width,
      height,
      board: board.getBoundingClientRect().bottom,
      keys: keys.getBoundingClientRect().top,
      counters: Math.max(column, counters.getBoundingClientRect().right),
      cards: cards().getBoundingClientRect().left,
      banner: NEWS.banner * rem,
      hint: NEWS.hint * rem,
    };
    const above = edgesFromAbove(size);
    putBeside(isAbove && above.isBeside);
    report(isAbove ? above.edges : edgesBehind(size));
  };

  const watch = new ResizeObserver(measure);
  for (const part of [display, board, counters, keys]) watch.observe(part);

  return onChange((fromAbove: boolean) => {
    isAbove = fromAbove;
    measure();
  });
}
