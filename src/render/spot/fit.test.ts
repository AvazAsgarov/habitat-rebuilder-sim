import { describe, expect, test } from 'vitest';
import type { Vec3 } from '../../shared/math';
import { createRandom } from '../../shared/random';
import type { Subject } from '../cameras';
import { project } from '../testing';
import type { Edges } from '../types';
import { FARTHEST, fitOf, FOV } from './fit';
import { LookRig } from './look-rig';
import { sceneOf } from './testing';

/** What the replay covers in windows of these sizes. */
const WINDOWS: [string, number, Edges][] = [
  [
    '640x360',
    640 / 360,
    {
      ...{ top: 0, bottom: 0.28, left: 0, right: 0.21 },
      corners: {
        topLeft: { width: 0.59, height: 0.17 },
        bottomLeft: { width: 0.52, height: 0.23 },
        bottomRight: { width: 0.24, height: 0.18 },
      },
    },
  ],
  [
    '1366x641',
    1366 / 641,
    {
      ...{ top: 0, bottom: 0.17, left: 0, right: 0.21 },
      corners: {
        topLeft: { width: 0.31, height: 0.11 },
        bottomLeft: { width: 0.31, height: 0.16 },
        bottomRight: { width: 0.23, height: 0.12 },
      },
    },
  ],
];
const AROUND = 0.1;
const { skins } = sceneOf([]);

describe.each(WINDOWS)('a window of %s', (_, aspect, edges) => {
  test('shows every piece of a scene, clear of all plates, from any side', () => {
    const random = createRandom(7);
    const within = (from: number, to: number): number => from + random() * (to - from);
    const { topLeft, bottomLeft, bottomRight } = edges.corners!;
    for (let round = 0; round < 200; round++) {
      const spread = within(0.1, 1.2);
      const whole = Array.from({ length: 4 }, (): Vec3 => {
        const [x, z] = [within(-spread, spread), within(-spread, spread)];
        return [x, within(0, 0.3), z];
      });
      const angle = { azimuth: within(-Math.PI, Math.PI), elevation: within(0.3, 1.3) };
      const extent = { middle: [0, 0.1, 0] as const, radius: 2, whole, around: AROUND };
      const { distance } = fitOf(extent, angle, aspect, edges);
      expect(distance).toBeLessThanOrEqual(FARTHEST);
      const pose = new LookRig(extent, angle, () => skins).update(
        { aspect, covered: edges } as Subject,
        1 / 60,
      );
      for (const at of whole) {
        const seen = project(pose, aspect, at);
        const [left, top] = [(1 + seen.x) / 2, (1 - seen.y) / 2];
        const [right, bottom] = [1 - edges.right - left, 1 - edges.bottom - top];
        const label = `round ${round}, ${left.toFixed(2)} ${top.toFixed(2)}`;
        expect(Math.min(left, top, right, bottom), label).toBeGreaterThan(0);
        expect(left > topLeft!.width || top > topLeft!.height, label).toBe(true);
        expect(left > bottomLeft!.width || bottom > bottomLeft!.height, label).toBe(true);
        expect(right > bottomRight!.width || bottom > bottomRight!.height, label).toBe(true);
      }
    }
  });
});

test('a full container stays big between the plates of a small window', () => {
  const [, aspect, edges] = WINDOWS[0]!;
  const whole = [-0.05, 0.05].flatMap((x) => [0.05, 0.13].map((y): Vec3 => [x, y, 0]));
  const extent = { middle: [0, 0.09, 0] as const, radius: 0.24, whole, around: 0.17 };
  const far = (covered: Edges): number =>
    fitOf(extent, { azimuth: 0, elevation: 0.6 }, aspect, covered).distance;
  const { corners, ...plain } = edges;
  expect(corners).toBeDefined();
  expect(far(edges) / far(plain)).toBeLessThan(1.35);
});

test('pieces that lie together are looked at from nearby, with the usual lens', () => {
  const [, aspect, edges] = WINDOWS[1]!;
  const whole: Vec3[] = [
    [0, 0.05, 0],
    [0.05, 0.05, 0],
  ];
  const extent = { middle: [0.025, 0.05, 0] as const, radius: 0.15, whole, around: AROUND };
  const { distance, fov } = fitOf(extent, { azimuth: 0, elevation: 0.6 }, aspect, edges);
  expect(distance).toBeLessThan(0.8);
  expect(fov).toBe(FOV);
});
