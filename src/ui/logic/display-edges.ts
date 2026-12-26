/** What the match display hides of the picture, and where its news stand in the view from above. */
import type { Edges } from '../../render/types';

/** All in pixels. */
export interface DisplaySize {
  readonly width: number;
  readonly height: number;
  /** Lower edge of the scoreboard. */
  readonly board: number;
  /** Upper edge of the keys. */
  readonly keys: number;
  /** Right edge of the counters, and of the news below them. */
  readonly counters: number;
  /** Left edge of the penalty cards. */
  readonly cards: number;
  /** Height of the banner below the scoreboard. */
  readonly banner: number;
  /** Height of the hint above the keys. */
  readonly hint: number;
}

/** For the cameras that follow the robot. A banner comes and goes, a hint stays for longer. */
export const edgesBehind = ({
  height,
  board,
  keys,
  hint,
}: Pick<DisplaySize, 'height' | 'board' | 'keys' | 'hint'>): Edges => ({
  top: board / height,
  bottom: 1 - (keys - hint) / height,
  left: 0,
  right: 0,
});

/**
 * From above, the containers and the Starting Plots lie at the edges of the picture. The news stand
 * beside the field, or above and below it where the window is too narrow, whichever leaves more
 * room.
 */
export function edgesFromAbove(size: DisplaySize): { isBeside: boolean; edges: Edges } {
  const { width, board, keys, counters, cards, banner, hint } = size;
  const beside = Math.min(keys - board, cards - counters);
  const between = Math.min(keys - hint - board - banner, width);
  const isBeside = beside >= between;
  if (isBeside) {
    const { top, bottom } = edgesBehind({ ...size, hint: 0 });
    return { isBeside, edges: { top, bottom, left: counters / width, right: 1 - cards / width } };
  }
  // The cards get what the field does not need.
  const right = Math.min(width - cards, width - between) / width;
  const { top, bottom } = edgesBehind({ ...size, board: board + banner });
  return { isBeside, edges: { top, bottom, left: 0, right } };
}
