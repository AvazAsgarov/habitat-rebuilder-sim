import { describe, expect, test } from 'vitest';
import { shots } from './edit/trailer/shots';
import { beginOf, pageOf, type Shot } from './page';
import { SCENES } from './stage/scenes';

const FILM: readonly Shot[] = [
  { take: 'one', seconds: 2, words: [{ text: 'Hello', from: 0.5, to: 2.5 }] },
  { take: 'two', seconds: 1.1 },
  { take: 'three', seconds: 2.2, ending: { from: 0.4, name: 'A', address: 'B', note: 'C' } },
];
const numbers = (page: string, name: string): number[] =>
  [...page.matchAll(new RegExp(`${name}="([\\d.]+)"`, 'g'))].map(([, value]) => Number(value));

describe('a film out of shots', () => {
  test('every shot begins where the one before it ends', () => {
    expect(FILM.map(({ take }) => beginOf(FILM, take))).toEqual([0, 2, 3.1]);
    expect(() => beginOf(FILM, 'four')).toThrow('No shot shows four');
  });

  test('the film is as long as its shots, and nothing stays on the picture after them', () => {
    const page = pageOf('Test', FILM);
    const [total, ...long] = numbers(page, 'data-duration');
    const [, ...start] = numbers(page, 'data-start');
    expect(total).toBe(5.3);
    start.forEach((from, i) => expect(from + long[i]!).toBeLessThanOrEqual(5.3 + 1e-9));
  });

  test('a film may leave out the middle of a take', () => {
    const twice = [
      { take: 'one', seconds: 2 },
      { take: 'one', skip: 3, seconds: 1.5 },
    ];
    const page = pageOf('Test', twice);
    expect(numbers(page, 'data-media-start')).toEqual([0, 3]);
    expect(numbers(page, 'data-start').slice(1)).toEqual([0, 2]);
    // The page finds each piece by its name.
    const names = [...page.matchAll(/ id="([^"]+)"/g)].map(([, name]) => name);
    expect(new Set(names).size).toBe(names.length);
  });

  test('words that stay longer than the film are a mistake', () => {
    const late = [{ take: 'one', seconds: 2, words: [{ text: 'Late', from: 1, to: 2.1 }] }];
    expect(() => pageOf('Test', late)).toThrow('"Late" stays longer than the film');
  });
});

describe('the trailer', () => {
  test('is about a minute long and shows takes that exist and are long enough', () => {
    const total = shots.reduce((all, { seconds }) => all + seconds, 0);
    expect(total).toBeGreaterThan(50);
    expect(total).toBeLessThan(65);
    for (const { take, seconds, skip = 0 } of shots)
      expect(SCENES[take]?.seconds, take).toBeGreaterThanOrEqual(skip + seconds);
  });

  test('says one thing at a time, long enough to read it', () => {
    const lines = shots.flatMap(({ take, words = [] }) =>
      words.map(({ text, from, to }) => {
        const begin = beginOf(shots, take);
        return { text, from: begin + from, to: begin + to };
      }),
    );
    lines.forEach(({ text, from, to }, i) => {
      // Half a second to see that there is something, and a second for six words.
      expect(to - from, text).toBeGreaterThan(0.5 + text.split(' ').length / 6);
      if (i > 0) expect(from, text).toBeGreaterThanOrEqual(lines[i - 1]!.to);
    });
  });
});
