import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import type { News, NewsKind } from '../logic/news';
import { createNewsDesk } from './news-desk';

/** What stands on the display, as a player would see it. */
let onDisplay: string[] = [];
let mostAtOnce = 0;
let untrue: string[] = [];
const createDesk = () =>
  createNewsDesk<string>({
    isTrue: ({ content }) => !untrue.includes(content),
    show({ content }) {
      onDisplay.push(content);
      mostAtOnce = Math.max(mostAtOnce, onDisplay.length);
    },
    leave: () => {},
    empty: () => (onDisplay = []),
  });
const news = (kind: NewsKind, content: string, points = 0): News<string> => ({
  kind,
  points,
  content,
});
const loss = (points: number): News<string> => news('own-loss', `${points}`, points);
const wait = (seconds: number) => vi.advanceTimersByTime(seconds * 1000);

beforeEach(() => {
  onDisplay = [];
  untrue = [];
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
  desk.add(news('lead', 'you lead'));
  desk.add(news('bot-penalty', 'bot pays'));
  expect(onDisplay).toEqual(['you lead']);
  wait(2.3);
  expect(onDisplay).toEqual(['bot pays']);
  wait(10);
  expect(onDisplay).toEqual([]);
  expect(mostAtOnce).toBe(1);
});

test('what the player lost does not wait behind news about the bot', () => {
  const desk = createDesk();
  desk.add(news('bot-penalty', 'bot pays'));
  wait(0.1);
  desk.add(loss(-100));
  expect(onDisplay).toEqual(['-100']);
  expect(mostAtOnce).toBe(1);
  wait(10);
  expect(onDisplay).toEqual([]);
});

test('the costliest loss comes first, and one that nobody could read yet comes back', () => {
  const desk = createDesk();
  for (const points of [-50, -20, -50, -300]) desk.add(loss(points));
  const read: string[] = [];
  for (let i = 0; i < 4; i++) {
    read.push(...onDisplay);
    wait(2.3);
  }
  expect(read).toEqual(['-300', '-50', '-50', '-20']);
});

test('a loss that was read does not come back', () => {
  const desk = createDesk();
  desk.add(loss(-50));
  wait(2.5);
  desk.add(loss(-300));
  expect(onDisplay).toEqual(['-300']);
  wait(4.8);
  expect(onDisplay).toEqual([]);
});

test('a lead that is lost again is neither shown nor kept', () => {
  const desk = createDesk();
  desk.add(loss(-50));
  desk.add(news('lead', 'you lead'));
  untrue = ['you lead'];
  wait(2.3);
  expect(onDisplay).toEqual([]);

  untrue = [];
  desk.add(news('lead', 'you lead'));
  desk.check();
  expect(onDisplay).toEqual(['you lead']);
  untrue = ['you lead'];
  desk.check();
  wait(0.3);
  expect(onDisplay).toEqual([]);
});

test('a pause does not use up the time to read a card', () => {
  const desk = createDesk();
  desk.add(loss(-50));
  wait(4);
  desk.pause();
  wait(60);
  expect(onDisplay).toEqual(['-50']);
  desk.resume();
  wait(0.4);
  expect(onDisplay).toEqual(['-50']);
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
  desk.add(loss(-50));
  desk.add(loss(-20));
  desk.clear();
  wait(20);
  expect(onDisplay).toEqual([]);
  desk.add(news('lead', 'you lead'));
  expect(onDisplay).toEqual(['you lead']);
});
