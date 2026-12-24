import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import type { News, NewsKind } from '../logic/news';
import { createNewsDesk } from './news-desk';

/** What stands on the display, as a player would see it. */
let onDisplay: string[] = [];
let mostAtOnce = 0;
const createDesk = () =>
  createNewsDesk<string>({
    show({ content }) {
      onDisplay.push(content);
      mostAtOnce = Math.max(mostAtOnce, onDisplay.length);
    },
    leave: () => {},
    empty: () => (onDisplay = []),
  });
const news = (kind: NewsKind, content: string): News<string> => ({ kind, content });
const wait = (seconds: number) => vi.advanceTimersByTime(seconds * 1000);

beforeEach(() => {
  onDisplay = [];
  mostAtOnce = 0;
  vi.useFakeTimers();
  vi.stubGlobal('window', globalThis);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

test('two news never stand on the display together, and it is empty in the end', () => {
  const desk = createDesk();
  desk.add(news('bot-penalty', 'bot pays'));
  desk.add(news('lead', 'you lead'));
  desk.add(news('own-penalty', 'you pay'));
  expect(onDisplay).toEqual(['bot pays']);
  wait(2.3);
  expect(onDisplay).toEqual(['you pay']);
  wait(2.3);
  expect(onDisplay).toEqual(['you lead']);
  wait(10);
  expect(onDisplay).toEqual([]);
  expect(mostAtOnce).toBe(1);
});

test('a pause does not use up the time to read a card', () => {
  const desk = createDesk();
  desk.add(news('own-penalty', 'you pay'));
  wait(4);
  desk.pause();
  wait(60);
  expect(onDisplay).toEqual(['you pay']);
  desk.resume();
  wait(0.4);
  expect(onDisplay).toEqual(['you pay']);
  wait(0.4);
  expect(onDisplay).toEqual([]);
});

test('what happens in the moment of a pause is shown after it', () => {
  const desk = createDesk();
  desk.pause();
  desk.add(news('lead', 'you lead'));
  wait(5);
  expect(onDisplay).toEqual([]);
  desk.resume();
  expect(onDisplay).toEqual(['you lead']);
});

test('a new match begins without news of the old one', () => {
  const desk = createDesk();
  desk.add(news('own-penalty', 'old'));
  desk.add(news('own-penalty', 'older news that waits'));
  desk.clear();
  wait(20);
  expect(onDisplay).toEqual([]);
  desk.add(news('lead', 'you lead'));
  expect(onDisplay).toEqual(['you lead']);
});
