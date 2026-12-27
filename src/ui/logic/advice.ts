/** One thing to do differently in the next match: the one that brings the most points. */
import type { AssistLevel, Pace } from '../../control/types';
import type { Settings } from '../../progress/types';
import type { RobotMeasurement } from '../../robots/measured';
import { CONTAINERS_PER_TEAM, type Team } from '../../spec/field';
import { RULES, TREES_PER_CONTAINER, type PenaltyId } from '../../spec/rules';
import { lossOf, type Bill } from './bill';
import { formatCount } from './format';
import { PACE_NAMES } from './names';
import type { Reason } from './work';

export interface Advice {
  readonly title: string;
  readonly text: string;
  /** Other settings that do it, for a button to the next match. */
  readonly change?: { readonly label: string; readonly settings: Partial<Settings> };
}

export interface OwnMatch {
  readonly bill: Bill;
  readonly trees: number;
  readonly treeValue: number;
  /** In any match so far, this one included. A piece that fell out again was placed all the same. */
  readonly hasPlaced: boolean;
  readonly hasBuilt: boolean;
  /** What this robot can do in a whole match. Null when it is unknown, or the match was shorter. */
  readonly measured: Pick<RobotMeasurement, 'expert' | 'learner'> | null;
  readonly team: Team;
  readonly pace: Pace;
  readonly level: AssistLevel;
  /** Pieces that the robot can carry in one trip. */
  readonly capacity: number;
  /** Only after a match that a bot has won. */
  readonly defeat?: {
    readonly margin: number;
    /** Why the bot had more trees, if it had more. */
    readonly reason: Reason | null;
  };
}

export const ORDERS: Readonly<Record<PenaltyId, string>> = {
  'P-WALL': 'Keep the pieces off the wall',
  'P-TREE': 'Keep two trees apart',
  'P-LOOSE': 'Leave no loose piece behind',
  'P-HELD': 'Do not hold a piece at the end',
  'P-CROSS': 'Stay on your side',
  'P-TOUCH': 'Do not get stuck',
  'P-CARRY': 'Never carry a fourth piece',
  'P-FIELD': 'Pick up loose pieces sooner',
  'P-HIT': 'Do not hit the other robot',
};

export const FIRST_BLOCK: Advice = {
  title: 'Place one block first',
  text: `Flat in a container it counts ${RULES['S-BLOCK1'].points} points.`,
};

export function adviceFor(match: OwnMatch): Advice {
  const { bill, treeValue, trees, team, defeat } = match;
  const { costliest } = bill;
  const more = (defeat?.reason && fasterWork(defeat.reason, match)) ?? morePoints(match);
  if (costliest) {
    const { rule, sum, tip } = costliest;
    // Many small mistakes cost as much as a big one.
    const loss = -lossOf(bill);
    // Without them the match would not have been lost.
    const haveDecided = defeat !== undefined && loss >= defeat.margin;
    if (!more || haveDecided || loss >= treeValue) {
      const share = -sum < loss ? ` of the ${loss} that you lost` : '';
      return { title: ORDERS[rule.id as PenaltyId], text: `This cost you ${-sum}${share}. ${tip}` };
    }
  }
  if (more) return more;
  const done = `You finished ${formatCount(trees, 'tree')}.`;
  // Everything is the other way round there, and nobody knows on which side the next real match is.
  if (team === 'blue') {
    return {
      title: 'Now try the red side',
      text: `${done} In a real match you may have to start there.`,
      change: { label: 'Play red', settings: { side: 'red' } },
    };
  }
  return { title: 'Try another robot', text: `${done} This robot can hardly do more.` };
}

/** What makes up for the trees of the bot. Null if only more practice does. */
function fasterWork({ kind }: Reason, { pace, level, capacity }: OwnMatch): Advice | null {
  switch (kind) {
    case 'speed': {
      const faster = pace === 'calm' ? 'normal' : 'full';
      const name = `${PACE_NAMES[faster]} speed`;
      const change = { label: name, settings: { pace: faster } } as const;
      return { title: `Try ${name}`, text: FASTER[faster], change };
    }
    case 'stood':
      return {
        title: 'Keep the robot moving',
        text:
          level === 'hard'
            ? 'Move the arm before you arrive.'
            : 'Press the next position before you arrive.',
      };
    case 'lost':
      return {
        title: 'Turn every piece into a tree',
        text: 'It takes two blocks and a cone. A piece alone brings little.',
      };
    case 'load':
      // With another robot there is nothing to do about it.
      return capacity > 1
        ? { title: 'Take more on every trip', text: `Your robot can carry ${capacity} pieces.` }
        : null;
    case 'trips':
    case 'nothing':
      return null;
  }
}

const FASTER = {
  normal: 'Faster, and the turns stay gentle.',
  full: 'As fast as the robot can. It turns fast too, so aim with care.',
} as const;

/** The next points to earn. Null for somebody who already drives as well as our automatic driver. */
function morePoints(match: OwnMatch): Advice | null {
  const { bill, trees, treeValue, measured, hasPlaced, hasBuilt } = match;
  if (bill.earned.length === 0 && !hasPlaced) return FIRST_BLOCK;
  if (trees === 0) {
    const text = `Two blocks and a cone on top: ${treeValue} points.`;
    return { title: hasBuilt ? 'Finish a tree again' : 'Now finish a tree', text };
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
