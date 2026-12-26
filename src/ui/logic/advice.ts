/** One thing to do differently in the next match: the one that brings the most points. */
import type { RobotMeasurement } from '../../robots/measured';
import { CONTAINERS_PER_TEAM } from '../../spec/field';
import { RULES, TREES_PER_CONTAINER, type PenaltyId } from '../../spec/rules';
import type { Bill } from './bill';
import { formatCount } from './format';

export interface Advice {
  readonly title: string;
  readonly text: string;
}

export interface OwnMatch {
  readonly bill: Bill;
  readonly trees: number;
  readonly treeValue: number;
  /** What this robot can do in a whole match. Null when it is unknown, or the match was shorter. */
  readonly measured: Pick<RobotMeasurement, 'expert' | 'learner'> | null;
}

export const ORDERS: Readonly<Record<PenaltyId, string>> = {
  'P-WALL': 'Keep the pieces off the wall',
  'P-TREE': 'Keep two trees apart',
  'P-LOOSE': 'Leave no loose piece behind',
  'P-CROSS': 'Stay on your side',
  'P-TOUCH': 'Do not get stuck',
  'P-CARRY': 'Never carry a fourth piece',
  'P-FIELD': 'Pick up loose pieces sooner',
  'P-HIT': 'Do not hit the other robot',
};

export function adviceFor(match: OwnMatch): Advice {
  const { costliest } = match.bill;
  const more = morePoints(match);
  if (costliest && (!more || -costliest.sum >= match.treeValue)) {
    const { rule, sum, tip } = costliest;
    return { title: ORDERS[rule.id as PenaltyId], text: `This cost you ${-sum}. ${tip}` };
  }
  if (more) return more;
  const done = `You finished ${formatCount(match.trees, 'tree')}.`;
  return { title: 'Try another robot', text: `${done} This robot can hardly do more.` };
}

/** The next points to earn. Null for somebody who already drives as well as our automatic driver. */
function morePoints({ bill, trees, treeValue, measured }: OwnMatch): Advice | null {
  if (bill.earned.length === 0) {
    const text = `Flat in a container it counts ${RULES['S-BLOCK1'].points} points.`;
    return { title: 'Place one block first', text };
  }
  if (trees === 0) {
    const text = `Two blocks and a cone on top: ${treeValue} points.`;
    return { title: 'Now finish a tree', text };
  }
  const title = `Try for ${trees + 1} trees`;
  const done = `You finished ${formatCount(trees, 'tree')}.`;
  if (!measured) {
    return trees < CONTAINERS_PER_TEAM * TREES_PER_CONTAINER ? { title, text: done } : null;
  }
  for (const [driver, { trees: average }] of [
    ['careful', measured.learner],
    ['perfect', measured.expert],
  ] as const) {
    const goal = Math.floor(average);
    if (trees < goal) {
      return { title, text: `${done} A ${driver} driver gets ${goal} at full speed.` };
    }
  }
  return null;
}
