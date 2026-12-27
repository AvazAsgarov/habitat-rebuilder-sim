/** Every take of the films: which match, which moment, which camera. */
import type { Take } from './take';
import { LESSON_TAKES } from './takes/lesson';
import { LOOP_TAKES } from './takes/loops';
import { TRAILER_TAKES } from './takes/trailer';

export const SCENES: Readonly<Record<string, Take>> = {
  ...TRAILER_TAKES,
  ...LOOP_TAKES,
  ...LESSON_TAKES,
};
