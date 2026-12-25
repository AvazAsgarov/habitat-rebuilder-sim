/** Stars as outlines, with a filled one on top of each that is earned. */
import { el } from './dom';
import { icon } from './icons';

export const starRow = (stars: number, label: string, of = 3): HTMLElement =>
  el(
    'span',
    { class: 'stars', role: 'img', 'aria-label': label },
    ...Array.from({ length: of }, (_, index) =>
      el(
        'span',
        {},
        icon('star'),
        index < stars ? el('span', { class: 'is-earned' }, icon('star')) : null,
      ),
    ),
  );
