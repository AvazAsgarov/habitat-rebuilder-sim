/** Buttons that show the key that does the same. */
import { button, withoutFocus } from '../../parts/button';
import { el, type Child } from '../../parts/dom';
import { keycap } from '../../parts/keycaps';

export const keyButton = (
  look: string,
  key: string,
  act: () => void,
  ...content: readonly Child[]
): HTMLButtonElement => withoutFocus(button(look, act, ...content, keycap(key)));

/** The one main action of a stage, with its key on the yellow lid. */
export const mainKeyButton = (label: string | Node, key: string, act: () => void) =>
  withoutFocus(
    button(
      'main-button judge-main',
      act,
      el('span', { class: 'lid' }, el('span', {}, label), keycap(key)),
    ),
  );
