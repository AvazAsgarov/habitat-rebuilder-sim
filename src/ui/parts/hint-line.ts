/** The one line above the keys, with the keys for it. */
import { JOB_NAMES } from '../logic/crew-calls';
import type { Hint } from '../logic/hints';
import { bubble } from './crew-calls';
import { el } from './dom';
import { icon } from './icons';
import { keysInOrder } from './keycaps';

interface HintLine {
  readonly element: HTMLElement;
  set(hint: Hint): void;
}

/** `isCrew`: whoever can do something about it is named in front. */
export function createHintLine(isCrew: () => boolean = () => false): HintLine {
  const element = el('p', { class: 'plate message', hidden: true });
  let shown = '';
  return {
    element,
    set({ text, keys, to, call }) {
      // The same words can ask for other keys: a cone that has fallen over is taken in another way.
      const next = call?.word ?? [text, to, ...keys].join('|');
      if (next === shown) return;
      shown = next;
      element.hidden = !call && text === '';
      if (call) {
        element.replaceChildren(bubble(call), icon('arrowRight'), call.then);
        return;
      }
      element.replaceChildren(
        ...(to && isCrew() ? [el('b', { class: 'job', 'data-owner': to }, JOB_NAMES[to])] : []),
        text,
        ...(keys.length > 0 ? [keysInOrder(keys.map((key) => [key]))] : []),
      );
    },
  };
}

export const spokenHint = ({ text, keys }: Hint): string =>
  [text, keys.join(', ')].join(' ').trim();
