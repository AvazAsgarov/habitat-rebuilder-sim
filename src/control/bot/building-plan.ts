/**
 * Keeps a bot to one order of building, so that a student can compare them. A plan only orders what
 * the bot would do anyway: it drives, aims and tidies up in the same way with every plan.
 */
import type { Job } from './jobs';
import { lossBy, optionsIn, priceOf, type Option, type Situation } from './plan';
import { TREE } from './stacks';

export const BUILDING_PLANS = ['tree-by-tree', 'blocks-first', 'nearest-first'] as const;
export type BuildingPlan = (typeof BUILDING_PLANS)[number];

/** The options that belong to the plan. When it leaves none, all of them. */
export function optionsBy(plan: BuildingPlan | undefined, situation: Situation): Option[] {
  if (plan === 'nearest-first') return levelled(optionsIn(situation));
  const wishes =
    plan === 'tree-by-tree' ? begunTrees(situation) : plan ? blocksThenCones(situation) : [];
  for (const jobs of wishes) {
    const options = optionsIn({ ...situation, jobs });
    if (options.some(isBuilding)) return options;
  }
  return optionsIn(situation);
}

const isBuilding = (option: Option): boolean => option.do === 'take' || option.do === 'set down';

/** A tree that has begun comes before every new one, the one that needs least in front. */
function begunTrees({ jobs }: Situation): Job[][] {
  const begun = new Map(
    jobs.filter(({ from }) => from > 0).map(({ place, from }) => [place, from]),
  );
  return [...begun.keys()]
    .sort((a, b) => begun.get(b)! - begun.get(a)!)
    .map((place) => jobs.filter((job) => job.place === place));
}

/**
 * Blocks at every place first. In time it goes over to the cones: a new stack makes sense only if
 * all stacks that stand then can still get their cone.
 */
function blocksThenCones(situation: Situation): Job[][] {
  const { jobs, load, capacity, canTopOut, timeLeft, fetching, delivering } = situation;
  // A hand that does not get high enough for a cone on two blocks brings the second block with it.
  const base = canTopOut ? TREE.length - 1 : TREE.length - 2;
  const secondsFor = (pieces: number): number =>
    pieces * fetching + Math.ceil(pieces / capacity) * delivering;
  const tops = jobs.filter(({ from }) => from === base);
  const waiting = new Set(tops.map(({ place }) => place)).size;
  const forTops = (waiting + 1) * secondsFor(TREE.length - base);
  const blocks = jobs.filter(
    ({ from, to }) =>
      to <= base && (load.length > 0 || secondsFor(base - from) + forTops <= timeLeft),
  );
  return [blocks, tops];
}

/** Every piece that fits is as good as the best one, so only the way to it counts. */
function levelled(options: readonly Option[]): Option[] {
  const price = priceOf(options);
  const takes = options.filter((option) => option.do === 'take');
  const best = takes.reduce<Option | null>(
    (a, b) => (a && lossBy(a, price) <= lossBy(b, price) ? a : b),
    null,
  );
  return options.map((option) =>
    best && option.do === 'take'
      ? { ...option, points: best.points, seconds: best.seconds }
      : option,
  );
}
