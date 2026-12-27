import { expect, test } from 'vitest';
import { NEWS_SECONDS, Speech } from './speech';

const listen = () => {
  const heard: string[] = [];
  return { heard, speech: new Speech((text) => heard.push(text)) };
};
const [DRIVE, SET, PRICE] = [
  'Drive to a flat block.',
  'Set it in.',
  '1 rewind. Practice: no best score',
];

test('each line is said once, and an empty one never', () => {
  const { heard, speech } = listen();
  for (const [now, line] of [DRIVE, DRIVE, '', DRIVE, SET, DRIVE].entries()) speech.line(line, now);
  expect(heard).toEqual([DRIVE, SET, DRIVE]);
});

test('the next line waits until the news is read', () => {
  const { heard, speech } = listen();
  speech.line(DRIVE, 0);
  // Going back changes both in the same picture.
  speech.news(PRICE, 10);
  speech.line(SET, 10);
  speech.line(SET, 10 + NEWS_SECONDS - 0.1);
  expect(heard).toEqual([DRIVE, PRICE]);
  speech.line(SET, 10 + NEWS_SECONDS);
  expect(heard).toEqual([DRIVE, PRICE, SET]);
});

test('a line that news has pushed away at once comes again, one that was heard does not', () => {
  const { heard, speech } = listen();
  speech.line(DRIVE, 0);
  speech.news('You: 30 points.', 5);
  speech.line(DRIVE, 5 + NEWS_SECONDS);
  expect(heard).toEqual([DRIVE, 'You: 30 points.']);
  speech.line(SET, 20);
  speech.news('You: 60 points.', 20);
  speech.line(SET, 20 + NEWS_SECONDS);
  expect(heard.slice(2)).toEqual([SET, 'You: 60 points.', SET]);
});

test('news that ends with the line does not say it twice', () => {
  const { heard, speech } = listen();
  speech.news(`Step 1 done. ${SET}`, 0, SET);
  speech.line(SET, NEWS_SECONDS);
  expect(heard).toEqual([`Step 1 done. ${SET}`]);
});
