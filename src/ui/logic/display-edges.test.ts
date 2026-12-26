import { describe, expect, it } from 'vitest';
import { createRig, type Point } from '../../render/cameras';
import { project } from '../../render/testing';
import {
  CONTAINER,
  CONTAINER_SPOTS,
  FIELD_SIZE,
  PLAN,
  rectToWorld,
  WALL_HEIGHT,
  WALL_THICKNESS,
} from '../../spec/field';
import { edgesFromAbove, type DisplaySize } from './display-edges';

type Rect = readonly [left: number, top: number, right: number, bottom: number];

/** Measured in Chrome during a full match, with the keys on the screen. */
const measured = (
  [width, height, rem]: readonly [number, number, number],
  [board, keys, counters, cards]: readonly [number, number, number, number],
): DisplaySize => ({
  ...{ width, height, board, keys, counters, cards },
  ...{ banner: 2.6 * rem, hint: 2.9 * rem },
});
/** Where the news stand: banner and hint, then the card. */
type Place = readonly [news: 'beside' | 'around', card: 'column' | 'line'];
const WINDOWS: readonly (readonly [name: string, place: Place, size: DisplaySize])[] = [
  ['640 x 360', ['beside', 'column'], measured([640, 360, 14], [65, 301, 180, 423])],
  ['1280 x 720', ['beside', 'column'], measured([1280, 720, 16.1], [91, 666, 241, 958])],
  ['1366 x 641', ['beside', 'column'], measured([1366, 641, 15], [85, 591, 225, 1067])],
  ['1920 x 1080', ['beside', 'column'], measured([1920, 1080, 21.1], [119, 1009, 317, 1498])],
  ['1024 x 768', ['around', 'column'], measured([1024, 768, 14.2], [77, 720, 213, 740])],
  ['800 x 900', ['around', 'line'], measured([800, 900, 14], [65, 861, 180, 583])],
];

const RIM = CONTAINER.height;
const containers = CONTAINER_SPOTS.map(({ position: [x, , z] }) =>
  [-1, 1].flatMap((side) =>
    [-1, 1].map((end): Point => [
      x + (side * CONTAINER.topLength) / 2,
      RIM,
      z + (end * CONTAINER.topWidth) / 2,
    ]),
  ),
);
const plots = [PLAN.bluePlot, PLAN.redPlot]
  .map(rectToWorld)
  .map((plot) =>
    [plot.minX, plot.maxX].flatMap((x) => [plot.minZ, plot.maxZ].map((z): Point => [x, 0, z])),
  );
const OUT = FIELD_SIZE / 2 + WALL_THICKNESS;
const rail = [-OUT, OUT].flatMap((x) => [-OUT, OUT].map((z): Point => [x, WALL_HEIGHT, z]));

describe.each(WINDOWS)('from above, in a window of %s', (_, [news, card], size) => {
  const { width, height, board, keys, counters, cards, banner, hint } = size;
  const seen = edgesFromAbove(size);
  const aspect = width / height;
  const subject = { team: 'blue', robot: [0, 0, 0], heading: 0, tool: [0, 0, 0] } as const;
  const pose = createRig('top').update({ ...subject, aspect, covered: seen.edges }, 0);
  /** The part of the picture that shows these points, in pixels. */
  const partOf = (points: readonly Point[]): Rect => {
    const places = points.map((point) => project(pose, aspect, point));
    const xs = places.map(({ x }) => ((x + 1) / 2) * width);
    const ys = places.map(({ y }) => ((1 - y) / 2) * height);
    return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
  };

  it('puts the news where the field can stay larger', () => {
    expect(seen).toMatchObject({ isBeside: news === 'beside', isCardLine: card === 'line' });
  });

  it('hides no container and no Starting Plot behind the display', () => {
    const display: Record<string, Rect> = {
      board: [0, 0, width, board],
      keys: [0, keys, width, height],
    };
    if (news === 'beside') {
      // A long hint takes a second line there.
      display.news = [0, board, counters, board + banner + 2 * hint];
    } else {
      display.banner = [0, board, width, board + banner];
      display.hint = [0, keys - hint, width, keys];
    }
    if (card === 'column') display.card = [cards, board, width, board + 0.2 * height];
    for (const part of [...containers, ...plots]) {
      const [left, top, right, bottom] = partOf(part);
      for (const [name, [x0, y0, x1, y1]] of Object.entries(display)) {
        const isClear = right < x0 || left > x1 || bottom < y0 || top > y1;
        expect(isClear, `${name} at ${partOf(part)}`).toBe(true);
      }
    }
  });

  it('shows the whole field with its rails, and wastes no room', () => {
    const [left, top, right, bottom] = partOf(rail);
    expect(Math.min(left, width - right)).toBeGreaterThan(0);
    expect(top).toBeGreaterThan(board);
    expect(bottom).toBeLessThan(keys);
    const free = seen.isBeside
      ? Math.min(keys - board, cards - counters)
      : Math.min(keys - hint - board - banner, width);
    expect(bottom - top).toBeGreaterThan(0.93 * free);
  });
});
