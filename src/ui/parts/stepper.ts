/** One of a few names that are too long to stand side by side, with an arrow to each side. */
import { walk } from '../logic/walk';
import { el, liveText } from './dom';
import { icon } from './icons';

export interface Stepper {
  readonly element: HTMLElement;
  step(by: 1 | -1): void;
  set(id: string): void;
}

export function createStepper(options: {
  readonly title: string;
  /** What the names are, for whoever only hears the page: "robot of the bot". */
  readonly thing: string;
  readonly names: readonly { readonly id: string; readonly name: string }[];
  onChoose(id: string): void;
  /** False where the keys of a player walk through the names. */
  readonly inTabOrder: boolean;
}): Stepper {
  const { title, thing, names, onChoose, inTabOrder } = options;
  let at = 0;
  const step = (by: 1 | -1): void => onChoose(names[walk(at, by, names.length)]!.id);
  const arrow = (side: 'left' | 'right', which: string, by: 1 | -1): HTMLElement => {
    const label = `${which} ${thing}`;
    const button = el('button', { type: 'button', 'aria-label': label }, icon(side));
    if (!inTabOrder) button.tabIndex = -1;
    button.addEventListener('click', () => step(by));
    return button;
  };
  const name = el('strong', { role: 'status' });
  const setName = liveText(name);
  return {
    element: el(
      'div',
      {
        class: 'choice stepper',
        role: 'group',
        'aria-label': thing[0]!.toUpperCase() + thing.slice(1),
      },
      el('span', { class: 'row-title' }, title),
      el(
        'div',
        { class: 'choice-row' },
        arrow('left', 'Previous', -1),
        name,
        arrow('right', 'Next', 1),
      ),
    ),
    step,
    set(id) {
      at = Math.max(
        0,
        names.findIndex((one) => one.id === id),
      );
      setName(names[at]!.name);
    },
  };
}
