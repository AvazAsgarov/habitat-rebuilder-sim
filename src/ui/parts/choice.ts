/** One question with a few answers: native radio buttons, so the arrow keys work by themselves. */
import { el } from './dom';

export interface Choice<T extends string | number> {
  readonly element: HTMLElement;
  /** Shows a value without reporting it, or that none is chosen. */
  set(value: T | null): void;
}

export interface ChoiceOptions<T extends string | number> {
  /** Unique in the page; the browser groups the buttons by it. */
  readonly name: string;
  readonly class?: string;
  readonly title: string;
  readonly options: readonly {
    readonly value: T;
    readonly label: string;
    /** Explains the chosen answer; a function where the words can change. */
    readonly note?: string | (() => string);
  }[];
  /** Stands there instead of the note of an answer, where the style sheet finds no room for more. */
  readonly noRoom?: string;
  onChoose(value: T): void;
}

export function choice<T extends string | number>(options: ChoiceOptions<T>): Choice<T> {
  const note = el('p', { class: 'choice-note' });
  const explain = (value: T | null): void => {
    const words = options.options.find((option) => option.value === value)?.note ?? '';
    note.textContent = typeof words === 'string' ? words : words();
  };
  const inputs = options.options.map((option) => {
    const input = el('input', { type: 'radio', name: options.name, value: option.value });
    // Not 'change': whoever clicks the answer that is already on has chosen it, too.
    input.addEventListener('click', () => {
      explain(option.value);
      options.onChoose(option.value);
    });
    return { input, option };
  });
  return {
    element: el(
      'fieldset',
      { class: `choice ${options.class ?? ''}`.trim() },
      el('legend', {}, options.title),
      el(
        'div',
        { class: 'choice-row' },
        ...inputs.map(({ input, option }) =>
          el('label', { class: 'taped' }, input, el('span', {}, option.label)),
        ),
      ),
      options.options.some((option) => option.note) ? note : null,
      options.noRoom ? el('p', { class: 'choice-note no-room' }, options.noRoom) : null,
    ),
    set(value) {
      for (const { input, option } of inputs) input.checked = option.value === value;
      explain(value);
    },
  };
}
