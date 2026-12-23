/** Penalty cards at the side of the picture: each stays about four seconds, a few can stack. */
import type { RuleEvent } from '../../rules/types';
import { RULES } from '../../spec/rules';
import { formatPoints } from '../logic/format';
import { el, reducedMotion } from './dom';

const SHOW_MS = 4500;
const LEAVE_MS = 220;
const MOST_CARDS = 3;

interface Card {
  readonly element: HTMLElement;
  /** Milliseconds still to show; they stand still while the match is paused. */
  left: number;
  since: number;
  timer: number;
}

export interface PenaltyCards {
  readonly element: HTMLElement;
  add(event: RuleEvent): void;
  pause(): void;
  resume(): void;
  clear(): void;
}

export function createPenaltyCards(): PenaltyCards {
  const element = el('div', { class: 'cards', role: 'log', 'aria-label': 'Penalties' });
  let cards: Card[] = [];

  const run = (card: Card): void => {
    card.since = performance.now();
    card.timer = window.setTimeout(() => leave(card), card.left);
  };

  function leave(card: Card): void {
    if (!cards.includes(card)) return;
    clearTimeout(card.timer);
    cards = cards.filter((other) => other !== card);
    card.element.classList.add('is-leaving');
    window.setTimeout(() => {
      // The cards below move up smoothly. This reads the layout once per card, not per frame.
      const before = cards.map((other) => other.element.offsetTop);
      card.element.remove();
      if (reducedMotion()) return;
      cards.forEach((other, index) => {
        const jump = (before[index] ?? 0) - other.element.offsetTop;
        if (jump === 0) return;
        other.element.animate(
          [{ transform: `translateY(${jump}px)` }, { transform: 'translateY(0)' }],
          { duration: 180, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)' },
        );
      });
    }, LEAVE_MS);
  }

  return {
    element,
    add(event) {
      const rule = RULES[event.rule];
      const card: Card = {
        element: el(
          'article',
          { class: 'card' },
          el('strong', { class: 'card-points' }, formatPoints(event.points)),
          el('div', {}, el('h3', {}, rule.title), el('p', {}, rule.reason)),
        ),
        left: SHOW_MS,
        since: 0,
        timer: 0,
      };
      cards.push(card);
      element.append(card.element);
      run(card);
      if (cards.length > MOST_CARDS) leave(cards[0]!);
    },
    pause() {
      for (const card of cards) {
        clearTimeout(card.timer);
        card.left -= performance.now() - card.since;
      }
    },
    resume() {
      cards.forEach(run);
    },
    clear() {
      for (const card of cards) clearTimeout(card.timer);
      cards = [];
      element.replaceChildren();
    },
  };
}
