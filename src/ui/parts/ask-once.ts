/** A button that asks once, in place. The question stays when something changes in another tab. */
import { el } from './dom';

export interface AskOnce {
  readonly element: HTMLElement;
  stopAsking(): void;
  /** Hidden when there is nothing to lose. */
  show(anything: boolean): void;
}

export function askOnce(
  words: Readonly<Record<'button' | 'question' | 'yes' | 'no', string>>,
  act: () => void,
): AskOnce {
  const ask = el('button', { type: 'button', class: 'button' }, words.button);
  const yes = el('button', { type: 'button', class: 'button button-danger' }, words.yes);
  const no = el('button', { type: 'button', class: 'button' }, words.no);
  const question = el('p', {}, el('span', {}, words.question), yes, no);
  const asking = (on: boolean): void => {
    ask.hidden = on;
    question.hidden = !on;
  };
  const element = el('div', { class: 'ask-once' }, ask, question);
  ask.addEventListener('click', () => {
    asking(true);
    no.focus();
  });
  no.addEventListener('click', () => {
    asking(false);
    ask.focus();
  });
  yes.addEventListener('click', act);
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
