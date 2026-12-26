/** Everything the drill says. */
import type { PieceState } from '../../sim/types';
import type { Room } from './room';

/** What to do now. The key follows a colon. */
export const TASK = {
  begin: 'Build a tree beside the other one.',
  down: 'The same room on all sides? Go down:',
  open: 'Let go:',
  opening: 'Wait. The hand opens.',
  leave: 'Take the hand away:',
  next: 'Set the next piece on top.',
} as const;

/** A cone is in the hand, over a tree that still needs so many blocks. */
export const tooEarly = (blocks: number): string =>
  blocks > 1 ? 'Not yet. Two blocks come first.' : 'Not yet. A second block comes first.';

/** What to change next time, by the side with the least room. */
export const LEAST_ROOM: Readonly<Record<Room['to'], string>> = {
  tree: 'Least room: to the other tree. Aim a little away from it.',
  left: 'Least room: to the left wall. Aim a little closer to the tree.',
  right: 'Least room: to the right wall. Aim a little closer to the tree.',
  front: 'Least room: to the front wall. Drive a little farther in.',
  back: 'Least room: to the back wall. Stop a little earlier.',
};

const high = (height: number): string => `You let go ${Math.round(100 * height)} cm up.`;

/** `height` is the way that the hand still had to go down, in metres. */
export const goDownFirst = (height: number): string => `${high(height)} Go all the way down first.`;
export const letGo = (height: number, what: string): string => `${high(height)} ${what}`;

export const touches = ({ kind }: PieceState, to: Room['to']): string =>
  `A ${kind} touches ${to === 'tree' ? 'the other tree' : `the ${to} wall`}: 20 points lost in a match.`;

export const TREE_FELL = 'You knocked over the other tree.';
export const fell = ({ kind }: PieceState): string => `The ${kind} fell over in the container.`;
export const misplaced = ({ kind }: PieceState): string =>
  kind === 'cone' ? 'A cone goes on top of two blocks.' : 'The block does not stand in the tree.';
export const unfinished = (placed: number, all: number): string =>
  `Not finished: ${placed} of ${all} pieces in place.`;
