/** Three stars as outlines, with a filled one on top of each that is earned. */
import { el } from './dom';
import { icon } from './icons';

export const starRow = (stars: number, label: string): HTMLElement =>
  el(
    'span',
    { class: 'stars', role: 'img', 'aria-label': label },
    ...[1, 2, 3].map((star) =>
      el(
        'span',
        {},
        icon('star'),
        star <= stars ? el('span', { class: 'is-earned' }, icon('star')) : null,
      ),
    ),
  );
