/**
 * Questions with a few answers each, one below the other, for somebody who has only the keys of a
 * robot: forward and back go from row to row, left and right change the answer.
 */
import type { RobotDefinition } from '../../robots/types';
import { walk } from '../logic/walk';
import { choice } from './choice';
import { el, liveText } from './dom';
import { icon } from './icons';

export interface Row {
  readonly element: HTMLElement;
  /** The answer after this one, or before it. */
  step(by: 1 | -1): void;
}

export interface AnswerRow<T> extends Row {
  set(value: T): void;
}

export function choiceRow<T extends string>(
  name: string,
  title: string,
  answers: readonly (readonly [value: T, label: string])[],
  onChoose: (value: T) => void,
): AnswerRow<T> {
  let at = 0;
  const radios = choice<T>({
    name,
    title,
    options: answers.map(([value, label]) => ({ value, label })),
    onChoose,
  });
  // On this page the arrow keys belong to a person, so the radio buttons are for the mouse.
  for (const input of radios.element.querySelectorAll('input')) input.tabIndex = -1;
  return {
    element: radios.element,
    step: (by) => onChoose(answers[walk(at, by, answers.length)]![0]),
    set(value) {
      at = answers.findIndex(([one]) => one === value);
      radios.set(value);
    },
  };
}

/** The names are too long to stand side by side. */
export function robotRow(
  robots: readonly RobotDefinition[],
  onChoose: (robotId: string) => void,
): AnswerRow<string> {
  let at = 0;
  const step = (by: 1 | -1): void => onChoose(robots[walk(at, by, robots.length)]!.id);
  const arrow = (side: 'left' | 'right', label: string, by: 1 | -1): HTMLElement => {
    const button = el('button', { type: 'button', tabindex: -1, 'aria-label': label }, icon(side));
    button.addEventListener('click', () => step(by));
    return button;
  };
  const name = el('strong', { role: 'status' });
  const setName = liveText(name);
  return {
    element: el(
      'div',
      { class: 'choice robot-row', role: 'group', 'aria-label': 'Robot' },
      el('span', { class: 'row-title' }, 'Robot'),
      el(
        'div',
        { class: 'choice-row' },
        arrow('left', 'Previous robot', -1),
        name,
        arrow('right', 'Next robot', 1),
      ),
    ),
    step,
    set(robotId) {
      at = Math.max(
        0,
        robots.findIndex(({ id }) => id === robotId),
      );
      setName(robots[at]!.name);
    },
  };
}

export interface Rows {
  readonly element: HTMLElement;
  /** One row down, or up. */
  move(by: 1 | -1): void;
  step(by: 1 | -1): void;
}

/** One row is marked: that is where the keys work. Hidden rows are skipped. */
export function createRows(rows: readonly Row[]): Rows {
  let at = 0;
  const mark = (): void =>
    rows.forEach(({ element }, index) => element.classList.toggle('is-here', index === at));
  const move = (by: 1 | -1): void => {
    do at = walk(at, by, rows.length);
    while (rows[at]!.element.hidden);
    mark();
  };
  mark();
  return {
    element: el('div', { class: 'rows in-rows' }, ...rows.map(({ element }) => element)),
    move,
    step(by) {
      if (rows[at]!.element.hidden) return move(1);
      rows[at]!.step(by);
    },
  };
}
