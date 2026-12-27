/** A button that asks once, in place. The question stays when something changes in another tab. */
import { button } from './button';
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
  const begin = (): void => {
    asking(true);
    no.focus();
  };
  const stop = (): void => {
    asking(false);
    ask.focus();
  };
  const ask = button('button', begin, words.button);
  const no = button('button', stop, words.no);
  const question = el(
    'p',
    {},
    el('span', {}, words.question),
    button('button button-danger', act, words.yes),
    no,
  );
  const asking = (on: boolean): void => {
    ask.hidden = on;
    question.hidden = !on;
  };
  const element = el('div', { class: 'ask-once' }, ask, question);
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
