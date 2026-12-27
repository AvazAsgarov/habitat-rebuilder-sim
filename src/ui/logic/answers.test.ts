import { expect, test } from 'vitest';
import { FACINGS } from '../../spec/field';
import { answersOf, BOT_ANSWERS, HELP_ANSWERS, SPEED_ANSWERS } from './answers';
import { FACING_NAMES } from './names';

test('every page offers the same answers in the same order', () => {
  const labels = [HELP_ANSWERS, SPEED_ANSWERS, BOT_ANSWERS].map((answers) =>
    answers.map(({ label }) => label),
  );
  expect(labels).toEqual([
    ['Easy', 'Medium', 'Hard'],
    ['Calm', 'Normal', 'Full'],
    ['Rookie', 'Regular', 'Champion'],
  ]);
});

test('an answer brings the value for the settings', () => {
  expect(answersOf(FACINGS, FACING_NAMES)).toEqual([
    { value: 'containers', label: 'Containers' },
    { value: 'nursery', label: 'Nursery' },
  ]);
});
