/** Hints that stop as soon as the player has done once what they say. */
import { read, write } from './storage';

const NAME = 'known-hints';

export type Hint = 'turn-picture';

const known = (): readonly unknown[] => {
  const stored = read(NAME);
  return Array.isArray(stored) ? stored : [];
};

export const isKnown = (hint: Hint): boolean => known().includes(hint);

export function markKnown(hint: Hint): void {
  if (!isKnown(hint)) write(NAME, [...known(), hint]);
}
