/** The penalties of the match so far, newest first. L opens and closes it. */
import type { RuleEvent } from '../../rules/types';
import type { Team } from '../../spec/field';
import { RULES } from '../../spec/rules';
import { formatMoment, formatPoints } from '../logic/format';
import { pageKey } from '../logic/key-names';
import { el } from './dom';
import { keycaps } from './keycaps';

const MOST_LINES = 7;

export function createPenaltyList() {
  let penalties: RuleEvent[] = [];
  let seconds: number | null = null;
  let nameOf: ((team: Team) => string) | null = null;
  const lines = el('ol', {});
  const more = el('p', { class: 'log-more' });
  const key = el('span', {});
  const element = el(
    'section',
    { class: 'plate log', hidden: true },
    el('header', {}, el('h2', {}, 'Penalty list'), key),
    lines,
    more,
  );

  const lineOf = ({ team, rule, points, time }: RuleEvent): HTMLElement =>
    el(
      'li',
      {},
      el('span', { class: 'log-time' }, formatMoment(time, seconds)),
      el('span', {}, nameOf ? el('b', {}, `${nameOf(team)}: `) : null, RULES[rule].title),
      el('strong', {}, formatPoints(points)),
    );

  function draw(): void {
    const shown = penalties.slice(-MOST_LINES).reverse();
    lines.replaceChildren(...shown.map(lineOf));
    const earlier = penalties.length - shown.length;
    more.hidden = shown.length > 0 && earlier === 0;
    more.textContent = shown.length === 0 ? 'Nothing yet. Keep it clean!' : `and ${earlier} more`;
  }

  return {
    element,
    /** With two teams, `names` says whose penalty it was. */
    start(
      matchSeconds: number | null,
      names: ((team: Team) => string) | null,
      keyName = pageKey('penalties'),
    ) {
      penalties = [];
      key.replaceChildren(keycaps([keyName]));
      seconds = matchSeconds;
      nameOf = names;
      element.hidden = true;
      draw();
    },
    add(events: readonly RuleEvent[]) {
      penalties.push(...events);
      draw();
    },
    forgetAfter(time: number) {
      penalties = penalties.filter((event) => event.time <= time);
      draw();
    },
    /** Returns whether the list is open now. */
    toggle(): boolean {
      element.hidden = !element.hidden;
      return !element.hidden;
    },
  };
}
