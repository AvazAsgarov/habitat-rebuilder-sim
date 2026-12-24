/** Three stars, some of them filled. */
import { el } from './dom';
import { icon } from './icons';

export const starRow = (stars: number, label: string, of = 3): HTMLElement =>
  el(
    'span',
    { class: 'stars', role: 'img', 'aria-label': label },
    ...Array.from({ length: of }, (_, index) =>
      el('span', { class: index < stars ? 'is-earned' : '' }, icon('star')),
    ),
  );
