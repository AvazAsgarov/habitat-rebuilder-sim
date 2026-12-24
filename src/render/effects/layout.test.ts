import { describe, expect, it } from 'vitest';
import { createRandom } from '../../shared/random';
import { chooseSide, overlap, placeSign, type Box, type Wish } from './layout';

const ROOM = { left: 8, right: 632, top: 66, bottom: 294 };
const wish = (x: number, y: number): Wish => ({ x, y, gap: 15, halfWidth: 40, halfHeight: 18 });
const isInside = ({ x, y, halfWidth, halfHeight }: Box): boolean =>
  x - halfWidth >= ROOM.left &&
  x + halfWidth <= ROOM.right &&
  y - halfHeight >= ROOM.top &&
  y + halfHeight <= ROOM.bottom;

describe('room for the signs', () => {
  it('is beside the place, on the chosen side', () => {
    expect(placeSign(wish(300, 150), 1, [], ROOM)).toMatchObject({ x: 355, y: 150 });
    expect(placeSign(wish(300, 150), -1, [], ROOM)).toMatchObject({ x: 245, y: 150 });
  });

  it('is on the other side where the picture ends', () => {
    expect(chooseSide(wish(300, 150), 1, [], ROOM)).toBe(1);
    expect(chooseSide(wish(600, 150), 1, [], ROOM)).toBe(-1);
    expect(chooseSide(wish(20, 150), -1, [], ROOM)).toBe(1);
  });

  it('is always there for four signs, wherever they are, and nothing covers anything', () => {
    const random = createRandom(3);
    for (let round = 0; round < 500; round++) {
      const boxes: Box[] = [];
      const [x, y] = [random() * 700 - 30, random() * 400 - 20];
      for (let i = 0; i < 4; i++) {
        const next = wish(x + random() * 60, y + random() * 60);
        const box = placeSign(next, chooseSide(next, 1, boxes, ROOM), boxes, ROOM);
        expect(isInside(box)).toBe(true);
        for (const other of boxes) expect(overlap(box, other)).toBe(false);
        boxes.push(box);
      }
    }
  });

  it('changes by small steps: a sign that rises stops below another one', () => {
    const above: Box = { x: 350, y: 100, halfWidth: 40, halfHeight: 18 };
    let pushed = 0;
    let last = 200;
    for (let y = 200; y > 60; y -= 3) {
      const box = placeSign(wish(300, y + pushed), 1, [above], ROOM);
      pushed = box.y - y;
      expect(Math.abs(box.y - last)).toBeLessThan(7);
      expect(overlap(box, above)).toBe(false);
      last = box.y;
    }
    expect(last).toBeGreaterThan(130);
  });
});
