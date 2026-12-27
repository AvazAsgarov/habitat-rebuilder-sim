/** The penalties of the match so far, newest first. L opens and closes it. */
import type { RuleEvent } from '../../rules/types';
import type { Team } from '../../spec/field';
import { wordsFor } from '../../spec/rules';
import { formatMoment, formatPoints } from '../logic/format';
import { el } from './dom';
import { keycaps } from './keycaps';

/** With very large text there is no room for more above the keys. */
const MOST_LINES = 5;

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

  const lineOf = (event: RuleEvent): HTMLElement =>
    el(
      'li',
      {},
      el('span', {}, formatMoment(event.time, seconds)),
      el('span', {}, nameOf ? el('b', {}, `${nameOf(event.team)}: `) : null, wordsFor(event).title),
      el('strong', {}, formatPoints(event.points)),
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
    start(matchSeconds: number | null, names: ((team: Team) => string) | null) {
      penalties = [];
      seconds = matchSeconds;
      nameOf = names;
      element.hidden = true;
      draw();
    },
    /** Two people have other keys than one. */
    setKey: (name: string) => key.replaceChildren(keycaps([name])),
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
