/** What a match with two robots says in words: who won, what decided it, and which level is next. */
import { BOT_SKILLS } from '../../control/bot';
import type { BotSkill } from '../../control/bot/types';
import type { Decision, Outcome } from '../../modes';
import type { MatchResult } from '../../modes/types';
import type { TeamScore } from '../../rules/types';
import type { Team } from '../../spec/field';
import { penaltiesOf } from './bill';
import { formatPoints } from './format';
import { does, midSentence, sideOf, type Sides } from './team-words';
import type { Reason } from './work';

export type Ending = 'won' | 'lost' | 'draw';

export const endingOf = ({ winner }: Outcome, player: Team): Ending =>
  winner === null ? 'draw' : winner === player ? 'won' : 'lost';

export const headline = ({ winner, margin }: Outcome, sides: Sides): string =>
  winner ? `${does(sideOf(winner, sides), 'win')} by ${margin}` : 'A draw';

/** After a defeat the player's own penalties are always named from here on. */
const BIG_PENALTIES = 100;
/** 20 points for a wall belong to a defeat by 580, but they did not decide it. */
const BIG_SHARE = 1 / 4;

/** Both scores, the player's or the first friend's in front. */
export type TwoScores = readonly [TeamScore, TeamScore];

/**
 * A few short lines. Every number in them can be found in the bill next to it, except for those of a
 * `reason`: the plates show how many trees each has, so it says why.
 */
export function whatDecided(
  { winner, margin, decidedBy }: Outcome,
  scores: TwoScores,
  treeValue: MatchResult['treeValue'],
  isFriends: boolean,
  reason: Reason | null = null,
): string[] {
  const { team } = scores[0];
  const compare = (title: string, of: (score: TeamScore) => string): string =>
    `${title}: ${scores.map((score) => `${midSentence(sideOf(score.team, { team, isFriends }))} ${of(score)}`).join(', ')}.`;
  const blocks = ({ earned, trees }: TeamScore): string => formatPoints(earned - trees * treeValue);
  const lines: Record<Decision['cause'], () => string> = {
    trees: () => reason?.text ?? compare('Finished trees', ({ trees }) => `${trees}`),
    blocks: () =>
      compare('Single blocks', (score) => blocks(score) + (score.team === team ? ' points' : '')),
    penalties: () => compare('Penalties', (score) => formatPoints(penaltiesOf(score))),
  };
  const own = -penaltiesOf(scores[0]);
  if (winner === null) {
    if (isFriends) return scores.some(penaltiesOf) ? [lines.penalties()] : [];
    return own > 0 ? [`Your penalties cost you ${own}. Without them you would have won.`] : [];
  }
  const causes = decidedBy.filter(({ gap }) => gap >= BIG_SHARE * margin).map(({ cause }) => cause);
  const decided = causes.map((cause) => lines[cause]());
  // After a win they decided nothing, and the advice below names them. Friends read both bills.
  const isTold =
    isFriends || winner === team || own < BIG_PENALTIES || causes.includes('penalties');
  return isTold ? decided : [...decided, `Your own penalties cost you ${own}.`];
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
