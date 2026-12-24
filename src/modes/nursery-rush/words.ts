/** Everything the drill says. */
import { TREE } from '../../control/bot/stacks';
import type { PieceKind } from '../../spec/pieces';

const it = (pieces: number): string => (pieces === 1 ? 'it' : 'them');

export const take = (kind: PieceKind): string => `Take a ${kind}.`;
export const bring = (pieces: number): string => `Bring ${it(pieces)} over the bumper.`;
export const setDown = (pieces: number): string => `Set ${it(pieces)} down upright.`;
export const PUT_BACK = 'You do not need this one. Put it back.';

const NAMES = ['the first piece', 'the second piece', 'the third piece', 'the way home'] as const;

const gathered = (done: number): string =>
  done < TREE.length ? `${done} of ${TREE.length} pieces` : `all ${TREE.length} pieces`;

/** `steps` are the times when each step was done. */
export function won(steps: readonly number[], rival: number): string {
  const took = steps.map((time, i) => time - (steps[i - 1] ?? 0));
  const longest = took.indexOf(Math.max(...took));
  return `First! The rival had ${gathered(rival)}. Your longest step: ${NAMES[longest]!}, ${took[longest]!.toFixed(1)} s.`;
}

export const lost = (done: number): string =>
  `The rival was first. You had ${gathered(done)}${done < TREE.length ? '' : ', but not at home'}.`;

export const unfinished = (done: number): string =>
  `You had ${gathered(done)}${done < TREE.length ? '' : ', but not at home'}.`;
