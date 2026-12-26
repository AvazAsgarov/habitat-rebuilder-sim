/** The table of a tournament after every round. */
import type { Tournament } from '../../progress/types';
import { rivalOf, type Rival } from './rivals';

export interface TableRow {
  /** Null for the player. */
  readonly rival: Rival | null;
  /** Teams with the same sum share a place. */
  readonly place: number;
  /** One for each round that is over. */
  readonly points: readonly number[];
  readonly sum: number;
  readonly average: number;
  readonly best: number;
}

/**
 * All teams, the highest sum in front. How the games of a team count together is not published, so
 * each row has the average and the best as well: see reading 14 in rule-interpretations.md. Before
 * the first match all have 0.
 */
export function tableOf({ rounds }: Tournament): readonly TableRow[] {
  const played = rounds.flatMap(({ rival, others, result }) =>
    result
      ? [
          new Map([
            [PLAYER, result.points],
            [rival, result.rivalPoints],
            ...others.flat().map(({ team, points }) => [team, points] as const),
          ]),
        ]
      : [],
  );
  const rows = [PLAYER, ...rounds.map(({ rival }) => rival)].map((id) => {
    const points = played.map((round) => round.get(id)!);
    const sum = points.reduce((total, one) => total + one, 0);
    return {
      rival: id === PLAYER ? null : rivalOf(id)!,
      points,
      sum,
      average: points.length ? sum / points.length : 0,
      best: points.length ? Math.max(...points) : 0,
    };
  });
  return rows
    .map((row) => ({ ...row, place: 1 + rows.filter(({ sum }) => sum > row.sum).length }))
    .sort((one, other) => one.place - other.place);
}

/** No team has this id. */
const PLAYER = '';
