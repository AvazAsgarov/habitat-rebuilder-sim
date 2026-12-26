/** Made-up matches for tests of a tournament. Nothing of this reaches a player. */
import type { RuleEvent, TeamScore } from '../../rules/types';
import type { Team } from '../../spec/field';
import { RULES, type PenaltyId } from '../../spec/rules';
import type { MatchResult } from '../types';
import { add, nextMatch, start, type OwnTeam, type Tournament } from './index';
import type { MatchBook } from './match-book';
import { RIVALS } from './rivals';

/** Two matches between every two teams. No two points in it are the same. */
export const BOOK: MatchBook = {
  isTrial: true,
  commit: '',
  teams: RIVALS,
  matches: RIVALS.flatMap(({ id }, i) =>
    RIVALS.slice(i + 1).flatMap((other, j) =>
      [1, 2].map((seed) => {
        const points = 1000 + 1000 * i + 100 * j + seed;
        return { teams: [id, other.id], seed, points: [points, -points], trees: [2, 1] } as const;
      }),
    ),
  ),
};

export const OWN: OwnTeam = { robotId: 'tree-lifter', crew: false, treeValue: 140 };

export interface Ending {
  readonly points: number;
  readonly rivalPoints?: number;
  /** How often each rule cost the player something. */
  readonly penalties?: Partial<Record<PenaltyId, number>>;
  readonly seconds?: number;
}

/** The result of the next match of a tournament, as a session gives it. */
export function endingOf(day: Tournament, ending: Ending): MatchResult {
  const { points, rivalPoints = 0, penalties = {}, seconds = 180 } = ending;
  const { rival, seed } = nextMatch(day)!;
  const log = (Object.entries(penalties) as [PenaltyId, number][]).flatMap(([rule, count]) =>
    Array.from({ length: count }, (): RuleEvent => {
      return {
        rule,
        team: 'blue',
        points: RULES[rule].points,
        time: 60,
        pieces: [],
        at: [0, 0, 0],
      };
    }),
  );
  const isAtEnd = ({ rule }: RuleEvent): boolean =>
    ['P-WALL', 'P-TREE', 'P-LOOSE', 'P-HELD'].includes(rule);
  const scoreOf = (team: Team, total: number, items: readonly RuleEvent[]): TeamScore => ({
    ...{ team, total, items, earned: total, endPenalties: 0, playPenalties: 0, trees: 0 },
  });
  return {
    ...{ modeId: 'tournament', level: 'easy', pace: 'calm', team: 'blue', rewinds: 0 },
    ...{ robotId: day.robotId, treeValue: day.treeValue, seed, seconds },
    score: scoreOf('blue', points, log.filter(isAtEnd)),
    log: log.filter((event) => !isAtEnd(event)),
    opponent: {
      ...{ robotId: rival.robotId, skill: rival.skill, team: 'red', log: [] },
      score: scoreOf('red', rivalPoints, []),
    },
  };
}

/** Plays the next match from its start to its end. */
export function playNext(day: Tournament, ending: Ending): Tournament {
  const result = endingOf(day, ending);
  return add(start(day), result);
}

export const playAll = (day: Tournament, points: readonly number[]): Tournament =>
  points.reduce((so, one) => playNext(so, { points: one }), day);
