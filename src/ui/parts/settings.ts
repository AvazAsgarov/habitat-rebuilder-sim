/** A question about the settings, for every page that asks one. */
import type { Settings } from '../../progress/types';
import type { Question } from '../logic/questions';
import { choice } from './choice';

export interface Setting {
  readonly element: HTMLElement;
  /** Null: no answer is right at the moment. */
  show(settings: Settings | null): void;
}

export function askSetting<T extends string | number>(
  question: Question<T>,
  screen: string,
  change: (part: Partial<Settings>) => void,
): Setting {
  const { element, set } = choice({
    ...question,
    name: `${screen}-${question.id}`,
    onChoose: (value) => change(question.answer(value)),
  });
  return { element, show: (settings) => set(settings && question.read(settings)) };
}
