/** Decides what is worth doing in the time that is left: points on one side, seconds on the other. */
import { MAX_LOOSE, RULES } from '../../spec/rules';
import type { PieceKind } from '../../spec/pieces';
import { stackOf, type Job } from './jobs';
import { TREE, WORTH, type Stack } from './stacks';

export interface Situation {
  /** What can be built with what is in the hand. */
  readonly jobs: readonly Job[];
  /** What is in the hand, from the bottom up. */
  readonly load: Stack;
  /** All pieces on the floor that can go into a stack. */
  readonly supply: readonly PieceKind[];
  /** Pieces that lie on the own side and cost points, fallen ones as well. */
  readonly loose: number;
  readonly capacity: number;
  readonly canTopOut: boolean;
  readonly timeLeft: number;
  /** Seconds that fetching a piece and delivering a load have taken lately. */
  readonly fetching: number;
  readonly delivering: number;
}

export type Deed =
  /** Takes the next piece for a stack. */
  | { readonly do: 'take'; readonly kind: PieceKind }
  | { readonly do: 'set down'; readonly job: Job }
  /** Takes any loose piece, only to get it off the own side. */
  | { readonly do: 'tidy' }
  /** Sets the load down in the nursery, because it fits nowhere. */
  | { readonly do: 'put back' };

/** Something to do next. It is part of a longer job: these are the points and seconds of all of it. */
export type Option = Deed & { readonly points: number; readonly seconds: number };

/** It may also start something that needs a little luck: a load that comes too late costs nothing. */
const LUCK = 0.5;
/** Chance that one more piece gets loose before this one is away. */
const NEXT_COMES = 0.4;

/** Points that a loose piece costs, with so many of them on the own side. The fourth one costs most. */
export function costOfLoose(count: number): number {
  const missing = MAX_LOOSE + 1 - count;
  const risk = missing === 0 || missing === 1 || missing === 2 ? NEXT_COMES ** missing : 0;
  return -RULES['P-LOOSE'].points - risk * RULES['P-FIELD'].points;
}

/** Points that it saves to take one of them away. What the fourth one has cost is gone. */
export const savedBy = (loose: number): number =>
  costOfLoose(loose > MAX_LOOSE ? loose + 1 : loose);

const count = (stack: readonly PieceKind[], kind: PieceKind): number =>
  stack.filter((other) => other === kind).length;

const isThere = (wanted: Stack, supply: readonly PieceKind[]): boolean =>
  wanted.every((kind) => count(wanted, kind) <= count(supply, kind));

/** The next step of a job, or null when a piece for it is missing. */
function stepOf(job: Job, situation: Situation): Option | null {
  const { load, supply, capacity, canTopOut, timeLeft, fetching, delivering } = situation;
  const stack = stackOf(job);
  const missing = stack.slice(0, stack.length - load.length);
  if (!isThere(missing, supply)) return null;
  const seconds = missing.length * fetching + delivering;
  const rest = TREE.slice(job.to);
  const finishing = rest.length * fetching + Math.ceil(rest.length / capacity) * delivering;
  const canFinish =
    seconds + finishing <= timeLeft &&
    isThere([...missing, ...rest], supply) &&
    (canTopOut || rest.join() !== 'cone');
  // The first pieces earn little, but without them there is no tree.
  const share = canFinish ? (WORTH.at(-1)! * stack.length) / TREE.length : 0;
  const points = Math.max(WORTH[job.to]! - WORTH[job.from]!, share);
  // Pieces come into the hand from the top one down.
  const kind = missing.at(-1);
  return { ...(kind ? { do: 'take', kind } : { do: 'set down', job }), points, seconds };
}

/** Everything that makes sense now. */
export function optionsIn(situation: Situation): Option[] {
  const { jobs, load, loose, timeLeft, fetching, delivering } = situation;
  const options = jobs.map((job) => stepOf(job, situation)).filter((step) => step !== null);
  const isEmpty = load.length === 0;
  if (isEmpty && loose > 0) {
    // At the end of the match it just keeps the piece in its hand.
    const seconds = fetching + Math.min(delivering, Math.max(0, timeLeft - fetching));
    options.push({ do: 'tidy', points: savedBy(loose), seconds });
  }
  if (!isEmpty && jobs.length === 0) {
    options.push({ do: 'put back', points: 1, seconds: delivering + fetching });
  }
  const inTime = options.filter(({ seconds }) => seconds <= timeLeft);
  if (inTime.length > 0) return inTime;
  return options.filter((option) => option.do !== 'put back' && option.seconds * LUCK < timeLeft);
}

/** Points that a second is worth: what the best option brings. */
export const priceOf = (options: readonly Option[]): number =>
  Math.max(...options.map(({ points, seconds }) => points / seconds));

/** Seconds of detour that it would rather drive than do this instead of the best option. */
export const lossBy = ({ points, seconds }: Option, price: number): number =>
  seconds - points / price;
