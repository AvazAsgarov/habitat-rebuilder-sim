import { expect, test } from 'vitest';
import { createRandom } from '../../shared/random';
import { passes, PLATE, placeCounts, type CountPlate } from './counting';
import { overlap, type Box, type Room } from './layout';

const ROOM: Room = { left: 8, right: 1272, top: 96, bottom: 624 };
const TALL = 24;

const piece = (x: number, y: number, size = 30): Box => ({
  ...{ x, y, halfWidth: size, halfHeight: size },
});
const plateOf = ({ x, y }: CountPlate, tall = TALL): Box => piece(x, y, PLATE * tall);

/** Everything that keeps a player from reading which number belongs to which piece. */
function faults(plates: readonly CountPlate[], pieces: readonly Box[], tall = TALL): string[] {
  const boxes = plates.map((plate) => plateOf(plate, tall));
  return boxes.flatMap((box, i) => {
    const { target } = plates[i]!;
    const others = boxes.map((_, k) => k).filter((k) => k !== i);
    return [
      ...others.filter((k) => k > i && overlap(box, boxes[k]!)).map((k) => `${i} lies over ${k}`),
      ...pieces.flatMap((one, k) => (overlap(box, one) ? [`${i} hides piece ${k}`] : [])),
      ...others
        .filter((k) => target && passes({ from: box, to: target }, boxes[k]!))
        .map((k) => `the line of ${i} runs under ${k}`),
    ];
  });
}

const isInside = ({ x, y, halfWidth, halfHeight }: Box, room: Room): boolean =>
  Math.min(x - halfWidth - room.left, room.right - x - halfWidth) >= -1e-6 &&
  Math.min(y - halfHeight - room.top, room.bottom - y - halfHeight) >= -1e-6;

test('a piece that lies alone has its number right over it', () => {
  const pieces = [piece(300, 300, 20), piece(500, 320, 20)];
  const plates = placeCounts(pieces, TALL, 1, ROOM);
  expect(plates.map(({ x }) => x)).toEqual([300, 500]);
  expect(plates.every(({ target }) => target === undefined)).toBe(true);
  expect(faults(plates, pieces)).toEqual([]);
});

test.each([1, -1] as const)('a full hand has its numbers in a column, side %i', (side) => {
  // Four pieces on top of each other. The last one that was taken is the lowest.
  const [a, b, c, d] = [260, 300, 320, 340].map((y) => piece(600, y)) as [Box, Box, Box, Box];
  const pieces = [c, piece(900, 500), a, d, b];
  const plates = placeCounts(pieces, TALL, side, ROOM);
  const column = plates.filter(({ target }) => target);
  expect(column).toHaveLength(4);
  expect(plates[1]!.target).toBeUndefined();
  expect(new Set(column.map(({ x }) => x)).size).toBe(1);
  expect(side * (column[0]!.x - 600)).toBeGreaterThan(30 + PLATE * TALL);
  expect(faults(plates, pieces)).toEqual([]);
  // No line crosses another one.
  const down = [...column].sort((one, other) => one.y - other.y);
  expect(down.map(({ target }) => target!.y)).toEqual([260, 300, 320, 340]);
});

test('the column of two pieces leaves the third one free that lies beside them', () => {
  // Seen in a match: the column covered the cone, and the number of the cone the column.
  const pieces = [
    piece(583, 294, 13),
    piece(585, 284, 13),
    piece(635, 310, 18),
    piece(315, 206, 20),
  ];
  const plates = placeCounts(pieces, TALL, 1, ROOM);
  expect(faults(plates, pieces)).toEqual([]);
  expect(plates.map(({ target }) => target !== undefined)).toEqual([true, true, false, false]);
});

test('a number stays in the picture, and clear of the card', () => {
  const card: Box = { x: 230, y: 580, halfWidth: 220, halfHeight: 44 };
  const pieces = [
    ...[100, 110, 120, 130].map((y) => piece(20, y)),
    ...[piece(300, 560, 10), piece(900, 90, 20)],
  ];
  const plates = placeCounts(pieces, TALL, -1, ROOM, [card]);
  expect(faults(plates, pieces)).toEqual([]);
  for (const box of plates.map((plate) => plateOf(plate))) {
    expect(isInside(box, ROOM)).toBe(true);
    expect(overlap(box, card)).toBe(false);
  }
});

/** Free parts of the picture, height of the text and size of a piece in the smallest and a big window. */
test.each([
  ['640x360', { left: 8, right: 460, top: 66, bottom: 245 }, 15, [5, 14]],
  ['1366x641', { left: 8, right: 1040, top: 96, bottom: 505 }, 23, [9, 30]],
  ['1920x1080', { left: 8, right: 1500, top: 96, bottom: 930 }, 36, [14, 60]],
] as const)(
  'wherever the pieces lie, every number can be read, %s',
  (_, room, tall, [least, most]) => {
    const random = createRandom(20271);
    const within = (from: number, to: number): number => from + random() * (to - from);
    const bad: string[] = [];
    for (let round = 0; round < 400; round++) {
      // Half of them lie together like after a fall, the others anywhere.
      const heap = [within(room.left, room.right), within(room.top, room.bottom)] as const;
      const pieces = Array.from({ length: 4 + Math.floor(random() * 4) }, (_, i): Box => {
        const [x, y] =
          i % 2 === 0
            ? [within(room.left, room.right), within(room.top, room.bottom)]
            : heap.map((at) => at + within(-2, 2) * tall);
        return { x: x!, y: y!, halfWidth: within(least, most), halfHeight: within(least, most) };
      });
      const plates = placeCounts(pieces, tall, random() < 0.5 ? 1 : -1, room);
      expect(plates).toHaveLength(pieces.length);
      expect(plates.every((plate) => isInside(plateOf(plate, tall), room))).toBe(true);
      bad.push(...faults(plates, pieces, tall).map((fault) => `round ${round}: ${fault}`));
    }
    expect(bad).toEqual([]);
  },
);
