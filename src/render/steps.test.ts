import { expect, it, vi } from 'vitest';
import { allAtOnce, goOn, inPortions, type Steps } from './steps';

function* count(to: number, tick = (): void => {}): Steps<string> {
  for (let i = 0; i < to; i++) {
    tick();
    yield;
  }
  return 'done';
}

it('does a few steps, and goes on later', () => {
  const steps = count(3);
  expect([goOn(steps, 0), goOn(steps, 0), goOn(steps, 0), goOn(steps, 0)]).toEqual([
    ...[null, null, null],
    'done',
  ]);
});

it('does everything at once for whoever cannot wait, also what is begun', () => {
  const steps = count(1000);
  goOn(steps, 0);
  expect(allAtOnce(steps)).toBe('done');
});

it('gives the page its turn after every portion', async () => {
  let now = 0;
  const clock = vi.spyOn(performance, 'now').mockImplementation(() => now);
  let turns = 0;
  const page = setInterval(() => turns++, 1);
  // Forty steps of 10 ms, and a portion is 30 ms long.
  expect(await inPortions(count(40, () => (now += 10)))).toBe('done');
  clearInterval(page);
  clock.mockRestore();
  expect(turns).toBeGreaterThanOrEqual(13);
});
