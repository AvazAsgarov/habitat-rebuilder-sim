/**
 * Questions with a few answers each, one below the other, for somebody who has only the keys of a
 * robot: forward and back go from row to row, left and right change the answer.
 */
import type { RobotDefinition } from '../../robots/types';
import { walk } from '../logic/walk';
import { choice } from './choice';
import { el } from './dom';
import { createStepper } from './stepper';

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

export const robotRow = (
  robots: readonly RobotDefinition[],
  onChoose: (robotId: string) => void,
): AnswerRow<string> =>
  createStepper({
    ...{ title: 'Robot', thing: 'robot', names: robots, onChoose },
    // The keys of a person change it, as in the other rows.
    inTabOrder: false,
  });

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
    // Whoever changes a row has to see it, also in a window that shows only a part of the page.
    rows[at]!.element.scrollIntoView({ block: 'nearest' });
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
