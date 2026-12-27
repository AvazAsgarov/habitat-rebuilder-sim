/**
 * Tells the camera what the match display hides, and moves the news out of the way of the view from
 * above: there the containers lie right below the scoreboard.
 */
import type { Edges } from '../../render/types';
import { edgesBehind, edgesFromAbove, type DisplaySize } from '../logic/display-edges';
import { onChange, remInPixels } from './dom';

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
  readonly cards: HTMLElement;
  /** Where the cards and the penalty list stand. */
  readonly column: HTMLElement;
  readonly keys: HTMLElement;
}

export function placeNews(parts: DisplayParts, report: (edges: Edges) => void) {
  const { display, left, counters, board, banner, hint, cards, column, keys } = parts;
  const overKeys = hint.parentElement!;
  let isAbove = false;

  const putBeside = onChange((isBeside: boolean) => {
    display.classList.toggle('has-news-beside', isBeside);
    if (isBeside) return left.append(banner, hint);
    board.append(banner);
    overKeys.append(hint);
  });

  const putInLine = onChange((isLine: boolean) => {
    if (isLine) overKeys.append(cards);
    else column.prepend(cards);
  });

  const measure = (): void => {
    const { width, height } = display.getBoundingClientRect();
    if (width === 0) return;
    const rem = remInPixels();
    // Not every mode has counters.
    const narrowest = left.getBoundingClientRect().left + NEWS.width * rem;
    const size: DisplaySize = {
      width,
      height,
      board: board.getBoundingClientRect().bottom,
      keys: keys.getBoundingClientRect().top,
      counters: Math.max(narrowest, counters.getBoundingClientRect().right),
      cards: column.getBoundingClientRect().left,
      banner: NEWS.banner * rem,
      hint: NEWS.hint * rem,
    };
    const above = edgesFromAbove(size);
    putBeside(isAbove && above.isBeside);
    putInLine(isAbove && above.isCardLine);
    report(isAbove ? above.edges : edgesBehind(size));
  };

  const watch = new ResizeObserver(measure);
  for (const part of [display, board, counters, keys]) watch.observe(part);

  return onChange((fromAbove: boolean) => {
    isAbove = fromAbove;
    display.classList.toggle('is-from-above', isAbove);
    measure();
  });
}
