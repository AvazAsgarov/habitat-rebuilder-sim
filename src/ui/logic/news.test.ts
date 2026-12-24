import { expect, test } from 'vitest';
import { MOST_WAITING, queueUp, showTime, type News, type NewsKind } from './news';

const line = (...kinds: NewsKind[]): News<number>[] =>
  kinds.reduce<News<number>[]>((list, kind, content) => queueUp(list, { kind, content }), []);
const kinds = (list: readonly News[]) => list.map((news) => news.kind);
const numbers = (list: readonly News<number>[]) => list.map((news) => news.content);

test('the player\u2019s own penalties come first, then the clock, the lead and the bot', () => {
  expect(kinds(line('bot-penalty', 'lead', 'own-penalty'))).toEqual([
    'own-penalty',
    'lead',
    'bot-penalty',
  ]);
  expect(kinds(line('lead', 'last-seconds'))).toEqual(['last-seconds', 'lead']);
});

test('equal news keep their order', () => {
  expect(numbers(line('own-penalty', 'bot-penalty', 'own-penalty'))).toEqual([0, 2, 1]);
});

test('the queue has a limit, and what matters least is dropped', () => {
  const full = line('bot-penalty', 'bot-penalty', 'lead', 'own-penalty', 'own-penalty');
  expect(full).toHaveLength(MOST_WAITING);
  expect(kinds(full)).toEqual(['own-penalty', 'own-penalty', 'lead']);
});

test('a new leader replaces an old one that nobody has seen yet', () => {
  expect(numbers(line('lead', 'bot-penalty', 'lead'))).toEqual([2, 1]);
});

test('when others wait, everything goes faster but stays readable', () => {
  for (const kind of ['own-penalty', 'last-seconds', 'lead', 'bot-penalty'] as const) {
    expect(showTime(kind, true)).toBeLessThan(showTime(kind, false));
    expect(showTime(kind, true)).toBeGreaterThanOrEqual(2000);
  }
});
