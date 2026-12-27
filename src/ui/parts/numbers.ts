/** The numbers of the match display: a score that jumps when it changes, and pieces out of a limit. */
import { formatPoints } from '../logic/format';
import type { CounterLook } from '../logic/warnings';
import { el, reducedMotion } from './dom';

/** A number with its name. It jumps when it changes; where the points came from shows the field. */
export function createScore(name: string, kind: string, format = formatPoints) {
  const title = el('span', { class: 'score-name' }, name);
  const number = el('strong', {});
  const element = el(
    'div',
    { class: `score score-${kind}` },
    title,
    el('span', { class: 'score-number' }, number),
  );
  let shown: number | null = null;

  return {
    element,
    name(next: string) {
      title.textContent = next;
    },
    reset() {
      shown = null;
      number.textContent = '0';
    },
    /** There is no number yet. */
    clear() {
      shown = null;
      number.textContent = '\u2013';
    },
    set(points: number) {
      if (points === shown) return;
      const changed = shown !== null;
      shown = points;
      number.textContent = format(points);
      if (!changed || reducedMotion()) return;
      number.animate([{ transform: 'scale(1.18)' }, { transform: 'scale(1)' }], {
        duration: 320,
        easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)',
      });
    },
  };
}

/** Pieces out of a limit, as filled places. In the `final` seconds a counter may look different. */
export function createCounter(
  name: string,
  limit: number,
  lookOf: (count: number, final: boolean) => CounterLook,
) {
  const places = Array.from({ length: limit }, () => el('i', {}));
  const word = el('strong', { 'aria-hidden': 'true' });
  // The display shows either the places or a word. Whoever listens needs both.
  const spoken = el('span', { class: 'only-spoken' });
  const element = el(
    'p',
    { class: 'counter' },
    el('span', { class: 'counter-name' }, name),
    el('span', { class: 'places', 'aria-hidden': 'true' }, ...places),
    word,
    spoken,
  );
  let shown: { readonly count: number; readonly final: boolean } | null = null;
  return {
    element,
    set(count: number, final = false) {
      if (shown?.count === count && shown.final === final) return;
      shown = { count, final };
      const { state, text } = lookOf(count, final);
      element.dataset.state = state;
      word.textContent = text;
      const amount = `${count} of ${limit}`;
      spoken.textContent = text === amount ? amount : `${amount}. ${text}`;
      places.forEach((place, index) => place.classList.toggle('is-filled', index < count));
    },
  };
}
