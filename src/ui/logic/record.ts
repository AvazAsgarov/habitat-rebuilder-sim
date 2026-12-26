/** What the saved matches with two robots add up to. */
import type { BotSkill } from '../../control/bot/types';
import { wasStopped } from '../../progress';
import type { SavedOpponent, SavedResult } from '../../progress/types';
import { formatPoints } from './format';

export interface BotRecord {
  readonly played: number;
  readonly won: number;
}

/** All whole matches against bots of this level, whatever robots were on the field. A drill is none. */
export function recordAgainst(results: readonly SavedResult[], skill: BotSkill): BotRecord {
  const matches = results.filter(
    (result) => !result.drill && result.opponent?.skill === skill && !wasStopped(result),
  );
  const won = matches.filter(({ total, opponent }) => total > opponent!.total).length;
  return { played: matches.length, won };
}

export type SavedDuel = Pick<SavedResult, 'total' | 'seconds'> & {
  readonly opponent: SavedOpponent;
};

/** "Beat Rookie (Tree Lifter), 330 to 190" */
export function duelLine(duel: SavedDuel, name: string): string {
  if (wasStopped(duel)) return `Stopped early against ${name}`;
  const { total, opponent } = duel;
  if (total === opponent.total) return `Draw with ${name}`;
  const ending = total > opponent.total ? 'Beat' : 'Lost to';
  return `${ending} ${name}, ${formatPoints(total)} to ${formatPoints(opponent.total)}`;
}

/** Between two friends. The first one of them is blue. */
export function friendsLine(duel: SavedDuel): string {
  if (wasStopped(duel)) return 'Stopped early';
  const { total, opponent } = duel;
  if (total === opponent.total) return 'A draw';
  return total > opponent.total ? 'Blue beat Red' : 'Red beat Blue';
}
