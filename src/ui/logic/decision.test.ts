import { describe, expect, test } from 'vitest';
import { choiceLines, headlineOf } from './decision';

const explanation = {
  why: 'Because.',
  choices: [
    { title: 'Cone', points: 100 },
    { title: 'Block', points: 30 },
    { title: 'Nothing', points: 0 },
  ],
};
const lines = (own: number): string[] =>
  choiceLines(explanation, own).map(({ title, points }) => `${title} ${points}`);

describe('the choices', () => {
  test('have the player among them, from the best to the worst', () => {
    expect(lines(50)).toEqual(['Cone 100', 'You 50', 'Block 30', 'Nothing 0']);
    expect(lines(130)).toEqual(['You 130', 'Cone 100', 'Block 30', 'Nothing 0']);
    expect(lines(-50)).toEqual(['Cone 100', 'Block 30', 'Nothing 0', 'You -50']);
  });

  test('put the player before a choice that brings the same', () => {
    expect(lines(100)[0]).toBe('You 100');
    expect(lines(0)).toEqual(['Cone 100', 'Block 30', 'You 0', 'Nothing 0']);
  });

  test('mark the best one and the player', () => {
    const [cone, block, you] = choiceLines(explanation, 0);
    expect(cone).toMatchObject({ isBest: true, isOwn: false });
    expect(block).toMatchObject({ isBest: false, isOwn: false });
    expect(you).toMatchObject({ isBest: false, isOwn: true });
  });
});

test('one headline says how good the decision was', () => {
  expect(headlineOf(3, 0)).toBe('The best decision');
  expect(headlineOf(2, 30)).toBe('Good, but there was a better one');
  expect(headlineOf(1, 10)).toBe('Something else was worth more');
  expect(headlineOf(0, 0)).toBe('That did not pay');
});
