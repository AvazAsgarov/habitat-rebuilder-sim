/** Lost points at the side of the picture: a card for the player's own, one quiet line for the bot's. */
import type { RuleEvent } from '../../rules/types';
import type { Team } from '../../spec/field';
import { wordsFor, type PenaltyId, type RuleId } from '../../spec/rules';
import { formatPoints } from '../logic/format';
import { hitWarning } from '../logic/team-words';
import { pageKey } from '../logic/key-names';
import { el } from './dom';
import { keycap } from './keycaps';
import { ruleLink } from './rule-link';

interface CardWords {
  readonly title: string;
  readonly text?: string;
  /** Opens the page with the rules. */
  readonly link?: HTMLElement;
  readonly warning?: string | null;
}

/** Red says "lost". Next to an opponent a name and an edge in the team's colour say whose it was. */
function card(
  points: number,
  team: Team | null,
  { title, text, link, warning }: CardWords,
): HTMLElement {
  return el(
    'article',
    { class: team ? `card card-${team}` : 'card' },
    el(
      'div',
      { class: 'card-points' },
      el('strong', {}, formatPoints(points)),
      team ? el('span', {}, 'You') : null,
    ),
    el(
      'div',
      { class: 'card-words' },
      el('h3', {}, title),
      text ? el('p', {}, text) : null,
      warning ? el('p', { class: 'card-warning' }, warning) : null,
      el('p', { class: 'card-again' }, 'Press ', keycap(pageKey('replay')), ' to see it again.'),
      link ?? null,
    ),
  );
}

/** Points that were counted already, such as those of a tree that falls. */
export const lossCard = (points: number, title: string, team: Team | null): HTMLElement =>
  card(points, team, { title });

/** Where the official text leaves something open, the card says that the decision is ours. */
export const linkFor = (penalty: { rule: RuleId; onBumper?: true }): HTMLElement =>
  ruleLink(wordsFor(penalty).reading ? 'Our reading' : 'The rule', penalty.rule as PenaltyId);

export const penaltyCard = (event: RuleEvent, isDuel: boolean): HTMLElement =>
  card(event.points, isDuel ? event.team : null, {
    title: wordsFor(event).title,
    text: wordsFor(event).reason,
    link: linkFor(event),
    warning: hitWarning(event.rule, event.count ?? 1, 'you'),
  });

export const botLine = (event: RuleEvent): HTMLElement =>
  el(
    'p',
    { class: `bot-line bot-line-${event.team}` },
    el('b', {}, 'Bot'),
    el('span', {}, wordsFor(event).title),
    el('strong', {}, formatPoints(event.points)),
  );
