import { describe, expect, it } from 'vitest';
import { wrapAngle } from '../shared/math';
import type { CameraMode } from '../progress/types';
import { createRig, type CameraPose, type Subject } from './cameras';
import { between, easeInOut, orbitOf, placeOn, secondsBetween } from './orbit';

const SUBJECT: Subject = {
  team: 'blue',
  robot: [-1.2, 0, 0.6],
  heading: Math.PI / 2,
  tool: [-1.2, 0.3, 0.3],
  aspect: 16 / 9,
};
const MODES: readonly CameraMode[] = ['driver', 'chase', 'top', 'claw'];
const poseOf = (mode: CameraMode): CameraPose => createRig(mode).update(SUBJECT, Infinity);
const WAYS = MODES.flatMap((from) =>
  MODES.filter((to) => to !== from).map((to) => [from, to] as const),
);

const distance = (a: readonly number[], b: readonly number[]): number =>
  Math.hypot(...a.map((value, i) => value - b[i]!));

describe('an orbit', () => {
  it.each(MODES)('puts the %s camera exactly back where it was', (mode) => {
    const pose = poseOf(mode);
    const { position, up } = placeOn(orbitOf(pose));
    expect(distance(position, pose.position)).toBeLessThan(1e-9);
    // The upper edge of the picture: the part of `up` that stands square to the line of sight.
    const sight = pose.target.map((value, i) => value - pose.position[i]!);
    expect(sight[0]! * up[0] + sight[1]! * up[1] + sight[2]! * up[2]).toBeCloseTo(0, 9);
    expect(pose.up[0] * up[0] + pose.up[1] * up[1] + pose.up[2] * up[2]).toBeGreaterThan(0.2);
  });
});

describe('the way from one camera to the next', () => {
  it.each(WAYS)('begins and ends exactly at the cameras: %s to %s', (a, b) => {
    const [from, to] = [poseOf(a), poseOf(b)];
    expect(distance(between(from, to, 0).position, from.position)).toBeLessThan(1e-9);
    expect(distance(between(from, to, 1).position, to.position)).toBeLessThan(1e-9);
    expect(between(from, to, 1).fov).toBeCloseTo(to.fov, 9);
  });

  it.each(WAYS)('walks round the robot and never through it: %s to %s', (a, b) => {
    const [from, to] = [poseOf(a), poseOf(b)];
    const nearest = Math.min(orbitOf(from).distance, orbitOf(to).distance);
    for (let t = 0; t <= 1; t += 0.02) {
      const pose = between(from, to, t);
      expect(distance(pose.position, pose.target)).toBeGreaterThan(nearest - 1e-9);
      expect(pose.position[1]).toBeGreaterThan(0.2);
    }
  });

  it.each(WAYS)('keeps the robot in the picture all the way: %s to %s', (a, b) => {
    const [from, to] = [poseOf(a), poseOf(b)];
    for (let t = 0; t <= 1; t += 0.05) {
      const { position, target, fov } = between(from, to, t);
      const [sight, robot] = [target, SUBJECT.tool].map((point) =>
        point.map((value, i) => value - position[i]!),
      ) as [number[], number[]];
      const cos =
        sight.reduce((sum, value, i) => sum + value * robot[i]!, 0) /
        (Math.hypot(...sight) * Math.hypot(...robot));
      // The picture is wider than high; its corners are this far from the middle.
      const corner = Math.atan(Math.tan(fov / 2) * Math.hypot(1, SUBJECT.aspect));
      expect(Math.acos(Math.min(1, cos))).toBeLessThan(corner * 0.85);
    }
  });

  it.each(WAYS)('has no jump at 60 pictures a second: %s to %s', (a, b) => {
    const [from, to] = [poseOf(a), poseOf(b)];
    const frames = Math.round(secondsBetween(from, to) * 60);
    let last = orbitOf(from);
    for (let i = 1; i <= frames; i++) {
      const now = orbitOf(between(from, to, easeInOut(i / frames)));
      expect(Math.abs(wrapAngle(now.azimuth - last.azimuth))).toBeLessThan(0.12);
      expect(Math.abs(now.distance / last.distance - 1)).toBeLessThan(0.1);
      last = now;
    }
  });

  it('takes the short way round', () => {
    const at = (azimuth: number): CameraPose => ({
      ...placeOn({ target: [0, 0, 0], distance: 1, azimuth, elevation: 0.5 }),
      target: [0, 0, 0],
      fov: 1,
      shift: [0, 0],
    });
    const middle = orbitOf(between(at(3), at(-3), 0.5)).azimuth;
    expect(Math.abs(wrapAngle(middle - Math.PI))).toBeLessThan(1e-9);
  });
});
