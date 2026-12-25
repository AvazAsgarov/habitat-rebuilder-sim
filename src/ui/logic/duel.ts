/** What a match against a bot says in words: who won, what decided it, and which level is next. */
import { BOT_SKILLS } from '../../control/bot';
import type { BotSkill } from '../../control/bot/types';
import type { Decision, Outcome } from '../../modes';
import type { MatchResult, OpponentResult } from '../../modes/types';
import type { TeamScore } from '../../rules/types';
import type { Team } from '../../spec/field';
import { penaltiesOf } from './bill';
import { formatPoints } from './format';

export type Ending = 'won' | 'lost' | 'draw';

export const endingOf = ({ winner }: Outcome, player: Team): Ending =>
  winner === null ? 'draw' : winner === player ? 'won' : 'lost';

export function headline(outcome: Outcome, player: Team): string {
  const ending = endingOf(outcome, player);
  if (ending === 'draw') return 'A draw';
  return `${ending === 'won' ? 'You win' : 'The bot wins'} by ${outcome.margin}`;
}

/** After a defeat the player's own penalties are always named from here on. */
const BIG_PENALTIES = 100;
/** 20 points for a wall belong to a defeat by 580, but they did not decide it. */
const BIG_SHARE = 1 / 4;

/** A few short lines. Every number in them can be found in the bill next to it. */
export function whatDecided(
  { winner, margin, decidedBy }: Outcome,
  { score, treeValue, team }: Pick<MatchResult, 'score' | 'treeValue' | 'team'>,
  { score: bot }: Pick<OpponentResult, 'score'>,
): string[] {
  const blocks = ({ earned, trees }: TeamScore): number => earned - trees * treeValue;
  const lines: Record<Decision['cause'], string> = {
    trees: `Finished trees: you ${score.trees}, the bot ${bot.trees}.`,
    blocks: `Single blocks: you ${blocks(score)} points, the bot ${blocks(bot)}.`,
    penalties: `Penalties: you ${formatPoints(penaltiesOf(score))}, the bot ${formatPoints(penaltiesOf(bot))}.`,
  };
  const own = -penaltiesOf(score);
  if (winner === null) {
    return own > 0 ? [`Your penalties cost you ${own}. Without them you would have won.`] : [];
  }
  const causes = decidedBy.filter(({ gap }) => gap >= BIG_SHARE * margin).map(({ cause }) => cause);
  const decided = causes.map((cause) => lines[cause]);
  // After a win they decided nothing, and the advice below names them.
  return winner === team || own < BIG_PENALTIES || causes.includes('penalties')
    ? decided
    : [...decided, `Your own penalties cost you ${own}.`];
}

/** A defeat by this many trees says that another level teaches more. */
const FAR_BEHIND_TREES = 2;

/** The level to offer after a match, next to the same one again. Null when this one fits. */
export function otherLevel(
  skill: BotSkill,
  ending: Ending,
  margin: number,
  treeValue: number,
): BotSkill | null {
  const at = BOT_SKILLS.indexOf(skill);
  if (ending === 'won') return BOT_SKILLS[at + 1] ?? null;
  const farBehind = ending === 'lost' && margin >= FAR_BEHIND_TREES * treeValue;
  return farBehind ? (BOT_SKILLS[at - 1] ?? null) : null;
}
