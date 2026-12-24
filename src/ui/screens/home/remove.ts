/** Deleting asks once, in place. The question stays when a new result arrives from another tab. */
import { el } from '../../parts/dom';

export function createRemove(clear: () => void) {
  const ask = el('button', { type: 'button', class: 'button' }, 'Delete all results');
  const yes = el('button', { type: 'button', class: 'button button-danger' }, 'Yes, delete');
  const no = el('button', { type: 'button', class: 'button' }, 'No, keep them');
  const question = el('p', {}, el('span', {}, 'Delete every result and every star?'), yes, no);
  const asking = (on: boolean): void => {
    ask.hidden = on;
    question.hidden = !on;
  };
  const element = el('div', { class: 'remove' }, ask, question);
  ask.addEventListener('click', () => {
    asking(true);
    no.focus();
  });
  no.addEventListener('click', () => {
    asking(false);
    ask.focus();
  });
  yes.addEventListener('click', clear);
  asking(false);
  return {
    element,
    stopAsking: () => asking(false),
    show(anything: boolean) {
      element.hidden = !anything;
      if (!anything) asking(false);
    },
  };
}
