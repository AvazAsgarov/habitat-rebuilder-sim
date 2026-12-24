/** Decides what is worth doing in the time that is left. */
import type { PieceKind } from '../../spec/pieces';
import { RULES } from '../../spec/rules';
import { stackOf, type Job } from './jobs';
import { canAdd, TREE, WORTH, type Stack } from './stacks';

export interface Situation {
  /** What can be built with what is in the hand. */
  readonly jobs: readonly Job[];
  readonly load: Stack;
  /** All pieces on the floor that can be taken. */
  readonly supply: readonly PieceKind[];
  /** Those that lie on the own side. */
  readonly loose: readonly PieceKind[];
  /** Pieces there that have fallen over: no hand can take them. */
  readonly fallen: number;
  readonly capacity: number;
  readonly canTopOut: boolean;
  readonly timeLeft: number;
  /** Seconds that fetching a piece and delivering a load have taken lately. */
  readonly fetching: number;
  readonly delivering: number;
  /** The same for pushing a fallen piece away. */
  readonly sweeping: number;
}

export type Plan =
  | { readonly do: 'build'; readonly job: Job }
  /** Takes a loose piece away from the own side. */
  | { readonly do: 'clean'; readonly kind: PieceKind }
  /** Pushes a fallen piece back into the nursery. */
  | { readonly do: 'sweep' }
  /** Sets the load down in the nursery, because it fits nowhere. */
  | { readonly do: 'put back' }
  | { readonly do: 'rest' };

const LOOSE_COSTS = -RULES['P-LOOSE'].points;
/** With so many loose pieces a push is enough for the fourth one, which costs 300 points. */
export const MANY = 2;
/** It may also start something that needs a little luck: a load that comes too late costs nothing. */
const LUCK = 0.5;

interface Option {
  readonly job: Job;
  readonly seconds: number;
  /** Points for each second. */
  readonly worth: number;
  /** Loose pieces that it uses. */
  readonly uses: number;
}

/** The kind that comes into the hand next. */
export const nextKind = (job: Job, load: Stack): PieceKind => missingFor(job, load).at(-1)!;

const count = (stack: readonly PieceKind[], kind: PieceKind): number =>
  stack.filter((other) => other === kind).length;

/** What still has to be taken for a job, from the bottom up. */
function missingFor(job: Job, load: Stack): Stack {
  const stack = stackOf(job);
  return stack.slice(0, stack.length - load.length);
}

const isThere = (wanted: Stack, supply: readonly PieceKind[]): boolean =>
  wanted.every((kind) => count(wanted, kind) <= count(supply, kind));

function optionFor(job: Job, situation: Situation): Option {
  const { load, supply, loose, capacity, canTopOut, timeLeft, fetching, delivering } = situation;
  const missing = missingFor(job, load);
  const seconds = missing.length * fetching + delivering;
  const uses =
    Math.min(count(missing, 'block'), count(loose, 'block')) +
    Math.min(count(missing, 'cone'), count(loose, 'cone'));
  const rest = TREE.slice(job.to);
  const finishing = rest.length * fetching + Math.ceil(rest.length / capacity) * delivering;
  const canFinish =
    seconds + finishing <= timeLeft &&
    isThere([...missing, ...rest], supply) &&
    (canTopOut || rest.join() !== 'cone');
  // The first pieces earn little, but without them there is no tree.
  const share = canFinish ? (WORTH.at(-1)! * (job.to - job.from)) / TREE.length : 0;
  const points = Math.max(WORTH[job.to]! - WORTH[job.from]!, share) + uses * LOOSE_COSTS;
  return { job, seconds, uses, worth: points / seconds };
}

const best = (options: readonly Option[]): Option | undefined =>
  options.reduce<Option | undefined>(
    (top, option) => (!top || option.worth > top.worth ? option : top),
    undefined,
  );

export function decide(situation: Situation): Plan {
  const { load, loose, fallen, capacity, timeLeft, fetching, delivering, sweeping } = situation;
  const jobs = situation.jobs.filter((job) => isThere(missingFor(job, load), situation.supply));
  const options = jobs
    .map((job) => optionFor(job, situation))
    // With the same worth, the higher stack is closer to its tree.
    .sort((a, b) => b.job.from - a.job.from);
  const possible = options.filter(({ seconds }) => seconds <= timeLeft);
  const choice = best(possible);

  if (fallen > 0) {
    const isTime = timeLeft < fallen * sweeping + (choice?.seconds ?? 0);
    if ((isTime || loose.length + fallen >= MANY) && timeLeft > sweeping) return { do: 'sweep' };
  }
  const kind = loose.includes('cone') && canAdd(load, 'cone', capacity) ? 'cone' : 'block';
  if (loose.includes(kind) && canAdd(load, kind, capacity)) {
    const others = loose.length - (choice?.uses ?? 0);
    const trips = Math.ceil(others / capacity) - 1;
    const cleaning = others * fetching + trips * delivering;
    const isTime = others > 0 && timeLeft < cleaning + (choice?.seconds ?? 0);
    if (isTime && timeLeft > LUCK * fetching) return { do: 'clean', kind };
    if (load.length === 0 && loose.length >= MANY && !choice?.uses) {
      const useful = best(possible.filter(({ uses }) => uses > 0));
      return useful ? { do: 'build', job: useful.job } : { do: 'clean', kind };
    }
  }
  if (choice) return { do: 'build', job: choice.job };
  if (jobs.length === 0 && load.length > 0 && timeLeft > delivering + fetching) {
    return { do: 'put back' };
  }
  if (fallen > 0 && timeLeft > sweeping) return { do: 'sweep' };
  const [quickest] = options.sort((a, b) => a.seconds - b.seconds);
  if (quickest && timeLeft > LUCK * quickest.seconds) return { do: 'build', job: quickest.job };
  return { do: 'rest' };
}
