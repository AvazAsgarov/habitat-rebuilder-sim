/**
 * Steps of the learning path that were reached in the middle of a match. The display says so at that
 * moment, and nothing may take it back: no piece that falls later, no match that is left early.
 */
import { onOtherTab, read, remove, write } from './storage';

const NAME = 'steps';

/** The ids, in the order in which they were reached. */
export function loadSteps(): string[] {
  const stored = read(NAME);
  return Array.isArray(stored) ? stored.filter((id) => typeof id === 'string') : [];
}

/** Adds a step and returns them all. What the browser cannot keep comes in again as `known`. */
export function keepStep(id: string, known: readonly string[] = []): string[] {
  const steps = [...new Set([...loadSteps(), ...known, id])];
  write(NAME, steps);
  return steps;
}

export const clearSteps = (): void => remove(NAME);

/** Reports the steps again whenever another tab has reached one or deleted them all. */
export const followSteps = (changed: (steps: string[]) => void): void =>
  onOtherTab(NAME, () => changed(loadSteps()));
