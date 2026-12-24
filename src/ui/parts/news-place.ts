/**
 * Tells the camera what the match display hides, and moves the news out of the way of the view from
 * above: there the containers lie right below the scoreboard.
 */
import type { Edges } from '../../render/types';
import { edgesBehind, edgesFromAbove, type DisplaySize } from '../logic/display-edges';
import { onChange } from './dom';

/** Banner and hint with the gap between them, in the size of the text. */
const NEWS = 3.2;

export interface DisplayParts {
  readonly display: HTMLElement;
  readonly left: HTMLElement;
  readonly counters: HTMLElement;
  /** Where the hint belongs, below the board. */
  readonly line: HTMLElement;
  readonly board: HTMLElement;
  readonly banner: HTMLElement;
  readonly hint: HTMLElement;
  /** The cards or the penalty list, whichever is there. Both are as wide. */
  readonly cards: () => HTMLElement;
  readonly keys: HTMLElement;
}

export function placeNews(parts: DisplayParts, report: (edges: Edges) => void) {
  const { display, left, counters, line, board, banner, hint, cards, keys } = parts;
  let isAbove = false;

  const putBeside = onChange((isBeside: boolean) => {
    display.classList.toggle('has-news-beside', isBeside);
    if (isBeside) return left.append(banner, hint);
    board.append(banner);
    line.append(hint);
  });

  const measure = (): void => {
    const { width, height } = display.getBoundingClientRect();
    if (width === 0) return;
    const size: DisplaySize = {
      width,
      height,
      board: board.getBoundingClientRect().bottom,
      keys: keys.getBoundingClientRect().top,
      counters: counters.getBoundingClientRect().right,
      cards: cards().getBoundingClientRect().left,
      news: NEWS * parseFloat(getComputedStyle(document.documentElement).fontSize),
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
