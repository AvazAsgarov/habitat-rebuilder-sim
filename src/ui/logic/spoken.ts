/** What a screen reader says during a match against a bot. The cards speak for themselves. */
import type { Moment, Scores } from '../../modes/types';
import { otherTeam, type Team } from '../../spec/field';
import { formatChange, formatPoints } from './format';
import { lossTitle } from './team-words';

const hasCard = ({ kind, rule }: Moment): boolean =>
  kind === 'loss' && rule !== null && lossTitle(rule) !== null;

/** Null for moments that would only talk over the match. */
export function spokenWords(moment: Moment, scores: Scores, player: Team): string | null {
  const own = formatPoints(scores[player]?.total ?? 0);
  const bot = formatPoints(scores[otherTeam(player)]?.total ?? 0);
  switch (moment.kind) {
    case 'lead':
      return `${moment.team === player ? 'You take' : 'The bot takes'} the lead. You ${own}, bot ${bot}.`;
    case 'last-seconds':
      return `30 seconds left. You ${own}, bot ${bot}.`;
    case 'gain':
    case 'loss':
      if (moment.team !== player || hasCard(moment)) return null;
      return `${formatChange(moment.points)}. You have ${own}.`;
    case 'penalty':
      return null;
  }
}
