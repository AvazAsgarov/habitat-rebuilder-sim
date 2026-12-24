import { expect, test } from 'vitest';
import { MOST_WAITING, queueUp, showTime, takesOver, type News, type NewsKind } from './news';

const line = (...kinds: NewsKind[]): News<number>[] =>
  kinds.reduce<News<number>[]>(
    (list, kind, content) => queueUp(list, { kind, points: 0, content }),
    [],
  );
const losses = (...points: number[]): News[] =>
  points.map((cost) => ({ kind: 'own-loss', points: cost, content: null }));
const kinds = (list: readonly News[]) => list.map((news) => news.kind);
const numbers = (list: readonly News<number>[]) => list.map((news) => news.content);

test('what the player lost comes first, then the clock, the lead and the bot', () => {
  expect(kinds(line('bot-penalty', 'lead', 'own-loss'))).toEqual([
    'own-loss',
    'lead',
    'bot-penalty',
  ]);
  expect(kinds(line('lead', 'last-seconds'))).toEqual(['last-seconds', 'lead']);
});

test('a step of the path that is done comes before everything else', () => {
  expect(kinds(line('own-loss', 'last-seconds', 'step'))).toEqual([
    'step',
    'own-loss',
    'last-seconds',
  ]);
});

test('the costliest loss is read first and never dropped', () => {
  const waiting = losses(-50, -50, -20, -140, -300).reduce<News[]>(queueUp, []);
  expect(waiting.map(({ points }) => points)).toEqual([-300, -140, -50]);
});

test('equal news keep their order', () => {
  expect(numbers(line('own-loss', 'bot-penalty', 'own-loss'))).toEqual([0, 2, 1]);
});

test('the queue has a limit, and what matters least is dropped', () => {
  const full = line('bot-penalty', 'bot-penalty', 'lead', 'own-loss', 'own-loss');
  expect(full).toHaveLength(MOST_WAITING);
  expect(kinds(full)).toEqual(['own-loss', 'own-loss', 'lead']);
});

test('a new leader replaces an old one that nobody has seen yet', () => {
  expect(numbers(line('lead', 'bot-penalty', 'lead'))).toEqual([2, 1]);
});

test('only something heavier, or a new leader, pushes away what is on display', () => {
  const [small, big] = losses(-50, -300) as [News, News];
  const [bot, lead] = line('bot-penalty', 'lead').reverse() as [News, News];
  expect(takesOver(small, bot)).toBe(true);
  expect(takesOver(small, lead)).toBe(true);
  expect(takesOver(big, small)).toBe(true);
  expect(takesOver(small, small)).toBe(false);
  expect(takesOver(bot, lead)).toBe(false);
  expect(takesOver(lead, lead)).toBe(true);
});

test('when others wait, everything goes faster but stays readable', () => {
  for (const kind of ['own-loss', 'last-seconds', 'lead', 'bot-penalty'] as const) {
    expect(showTime(kind, true)).toBeLessThan(showTime(kind, false));
    expect(showTime(kind, true)).toBeGreaterThanOrEqual(2000);
  }
});
