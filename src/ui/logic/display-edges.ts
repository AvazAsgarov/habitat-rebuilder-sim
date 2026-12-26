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
  /** Height of the banner and the hint below the scoreboard. */
  readonly news: number;
}

/** News come and go. Over the field they may lie, for the cameras that follow the robot do. */
export const edgesBehind = ({
  height,
  board,
  keys,
}: Pick<DisplaySize, 'height' | 'board' | 'keys'>): Edges => ({
  top: board / height,
  bottom: 1 - keys / height,
  left: 0,
  right: 0,
});

/**
 * From above, the containers and the Starting Plots lie at the edges of the picture. The news stand
 * beside the field, or above it where the window is too narrow, whichever leaves more room.
 */
export function edgesFromAbove(size: DisplaySize): { isBeside: boolean; edges: Edges } {
  const { width, height, board, keys, counters, cards, news } = size;
  const beside = Math.min(keys - board, cards - counters);
  const below = Math.min(keys - board - news, width);
  const isBeside = beside >= below;
  const { top, bottom } = edgesBehind(size);
  if (isBeside) {
    return { isBeside, edges: { top, bottom, left: counters / width, right: 1 - cards / width } };
  }
  // The cards get what the field does not need.
  const right = Math.min(width - cards, width - below) / width;
  return { isBeside, edges: { top: (board + news) / height, bottom, left: 0, right } };
}
