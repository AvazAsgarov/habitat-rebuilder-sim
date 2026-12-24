/** What the saved matches against bots add up to. */
import type { BotSkill } from '../../control/bot/types';
import type { SavedResult } from '../../progress/types';
import { formatPoints } from './format';

export interface BotRecord {
  readonly played: number;
  readonly won: number;
}

/** All matches against bots of this level, whatever robots were on the field. */
export function recordAgainst(results: readonly SavedResult[], skill: BotSkill): BotRecord {
  const matches = results.filter(({ opponent }) => opponent?.skill === skill);
  const won = matches.filter(({ total, opponent }) => total > opponent!.total).length;
  return { played: matches.length, won };
}

/** "Beat Rookie (Tree Lifter), 330 to 190" */
export function duelLine(total: number, bot: number, name: string): string {
  if (total === bot) return `Draw with ${name}`;
  return `${total > bot ? 'Beat' : 'Lost to'} ${name}, ${formatPoints(total)} to ${formatPoints(bot)}`;
}
