import { expect, test } from 'vitest';
import { PLATE, placeCounts, type Counted } from './counting';
import { overlap, type Box } from './layout';

const ROOM = { left: 8, right: 1272, top: 96, bottom: 624 };
const TALL = 24;
const HALF = PLATE * TALL;
const box = ({ x, y }: { x: number; y: number }): Box => ({
  ...{ x, y, halfWidth: HALF, halfHeight: HALF },
});

test('a piece that lies alone has its number right over it', () => {
  const pieces: Counted[] = [
    { x: 300, y: 300, reach: 20 },
    { x: 500, y: 320, reach: 20 },
  ];
  const plates = placeCounts(pieces, TALL, 1, ROOM);
  expect(plates.map(({ x }) => x)).toEqual([300, 500]);
  plates.forEach(({ y, target }, i) => {
    expect(y + HALF).toBeLessThanOrEqual(pieces[i]!.y - pieces[i]!.reach);
    expect(target).toBeUndefined();
  });
});

test.each([1, -1] as const)('a full hand has its numbers in a column, side %i', (side) => {
  // Four pieces on top of each other. The last one that was taken is the lowest.
  const hand: Counted[] = [260, 300, 320, 340].map((y) => ({ x: 600, y, reach: 30 }));
  const alone: Counted = { x: 900, y: 500, reach: 30 };
  const plates = placeCounts([hand[2]!, alone, hand[0]!, hand[3]!, hand[1]!], TALL, side, ROOM);
  const column = plates.filter(({ target }) => target);
  expect(column).toHaveLength(4);
  expect(plates[1]!.target).toBeUndefined();
  for (const [i, plate] of column.entries()) {
    expect(side * (plate.x - 600)).toBeGreaterThan(30 + HALF);
    for (const other of column.slice(i + 1)) expect(overlap(box(plate), box(other))).toBe(false);
  }
  // No line crosses another one.
  const down = [...column].sort((a, b) => a.y - b.y);
  expect(down.map(({ target }) => target!.y)).toEqual([260, 300, 320, 340]);
});

test('the column stays in the picture', () => {
  const hand: Counted[] = [100, 110, 120, 130].map((y) => ({ x: 20, y, reach: 30 }));
  for (const { x, y } of placeCounts(hand, TALL, -1, ROOM)) {
    expect(x - HALF).toBeGreaterThanOrEqual(ROOM.left);
    expect(y - HALF).toBeGreaterThanOrEqual(ROOM.top);
  }
});
