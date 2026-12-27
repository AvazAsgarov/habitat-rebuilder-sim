/** An answer has to land where the question reads it again, or the page would show an old one. */
import { expect, test } from 'vitest';
import { DEFAULT_SETTINGS } from '../../progress';
import { QUESTIONS } from './questions';

test.each(QUESTIONS)('$title: each answer is kept and shown again', ({ options, read, answer }) => {
  for (const { value } of options) {
    expect(read({ ...DEFAULT_SETTINGS, ...answer(value) })).toBe(value);
  }
});

test('no two questions share their radio buttons', () => {
  const ids = QUESTIONS.map(({ id }) => id);
  expect(new Set(ids).size).toBe(ids.length);
});
