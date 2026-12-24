/** What the main button says when it leads to the next step. */
import type { Offer } from '../logic/path-words';
import { el } from './dom';
import { icon } from './icons';

export const offerLabel = ({ about, title }: Offer): HTMLElement =>
  el(
    'span',
    { class: 'offer' },
    el('small', {}, about),
    ' ',
    el('strong', {}, title),
    icon('enter'),
  );
