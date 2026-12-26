import { afterEach, expect, it, vi } from 'vitest';
import { portions } from './breathe';

afterEach(() => vi.restoreAllMocks());

it('takes a break when it is time, and not after every small piece of work', async () => {
  let now = 0;
  vi.spyOn(performance, 'now').mockImplementation(() => now);
  const pauses = vi.spyOn(globalThis, 'setTimeout');
  const rest = portions();
  for (let piece = 0; piece < 20; piece++) {
    now += 10;
    await rest();
  }
  expect(pauses.mock.calls.length).toBe(6);
});
