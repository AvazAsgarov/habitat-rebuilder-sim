import { PerspectiveCamera } from 'three';
import { describe, expect, it } from 'vitest';
import type { Vec3 } from '../../shared/math';
import { CONTAINER } from '../../spec/field';
import { overlap, type Box, type Size } from '../effects/layout';
import { Screen } from '../effects/screen';
import { boxAround, placeNumbers, type NumberPlate } from './numbers';
import type { RoomMark } from './rulers';

const MIDDLE: Vec3 = [-1.2, 0, -1.69];
const PLATE: Size = { halfWidth: 26, halfHeight: 11 };

/** Somebody who looks at the container: degrees around it, degrees up, metres away. */
function screenFrom(around: number, up: number, far: number, width = 1280, height = 720): Screen {
  const camera = new PerspectiveCamera(40, width / height, 0.05, 45);
  const [a, e] = [(around * Math.PI) / 180, (up * Math.PI) / 180];
  camera.position.set(
    MIDDLE[0] + far * Math.cos(e) * Math.sin(a),
    far * Math.sin(e),
    MIDDLE[2] + far * Math.cos(e) * Math.cos(a),
  );
  camera.lookAt(...MIDDLE);
  camera.updateMatrixWorld();
  return new Screen(camera, width, height, false);
}

/** A rule of so many millimetres that begins 38 mm from the middle of the load. */
function rule(x: -1 | 0 | 1, z: -1 | 0 | 1, mm: number): RoomMark {
  const at = (metres: number): Vec3 => [MIDDLE[0] + x * metres, 0.003, MIDDLE[2] + z * metres];
  return { kind: 'room', from: at(0.038), to: at(0.038 + mm / 1000), mm, tight: mm < 20 };
}
const ROOMS = [rule(1, 0, 34), rule(-1, 0, 31), rule(0, 1, 16), rule(0, -1, 40)];

/** Corners of the load that hangs over the container. */
const LOAD = [-0.04, 0.04].flatMap((x) =>
  [0.03, 0.2].flatMap((y) => [-0.04, 0.04].map((z): Vec3 => [MIDDLE[0] + x, y, MIDDLE[2] + z])),
);

const VIEWS = [0, 35, 90, 140, 180, 250, 315].flatMap((around) =>
  [25, 45, 80].map((up) => [around, up] as const),
);

describe('the numbers of the rules', () => {
  it.each(VIEWS)('cover neither the load nor each other, from %i degrees and %i up', (a, up) => {
    const screen = screenFrom(a, up, 0.7);
    const load = boxAround(LOAD, screen);
    const plates = placeNumbers(ROOMS, screen, () => PLATE, [load], []);
    // The smallest room is the news.
    expect(plates[0]!.room.mm).toBe(16);
    plates.forEach((plate, i) => {
      for (const other of [load, ...plates.slice(i + 1)]) expect(overlap(plate, other)).toBe(false);
    });
  });

  it('stand beside the end of their rule, and only the smallest one may stand elsewhere', () => {
    const screen = screenFrom(0, 45, 0.7);
    const load = boxAround(LOAD, screen);
    const everywhere: Box = { x: 640, y: 300, halfWidth: 190, halfHeight: 190 };
    const [first, ...others] = placeNumbers(ROOMS, screen, () => PLATE, [load], []);
    expect(others.length).toBeGreaterThan(0);
    for (const { x, y, room, target } of [first!, ...others]) {
      const end = screen.find(room.to);
      expect(Math.hypot(x - end.x, y - end.y)).toBeLessThan(45);
      expect(target).toBeUndefined();
    }
    const alone = placeNumbers(ROOMS, screen, () => PLATE, [everywhere], []);
    expect(alone).toHaveLength(1);
    const [a, b] = [screen.find(ROOMS[2]!.from), screen.find(ROOMS[2]!.to)];
    expect(alone[0]!.target!.x).toBeCloseTo((a.x + b.x) / 2, 6);
    expect(alone[0]!.target!.y).toBeCloseTo((a.y + b.y) / 2, 6);
  });

  it('come down to the smallest one when the container is small on the screen', () => {
    const count = (far: number): number =>
      placeNumbers(ROOMS, screenFrom(0, 45, far), () => PLATE, [], []).length;
    expect(count(0.7)).toBe(4);
    expect(count(6)).toBe(1);
  });

  it('are all away when the smallest one has no place', () => {
    const screen = screenFrom(0, 45, 0.7);
    const outside: RoomMark = { ...rule(0, 1, 5), from: [9, 0, 9], to: [9, 0, 9.005] };
    expect(placeNumbers([...ROOMS, outside], screen, () => PLATE, [], [])).toEqual([]);
  });

  it('do not jump while something trembles beside them, and come back when there is air', () => {
    const screen = screenFrom(0, 45, 0.7);
    const place = (taken: readonly Box[], last: readonly NumberPlate[]): NumberPlate =>
      placeNumbers([ROOMS[0]!], screen, () => PLATE, taken, last)[0]!;
    const free = place([], []);
    /** A thing whose edge lies so many pixels to the right of that of the free place. */
    const beside = (pixels: number): Box => ({ ...free, x: free.x + 2 * PLATE.halfWidth + pixels });
    const all = (pixels: number): Box[] => [
      beside(pixels),
      // The other places right beside the rule.
      { ...free, halfHeight: 90, halfWidth: 200, x: free.x, y: free.y - 105 },
      { ...free, halfHeight: 90, halfWidth: 200, x: free.x, y: free.y + 105 },
    ];
    const away = place(all(-1), [free]);
    expect(free.target).toBeUndefined();
    expect(away.target).toBeDefined();
    expect(place(all(1), [away]).way).toBe(away.way);
    expect(place([], [away]).way).toBe(free.way);
  });

  it('know how large a thing is on the screen', () => {
    const screen = screenFrom(0, 89.9, 2);
    const half = CONTAINER.topLength / 2;
    const box = boxAround([MIDDLE, [MIDDLE[0] + half, 0, MIDDLE[2]]], screen);
    expect(2 * box.halfWidth).toBeCloseTo(screen.pixels(half, MIDDLE), 0);
  });
});
