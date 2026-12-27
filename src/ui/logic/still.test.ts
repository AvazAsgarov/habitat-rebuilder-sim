import { expect, test } from 'vitest';
import { idlePose } from '../../render/cameras';
import { project } from '../../render/testing';
import { STILL, stillPlace } from './still';

// How far it may jump, as a share of the width. In a small window the picture has too little of the
// hall around it, so it is a little too large there.
const windows = [
  ['on a laptop', 1366, 768, { left: 0.35, bottom: 0.125 }, 0.01],
  ['on a large screen', 1920, 1080, { left: 0.35, bottom: 0.1 }, 0.01],
  ['on a wide screen', 2560, 1080, { left: 0.3, bottom: 0.12 }, 0.01],
  ['on an old screen', 1024, 768, { left: 0.44, bottom: 0.12 }, 0.01],
  ['in a small window', 640, 360, { left: 0.59, bottom: 0.2 }, 0.05],
] as const;

/** Where a point of the field stands in the window, in pixels. */
const inField = (at: readonly [number, number, number], [w, h, covered]: Window) => {
  const { x, y } = project(idlePose(0, w / h, covered), w / h, [...at]);
  return [((1 + x) / 2) * w, ((1 - y) / 2) * h];
};

type Window = [number, number, { left: number; bottom: number }];

/** The same point, as the still picture shows it. */
const inStill = (at: readonly [number, number, number], [w, h, covered]: Window) => {
  const pose = idlePose(0, STILL.window, STILL.covered);
  const [across, down] = STILL.spot;
  const fov = 2 * Math.atan(STILL.margin * Math.tan(pose.fov / 2));
  const drawn = { ...pose, fov, shift: [2 * across - 1, 1 - 2 * down] as const };
  const { x, y } = project(drawn, STILL.aspect, [...at]);
  const { left, top, height } = stillPlace(w, h, covered);
  return [left + ((1 + x) / 2) * height * STILL.aspect, top + ((1 - y) / 2) * height];
};

test.each(windows)('the field takes the place of its still picture without a jump %s', (...row) => {
  const [, w, h, covered, jump] = row;
  const window: Window = [w, h, covered];
  const [x, , z] = idlePose(0, 1, covered).target;
  // The place where the robot will stand, and the mat around it.
  for (const at of [
    [x, 0.24, z],
    [x, 0, z],
    [x + 0.4, 0, z],
    [x, 0, z - 0.4],
  ] as const) {
    const [field, still] = [inField(at, window), inStill(at, window)];
    expect(Math.hypot(field[0]! - still[0]!, field[1]! - still[1]!)).toBeLessThan(w * jump);
  }
});

test.each(windows)('it leaves no edge of the window empty %s', (_, w, h, covered) => {
  const { left, top, height } = stillPlace(w, h, covered);
  expect(left).toBeLessThanOrEqual(0.01);
  expect(top).toBeLessThanOrEqual(0.01);
  expect(left + height * STILL.aspect).toBeGreaterThanOrEqual(w - 0.01);
  expect(top + height).toBeGreaterThanOrEqual(h - 0.01);
});
