/** The numbers of the match display: a score that jumps when it changes, and pieces out of a limit. */
import { formatChange, formatPoints } from '../logic/format';
import type { CounterState } from '../logic/warnings';
import { el, onChange, reducedMotion } from './dom';

/** A number with its name. When it changes it jumps; `withChange` shows by how much for a moment. */
export function createScore(name: string, kind: string, withChange: boolean) {
  const number = el('strong', {});
  const change = el('span', { class: 'change', 'aria-hidden': 'true' });
  const element = el(
    'div',
    { class: `score score-${kind}` },
    el('span', { class: 'score-name' }, name),
    el('span', { class: 'score-number' }, number, withChange ? change : null),
  );
  let shown: number | null = null;

  function react(difference: number): void {
    const still = reducedMotion();
    if (!still) {
      number.animate([{ transform: 'scale(1.18)' }, { transform: 'scale(1)' }], {
        duration: 320,
        easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)',
      });
    }
    if (!withChange) return;
    change.textContent = formatChange(difference);
    change.className = difference > 0 ? 'change is-gain' : 'change is-loss';
    for (const animation of change.getAnimations()) animation.cancel();
    change.animate(
      [
        { opacity: 1, transform: 'none' },
        { opacity: 1, transform: 'none', offset: 0.7 },
        { opacity: 0, transform: still ? 'none' : 'translateY(-0.4em)' },
      ],
      { duration: 1400, easing: 'ease-out' },
    );
  }

  return {
    element,
    reset() {
      shown = null;
      number.textContent = '0';
    },
    set(points: number) {
      if (points === shown) return;
      const difference = points - (shown ?? points);
      shown = points;
      number.textContent = formatPoints(points);
      if (difference !== 0) react(difference);
    },
  };
}

/** Pieces out of a limit, as filled places. */
export function createCounter(
  name: string,
  limit: number,
  stateOf: (count: number) => CounterState,
  fullWord: string,
) {
  const places = Array.from({ length: limit }, () => el('i', {}));
  const number = el('strong', {});
  const element = el(
    'p',
    { class: 'counter' },
    el('span', { class: 'counter-name' }, name),
    el('span', { class: 'places', 'aria-hidden': 'true' }, ...places),
    number,
  );
  const words: Record<CounterState, (count: number) => string> = {
    calm: (count) => `${count} of ${limit}`,
    full: () => fullWord,
    over: () => 'Too many',
  };
  return {
    element,
    set: onChange((count: number) => {
      const state = stateOf(count);
      element.dataset.state = state;
      number.textContent = words[state](count);
      places.forEach((place, index) => place.classList.toggle('is-filled', index < count));
    }),
  };
}
