import { expect, test } from 'vitest';
import { clockOn } from '../src/render/world/venue/board';
import { formatClock } from '../src/ui/logic/format';

/** Physics steps in a second. */
const RATE = 120;

test('the scoreboard in the hall and the match display show the same time', () => {
  const seen = new Map<string, string>();
  for (let steps = 180 * RATE; steps >= 0; steps--) {
    const remaining = steps / RATE;
    const display = formatClock(remaining);
    const board = clockOn(remaining).join(' ');
    // One picture of the board belongs to one time on the display, and no two times look the same.
    expect(seen.get(display) ?? board).toBe(board);
    seen.set(display, board);
  }
  expect(new Set(seen.values()).size).toBe(181);
});
