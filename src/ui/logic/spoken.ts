/** What a screen reader says during a match. The cards speak for themselves. */
import type { Moment, Scores } from '../../modes/types';
import { otherTeam } from '../../spec/field';
import { formatChange, formatPoints } from './format';
import { leadTitle, lossTitle, midSentence, SIDE_NAMES, sideOf, type Sides } from './team-words';

const hasCard = ({ kind, rule }: Moment): boolean =>
  kind === 'loss' && rule !== null && lossTitle(rule) !== null;

/** Null for moments that would only talk over the match. */
export function spokenWords(moment: Moment, scores: Scores, sides: Sides): string | null {
  const { team, isFriends } = sides;
  const totalOf = (one: typeof team): string => formatPoints(scores[one]?.total ?? 0);
  const other = otherTeam(team);
  const all = scores[other]
    ? `${SIDE_NAMES[sideOf(team, sides)]} ${totalOf(team)}, ` +
      `${isFriends ? SIDE_NAMES[other] : 'bot'} ${totalOf(other)}.`
    : `You have ${totalOf(team)}.`;
  const side = sideOf(moment.team, sides);
  switch (moment.kind) {
    case 'lead':
      return `${leadTitle(side)}. ${all}`;
    case 'last-seconds':
      return `30 seconds left. ${all}`;
    case 'gain':
    case 'loss': {
      if (side === 'bot' || hasCard(moment)) return null;
      const change = formatChange(moment.points);
      const total = totalOf(moment.team);
      return side === 'you'
        ? `${change}. You have ${total}.`
        : `${midSentence(side)} ${change}, now ${total}.`;
    }
    case 'penalty':
      return null;
  }
}
