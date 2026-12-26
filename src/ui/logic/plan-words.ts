/** What the strategy lab says: which plan earned the most, why, and how sure that is. */
import type { BuildingPlan } from '../../control/bot';
import { canTopOut } from '../../control/bot/stacks';
import type { CurvePoint, Standing, Summary, Verdict } from '../../modes/lab';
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
const MOST_REASONS = 2;

export function verdictWords({ best, others, matches, isEnough }: Verdict): Words {
  const name = PLAN_NAMES[best.plan];
  const next = others[0]!;
  const open = others.filter((other) => !other.isClearlyBeaten);
  const clear = others.filter((other) => other.isClearlyBeaten);
  const areLevel = others.every(({ middle }) => middle === best.middle);
  if (!isEnough) {
    const won = matches === 1 ? 'the only match' : `${next.beaten} of ${matches} matches`;
    const doubt = matches === 1 ? 'One match proves little.' : 'So few matches can still be luck.';
    return {
      title: areLevel ? 'All three plans are level so far' : `${name} is ahead so far`,
      detail:
        next.beaten === matches
          ? `It won ${won}: ${lead(best, next).toLowerCase()} more than ${said(next.plan)}. ${doubt}`
          : doubt,
    };
  }
  if (open.length === 0) {
    return {
      title: `${name} earns the most here`,
      detail: `${lead(best, next)} more than ${said(next.plan)}, and ahead in ${next.beaten} of ${matches} matches.`,
    };
  }
  if (areLevel) {
    return {
      title: 'All three plans earn the same here',
      detail: `The match in the middle has ${formatPoints(best.middle)} points with each of them.`,
    };
  }
  const [rival] = open as [Standing];
  const luck = `${name} was ahead of ${said(rival.plan)} in ${rival.beaten} of ${matches} matches. That can be luck.`;
  if (clear.length === 0) {
    return { title: 'Nobody can tell which plan is better here', detail: luck };
  }
  const [last] = clear as [Standing];
  return {
    title: `${name} or ${said(rival.plan)}: nobody can tell`,
    detail: `${luck} ${PLAN_NAMES[last.plan]} is behind both: ${lead(best, last).toLowerCase()} less.`,
  };
}

/** To the next ten: nobody can plan more exactly. */
const lead = (best: Standing, other: Standing): string =>
  `About ${10 * Math.round((best.middle - other.middle) / 10)} points`;

/** An average: 7.1 trees. */
const tenths = (number: number): string => String(Math.round(number * 10) / 10);

/** Why the best plan had more points than another one, from what happened in their matches. */
export function whyWords(
  best: { readonly plan: BuildingPlan; readonly summary: Summary },
  other: { readonly plan: BuildingPlan; readonly summary: Summary },
  treeValue: TreeValue,
): string[] {
  const [own, theirs] = [best.summary, other.summary];
  const blocks = RULES['S-BLOCK1'].points + RULES['S-BLOCK2'].points;
  const [name, rival] = [PLAN_NAMES[best.plan], PLAN_NAMES[other.plan]];
  const lost = Math.round(-theirs.penalties);
  const rule = theirs.worstRule && RULES[theirs.worstRule].title.toLowerCase();
  const reasons = [
    {
      points: (own.trees - theirs.trees) * treeValue,
      text:
        `${name} finished ${tenths(own.trees)} trees in a match, one every ` +
        `${Math.round(MATCH_SECONDS / own.trees)} seconds. ${rival} finished ${tenths(theirs.trees)}.`,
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
  return reasons
    .filter(({ points }) => points >= SMALL_REASON)
    .sort((a, b) => b.points - a.points)
    .slice(0, MOST_REASONS)
    .map(({ text }) => text);
}

export type Curves = ReadonlyMap<BuildingPlan, readonly CurvePoint[]>;

/**
 * Nobody knows in a real match whether it goes on: robots break, and time runs out. This is the
 * second in which two plans were farthest apart, if that is more than at the end.
 */
export function earlyWords(curves: Curves): string | null {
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
  if (gap - gapAtEnd < SMALL_GAP) return null;
  const [low, high] = [points(behind, at), points(ahead, at)].map(Math.round) as [number, number];
  return (
    `If the match ended after ${formatPlayed(at)}, ${said(behind)} would have ` +
    `${formatPoints(low)} points and ${said(ahead)} ${formatPoints(high)}.`
  );
}
