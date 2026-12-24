/** A penalty as a card at the side of the picture: points, rule, reason. */
import type { RuleEvent } from '../../rules/types';
import { RULES } from '../../spec/rules';
import { formatPoints } from '../logic/format';
import { hitWarning, reasonOf, type Side } from '../logic/team-words';
import { el } from './dom';

/** `name` says who has to pay. Without an opponent there is no question about it. */
export function penaltyCard(event: RuleEvent, side: Side, name: string | null): HTMLElement {
  const warning = hitWarning(event.rule, event.count ?? 1, side);
  return el(
    'article',
    { class: name === null ? 'card' : `card card-${event.team}` },
    el(
      'div',
      { class: 'card-points' },
      el('strong', {}, formatPoints(event.points)),
      name === null ? null : el('span', {}, name),
    ),
    el(
      'div',
      { class: 'card-words' },
      el('h3', {}, RULES[event.rule].title),
      el('p', {}, reasonOf(event.rule, side)),
      warning ? el('p', { class: 'card-warning' }, warning) : null,
    ),
  );
}
