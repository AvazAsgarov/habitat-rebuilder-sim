/** What driver and operator call to each other, as speech bubbles in the colour of who speaks. */
import { CALLS, JOB_NAMES, type Call } from '../logic/crew-calls';
import { el } from './dom';
import { icon } from './icons';

export const bubble = ({ by, word }: Pick<Call, 'by' | 'word'>): HTMLElement =>
  el('b', { class: 'call', 'data-owner': by, 'aria-label': `${JOB_NAMES[by]}: ${word}` }, word);

/** One trip from the first call to the last one, each with what the other one does then. */
export const callList = (): HTMLElement =>
  el(
    'ol',
    { class: 'calls' },
    ...Object.values(CALLS).map((call) =>
      el('li', {}, bubble(call), icon('arrowRight'), el('span', {}, call.then)),
    ),
  );
