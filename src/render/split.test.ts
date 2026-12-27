import { describe, expect, it } from 'vitest';
import { GAP, Split } from './split';

const WIDTH = 1367;

describe('the split of the window', () => {
  it('gives one player everything', () => {
    const split = new Split();
    split.begin(1);
    expect(split.parts(WIDTH)).toEqual([{ left: 0, width: WIDTH, from: 0, to: WIDTH }]);
    expect(split.playerAt(WIDTH - 1, WIDTH)).toBe(0);
    split.grow(0, false);
    expect(split.parts(WIDTH)).toHaveLength(1);
  });

  it('gives two players equal halves beside a line', () => {
    const split = new Split();
    split.begin(2);
    const [left, right] = split.parts(1366);
    expect(left).toEqual({ left: 0, width: 681, from: 0, to: 681 });
    expect(right).toEqual({ left: 681 + GAP, width: 681, from: 681 + GAP, to: 1366 });
    expect([0, 682, 684, 1365].map((x) => split.playerAt(x, 1366))).toEqual([0, 0, 1, 1]);
  });

  it.each([0, 1])('lets the half of the winner fill the window (player %i)', (winner) => {
    const split = new Split();
    split.begin(2);
    const loser = 1 - winner;
    const before = split.parts(WIDTH);
    split.grow(winner, false);
    let seen = before[winner]!.width;
    for (let t = 0; t < 2; t += 1 / 60) {
      split.update(1 / 60);
      const parts = split.parts(WIDTH);
      const { left, width, from, to } = parts[winner]!;
      expect(width).toBeGreaterThanOrEqual(seen);
      expect([left, left + width]).toEqual([from, to]);
      // The line goes over the other picture, which does not move.
      expect(parts[loser]).toMatchObject({
        left: before[loser]!.left,
        width: before[loser]!.width,
      });
      expect(parts[1]!.from - parts[0]!.to).toBe(GAP);
      seen = width;
    }
    const [mine, other] = [split.parts(WIDTH)[winner]!, split.parts(WIDTH)[loser]!];
    expect(mine).toEqual({ left: 0, width: WIDTH, from: 0, to: WIDTH });
    expect(other.to).toBeLessThanOrEqual(other.from);
    expect([0, WIDTH].map((x) => split.playerAt(x, WIDTH))).toEqual([winner, winner]);
    split.begin(2);
    expect(split.parts(WIDTH)).toEqual(before);
  });

  it('does it at once for whoever wants less motion', () => {
    const split = new Split();
    split.begin(2);
    split.grow(1, true);
    expect(split.parts(WIDTH)[1]!.width).toBe(WIDTH);
  });
});
