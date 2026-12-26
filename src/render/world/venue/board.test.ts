import { describe, expect, it } from 'vitest';
import type { SessionStatus } from '../../../modes/types';
import type { TeamScore } from '../../../rules/types';
import { Scoreboard, strokesFor } from './board';

/** What each set of strokes looks like: top, upper right, lower right, bottom, ... middle. */
const SIGNS = new Map(
  Object.entries({
    63: '0',
    6: '1',
    91: '2',
    79: '3',
    102: '4',
    109: '5',
    125: '6',
    7: '7',
  }).concat(Object.entries({ 127: '8', 111: '9', 64: '-', 0: ' ' })),
);
const read = (strokes: readonly number[]): { blue: string; clock: string; red: string } => {
  const text = strokes.map((lit) => SIGNS.get(String(lit))!).join('');
  return { blue: text.slice(0, 5).trim(), clock: text.slice(5, 8), red: text.slice(8).trim() };
};
const score = (total: number): TeamScore => ({ total }) as TeamScore;

describe('the scoreboard', () => {
  it('shows the time and both scores of the status', () => {
    const status = { scores: { blue: score(140), red: score(-25) }, remaining: 137.2 };
    expect(read(strokesFor(status))).toEqual({ blue: '140', clock: '218', red: '-25' });
  });

  it('counts down like the match display: a second is over when it is over', () => {
    const at = (remaining: number | null): string =>
      read(strokesFor({ scores: {}, remaining })).clock;
    expect(at(180)).toBe('300');
    expect(at(59.99)).toBe('100');
    expect(at(59)).toBe('059');
    expect(at(0.01)).toBe('001');
    expect(at(0)).toBe('000');
    expect(at(-3)).toBe('000');
    expect(at(null)).toBe('---');
  });

  it('has a score for each number, and none for a team that does not play', () => {
    for (const total of [0, 5, 99, 1230, -340]) {
      const { blue, red } = read(strokesFor({ scores: { blue: score(total) }, remaining: 1 }));
      expect(blue).toBe(String(total));
      expect(red).toBe('');
    }
  });

  it('shows the moment that it was told last, and is dark without a match', () => {
    const board = new Scoreboard();
    const shown = (): string => {
      const { blue, clock, red } = read(
        board.mesh.material.uniforms['strokes']!.value as readonly number[],
      );
      return `${blue}|${clock}|${red}`;
    };
    const status = (total: number, remaining: number): SessionStatus =>
      ({ scores: { blue: score(total), red: score(0) }, remaining }) as unknown as SessionStatus;
    expect(shown()).toBe('|   |');
    board.show(status(40, 100));
    expect(shown()).toBe('40|140|0');
    // A replay goes back in time.
    board.show(status(10, 150));
    expect(shown()).toBe('10|230|0');
    board.show(null);
    expect(shown()).toBe('|   |');
    board.dispose();
  });
});
