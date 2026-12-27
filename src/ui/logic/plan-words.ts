/** What the strategy lab says: which plan earned the most, why, and how sure that is. */
import type { BuildingPlan } from '../../control/bot';
import { canTopOut } from '../../control/bot/stacks';
import {
  isClearlyAhead,
  type CurvePoint,
  type PlanRun,
  type Standing,
  type Summary,
  type Verdict,
} from '../../modes/lab';
import type { RobotDefinition } from '../../robots/types';
import { MATCH_SECONDS, RULES, type TreeValue } from '../../spec/rules';
import { formatCount, formatPlayed, formatPoints } from './format';

export const PLAN_NAMES: Record<BuildingPlan, string> = {
  'tree-by-tree': 'Tree by tree',
  'blocks-first': 'Blocks first',
  'nearest-first': 'Nearest piece first',
};

const NOTES: Record<BuildingPlan, string> = {
  'tree-by-tree': 'One tree after the other.',
  'blocks-first': 'All blocks, then the cones.',
  'nearest-first': 'The closest piece every time.',
};

/** What the plan means for this robot. */
export const planNote = (plan: BuildingPlan, robot: RobotDefinition): string =>
  plan === 'blocks-first' && !canTopOut(robot) ? 'A block in every place first.' : NOTES[plan];

/** The pieces of one tree from the bottom up. The numbers say which piece came when. */
export type TreeOrder = readonly [number, number, number];

const ORDERS: Record<BuildingPlan, readonly TreeOrder[]> = {
  'tree-by-tree': [
    [1, 2, 3],
    [4, 5, 6],
    [7, 8, 9],
  ],
  'blocks-first': [
    [1, 2, 7],
    [3, 4, 8],
    [5, 6, 9],
  ],
  // One of many: where the pieces lie decides.
  'nearest-first': [
    [1, 4, 6],
    [2, 3, 9],
    [5, 7, 8],
  ],
};
const WITH_LOW_HAND: readonly TreeOrder[] = [
  [1, 4, 5],
  [2, 6, 7],
  [3, 8, 9],
];

/** Three trees as this robot would build them with the plan. */
export const planOrder = (plan: BuildingPlan, robot: RobotDefinition): readonly TreeOrder[] =>
  plan === 'blocks-first' && !canTopOut(robot) ? WITH_LOW_HAND : ORDERS[plan];

/** In the middle of a sentence. */
const said = (plan: BuildingPlan): string => PLAN_NAMES[plan].toLowerCase();

export interface Words {
  readonly title: string;
  readonly detail: string;
}

/** Points that nobody would notice in a match of three minutes. */
const SMALL_GAP = 50;
/** A smaller difference in a match explains nothing. */
const SMALL_REASON = 10;

/** While the bot plays on, the plan in front can still change. */
export function verdictWords(
  { best, others, matches, isEnough }: Verdict,
  isRunning = false,
): Words {
  const name = PLAN_NAMES[best.plan];
  const next = others[0]!;
  const open = others.filter((other) => !other.isClearlyBeaten);
  const clear = others.filter((other) => other.isClearlyBeaten);
  const areLevel = others.every(({ middle }) => middle === best.middle);
  if (!isEnough || isRunning) {
    const won = matches === 1 ? 'the only match' : `${next.beaten} of ${matches} matches`;
    const doubt = isEnough
      ? 'The bot plays on.'
      : matches === 1
        ? 'One match proves little.'
        : 'So few matches can still be luck.';
    // With plans that win in turns, another one would be called ahead after every match.
    const isAhead = others.every(
      ({ beaten, isClearlyBeaten }) => isClearlyBeaten || beaten === matches,
    );
    if (!isAhead) {
      const title = areLevel ? 'All three plans are level so far' : 'Nobody can tell so far';
      return { title, detail: doubt };
    }
    return {
      title: `${name} is ahead so far`,
      detail: `It won ${won}: ${lead(best, next).toLowerCase()} more than ${said(next.plan)}. ${doubt}`,
    };
  }
  if (open.length === 0) {
    return {
      title: `${name} earns the most here`,
      detail: `${lead(best, next)} more than ${said(next.plan)}, ahead in ${next.beaten} of ${matches} matches.`,
    };
  }
  if (areLevel) {
    return {
      title: 'All three plans earn the same here',
      detail: `The match in the middle has ${formatPoints(best.middle)} points with each of them.`,
    };
  }
  const [rival] = open as [Standing];
  const ties = rival.level > 0 ? `, and ${rival.level} ended level` : '';
  const luck = `${name} won ${rival.beaten} of ${matches} matches against ${said(rival.plan)}${ties}. That can be luck.`;
  if (clear.length === 0) {
    return { title: 'Nobody can tell which plan is better here', detail: luck };
  }
  const [last] = clear as [Standing];
  return {
    title: `${name} or ${said(rival.plan)}: nobody can tell`,
    detail: `${luck} ${PLAN_NAMES[last.plan]} has ${lead(best, last).toLowerCase()} less.`,
  };
}

/** To the next ten: nobody can plan more exactly. */
const lead = (best: Standing, other: Standing): string =>
  `About ${10 * Math.round((best.middle - other.middle) / 10)} points`;

/** An average: 7.1 trees. */
const tenths = (number: number): string => String(Math.round(number * 10) / 10);

/**
 * What made most of the difference between the best plan and another one, from what happened in their
 * matches. The table shows the rest.
 */
export function whyWords(
  best: { readonly plan: BuildingPlan; readonly summary: Summary },
  other: { readonly plan: BuildingPlan; readonly summary: Summary },
  treeValue: TreeValue,
): string | null {
  const [own, theirs] = [best.summary, other.summary];
  const blocks = RULES['S-BLOCK1'].points + RULES['S-BLOCK2'].points;
  const [name, rival] = [PLAN_NAMES[best.plan], PLAN_NAMES[other.plan]];
  const lost = Math.round(-theirs.penalties);
  const rule = theirs.worstRule && RULES[theirs.worstRule].title.toLowerCase();
  const reasons = [
    {
      points: (own.trees - theirs.trees) * treeValue,
      text:
        `${name} finished a tree every ${Math.round(MATCH_SECONDS / own.trees)} seconds, ` +
        `${tenths(own.trees)} in a match. ${rival}: ${tenths(theirs.trees)}.`,
    },
    {
      points: (theirs.unfinished - own.unfinished) * blocks,
      text: `${rival} left ${tenths(theirs.unfinished)} stacks without a cone in a match.`,
    },
    {
      points: own.penalties - theirs.penalties,
      text: `${rival} lost ${formatCount(lost, 'point')} to penalties in a match, most for: ${rule}.`,
    },
  ];
  const [most] = reasons.sort((a, b) => b.points - a.points);
  return most!.points >= SMALL_REASON ? most!.text : null;
}

export type Curves = ReadonlyMap<BuildingPlan, readonly CurvePoint[]>;

/**
 * Nobody knows in a real match whether it goes on: robots break, and time runs out. This is the
 * second in which two plans were farthest apart, if that is more than at the end. The curves are one
 * match of each plan, and somewhere two single matches always lie far apart. So all matches decide
 * whether it was more than luck.
 */
export function earlyWords(curves: Curves, runs: readonly PlanRun[]): string | null {
  const plans = [...curves.keys()];
  let widest = { gap: 0, at: 0, ahead: plans[0]!, behind: plans[0]! };
  for (const ahead of plans) {
    for (const behind of plans) {
      curves.get(ahead)!.forEach(({ middle }, at) => {
        const gap = middle - curves.get(behind)![at]!.middle;
        if (gap > widest.gap) widest = { gap, at, ahead, behind };
      });
    }
  }
  const { gap, at, ahead, behind } = widest;
  const points = (plan: BuildingPlan, second: number): number =>
    curves.get(plan)!.at(second)!.middle;
  const gapAtEnd = points(ahead, -1) - points(behind, -1);
  if (gap - gapAtEnd < SMALL_GAP || !isClearlyAhead(runs, plans, { ahead, behind, at })) {
    return null;
  }
  return (
    `After ${formatPlayed(at)} ${said(ahead)} had ${formatPoints(points(ahead, at))} points, ` +
    `${said(behind)} ${formatPoints(points(behind, at))}.`
  );
}
