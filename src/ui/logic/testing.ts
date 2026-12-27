/** Made-up points, penalties, results and robots, for tests of what the screens say about them. */
import type { MatchResult, RobotStatus } from '../../modes/types';
import type { BestRun, SavedResult } from '../../progress';
import { EDITION } from '../../replay';
import { ROBOTS } from '../../robots';
import type { RuleEvent, TeamScore } from '../../rules/types';
import type { Vec3 } from '../../shared/math';
import { CONTAINER_SPOTS, type Team } from '../../spec/field';
import { RULES, TREES_PER_CONTAINER, type RuleId } from '../../spec/rules';

/** How often each rule counted. */
export type Counts = Partial<Record<RuleId, number>>;

export const trees = (count: number, more: Counts = {}): Counts => ({
  ...{ 'S-BLOCK1': count, 'S-BLOCK2': count, 'S-CONE': count, 'S-TREE': count },
  ...more,
});

export const event = (rule: RuleId, more: Partial<RuleEvent> = {}): RuleEvent => ({
  ...{ rule, team: 'blue', points: RULES[rule].points, time: 180, pieces: [], at: [0, 0, 0] },
  ...more,
});

const PLAY: readonly RuleId[] = ['P-CROSS', 'P-TOUCH', 'P-CARRY', 'P-FIELD', 'P-HIT'];

/** Two stacks next to each other in every container, as the referee counts them. */
function placeOf(team: Team, index: number): Vec3 {
  const container = Math.floor(index / TREES_PER_CONTAINER);
  const spot = CONTAINER_SPOTS.find((one) => one.team === team && one.index === container);
  const [x, y, z] = spot?.position ?? [0, 0, 0];
  return [x + (index % TREES_PER_CONTAINER === 0 ? -0.06 : 0.06), y, z];
}

/** What one team has after a match. Its penalties during play came every 10 seconds, from 2:44 on. */
export function side(
  team: Team,
  counts: Counts,
): { readonly score: TeamScore; readonly log: readonly RuleEvent[] } {
  const all = (Object.entries(counts) as [RuleId, number][]).flatMap(([rule, count]) =>
    Array.from({ length: count }, (_, index) =>
      event(rule, { team, time: 16 + 10 * index, at: placeOf(team, index) }),
    ),
  );
  const log = all.filter(({ rule }) => PLAY.includes(rule));
  // One stack after the other, as the referee lists them.
  const items = all
    .filter(({ rule }) => !PLAY.includes(rule))
    .sort((one, other) => one.at[0] - other.at[0]);
  const sum = (list: readonly RuleEvent[]) => list.reduce((total, { points }) => total + points, 0);
  const earned = sum(items.filter(({ points }) => points > 0));
  const endPenalties = sum(items) - earned;
  const playPenalties = sum(log);
  const total = earned + endPenalties + playPenalties;
  return {
    score: {
      team,
      earned,
      endPenalties,
      playPenalties,
      total,
      trees: counts['S-TREE'] ?? 0,
      items,
    },
    log,
  };
}

const DATE = '2027-01-02T10:00:00.000Z';

/** A whole solo match in which nothing happened. */
export const matchResult = (change: Partial<MatchResult> = {}): MatchResult => ({
  ...{ modeId: 'solo-match', robotId: ROBOTS[0]!.id, level: 'easy', pace: 'calm', team: 'blue' },
  ...{ seed: 1, treeValue: 140, seconds: 180, rewinds: 0, ...side('blue', {}) },
  ...change,
});

/** The same match as the browser keeps it. */
export const savedResult = (change: Partial<SavedResult> = {}): SavedResult => ({
  ...{ date: DATE, modeId: 'solo-match', robotId: ROBOTS[0]!.id, level: 'easy', pace: 'calm' },
  ...{ treeValue: 140, seconds: 180, total: 0, earned: 0, penalties: 0, trees: 0 },
  ...change,
});

/** A drill in which less is better, with all stars. */
export const bestRun = (change: Partial<BestRun> = {}): BestRun => ({
  ...{ modeId: 'ramp-run', robotId: ROBOTS[0]!.id, pace: 'calm', level: 'easy', value: 9.7 },
  ...{ better: 'lower', stars: 3, mostStars: 3, date: DATE, version: '0.4.0', edition: EDITION },
  ...change,
});

/** It stands in front of the bumper with an open, empty hand, and nothing holds it. */
export const robotStatus = (change: Partial<RobotStatus> = {}): RobotStatus => ({
  ...{ team: 'blue', speed: 0, current: 0, toolPoint: [-1, 0.2, 0.9] },
  ...{ gripClosed: false, isHandOpening: false, isHandShut: false, carrying: 0, cones: 0 },
  ...{ loose: 0, building: { blocks: 0, ready: 0, strays: [] } },
  ...{ hasFallen: false, isStuckOnBumper: false, isHandAtBumper: false, isHandInContainer: false },
  ...{ wayOffCone: null, wayFree: null, isKeepingFree: false },
  ...{ rescueIn: null, isRescueAsked: false, isRescueFree: false },
  ...change,
});
