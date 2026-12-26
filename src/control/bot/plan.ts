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
  /** Chance that one more gets loose before the next one is away. */
  readonly nextComes: number;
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

/** With an empty hand it may also start something that needs a little luck. */
const LUCK = 0.5;
/** Outside the nursery a piece in the hand costs as much at the end as one on the floor. */
const HELD = -RULES['P-LOOSE'].points;

/** Points that so many loose pieces will cost: each one at the end, and a fourth one at once. */
function costOf(loose: number, nextComes: number): number {
  const risk = nextComes ** Math.max(0, MAX_LOOSE + 1 - loose);
  return -loose * RULES['P-LOOSE'].points - risk * RULES['P-FIELD'].points;
}

/** Points that it costs when the next piece gets loose, and there are so many then. */
export const costOfLoose = (loose: number, nextComes: number): number =>
  costOf(loose, nextComes) - costOf(loose - 1, nextComes);

/**
 * Points that it saves to take one of them away. Once the fourth one is there, its 300 points are
 * gone. But they can be lost again as soon as only three are left, so then it is all or nothing.
 */
export function savedBy(loose: number, nextComes: number): number {
  if (loose <= MAX_LOOSE) return costOfLoose(loose, nextComes);
  const lost = -RULES['P-FIELD'].points;
  return (costOf(loose, nextComes) - lost - costOf(0, nextComes)) / loose;
}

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
  const { jobs, load, loose, nextComes, timeLeft, fetching, delivering } = situation;
  const steps = jobs.map((job) => stepOf(job, situation)).filter((step) => step !== null);
  const isInTime = ({ seconds }: Option): boolean => seconds <= timeLeft;
  if (load.length === 0) {
    const seconds = fetching + delivering;
    if (loose > 0) steps.push({ do: 'tidy', points: savedBy(loose, nextComes), seconds });
    const inTime = steps.filter(isInTime);
    if (inTime.length > 0) return inTime;
    return steps.filter((step) => step.do !== 'tidy' && step.seconds * LUCK < timeLeft);
  }
  // When the next move fails, there is no time for another one. So the load has to go now.
  if (timeLeft < 2 * delivering + fetching) {
    const held = load.length * HELD;
    const inTime = steps.filter(isInTime).map((step) => ({ ...step, points: step.points + held }));
    return [...inTime, { do: 'put back', points: held, seconds: delivering }];
  }
  const putBack: Option = { do: 'put back', points: 1, seconds: delivering + fetching };
  return jobs.length === 0 ? [putBack] : steps.filter(isInTime);
}

/** Points that a second is worth: what the best option brings. */
export const priceOf = (options: readonly Option[]): number =>
  Math.max(...options.map(({ points, seconds }) => points / seconds));

/** Seconds of detour that it would rather drive than do this instead of the best option. */
export const lossBy = ({ points, seconds }: Option, price: number): number =>
  seconds - points / price;
