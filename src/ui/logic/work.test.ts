import { describe, expect, test } from 'vitest';
import { whyFewerTrees, type Worker } from './work';

const worker = (
  trees: number,
  trips: number,
  { pieces = trips, lastTripAt = 170, stood = 20, pace = 'full' as Worker['pace'] } = {},
): Worker => ({ trees, pace, work: { trips, pieces, lastTripAt, stood } });

const why = (own: Worker, bot: Worker): string | undefined => whyFewerTrees(own, bot)?.text;

describe('why the bot had more trees', () => {
  test('its robot speed, when the player drives a slower one', () => {
    const own = worker(4, 4, { pieces: 12, pace: 'calm' });
    const bot = worker(7, 7, { pieces: 21 });
    expect(whyFewerTrees(own, bot)).toEqual({
      kind: 'speed',
      text: 'One trip took you 43 seconds, the bot only 24: it drove at Full speed, you at Calm.',
    });
    // At the same speed the time alone has to do.
    expect(why({ ...own, pace: 'full' }, bot)).toBe(
      'One trip took you 43 seconds, the bot only 24.',
    );
  });

  test('the time in which the player stood still, when most of it was lost there', () => {
    const own = worker(4, 12, { stood: 100, pace: 'calm' });
    const bot = worker(6, 18, { stood: 30 });
    expect(whyFewerTrees(own, bot)).toEqual({
      kind: 'stood',
      text: 'One trip took you 14 seconds, the bot only 9: you stood still for 100 seconds, it for 30.',
    });
    // Arms take their time, so a little of it is no reason.
    expect(whyFewerTrees({ ...own, work: { ...own.work, stood: 40 } }, bot)?.kind).toBe('speed');
  });

  test('pieces that came home and are in no tree', () => {
    expect(why(worker(2, 12), worker(4, 12))).toBe(
      'You brought 12 pieces over the bumper, but only 6 are in trees.',
    );
  });

  test('a bigger load, whatever robot carries it', () => {
    expect(why(worker(1, 6), worker(4, 4, { pieces: 12 }))).toBe(
      'The bot brought 3 pieces on each trip, you 1.',
    );
  });

  test('no trip at all', () => {
    expect(why(worker(0, 0), worker(2, 6))).toBe(
      'You brought no piece over the bumper, the bot 6.',
    );
  });
});

test('there is nothing to explain without more trees, or when both were as fast', () => {
  expect(whyFewerTrees(worker(4, 4), worker(4, 9))).toBeNull();
  expect(whyFewerTrees(worker(3, 11), worker(4, 12))).toBeNull();
});
