import { describe, expect, it } from 'vitest';
import { length, sub, wrapAngle, type Vec3 } from '../shared/math';
import type { CameraMode } from '../progress/types';
import { createRig, USUAL_EDGES, type CameraPose, type Subject } from './cameras';
import { lookPast, orbitOf, placeOn, Walk } from './orbit';

/** In the Starting Plot: far from the middle of the field, where the camera from above looks. */
const SUBJECT: Subject = {
  team: 'blue',
  robot: [-1.485, 0, 1.485],
  heading: Math.PI / 2,
  tool: [-1.485, 0.3, 1.18],
  aspect: 16 / 9,
  covered: USUAL_EDGES,
};
const MODES: readonly CameraMode[] = ['driver', 'chase', 'top', 'claw'];
const poseOf = (mode: CameraMode): CameraPose => createRig(mode).update(SUBJECT, 0);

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

describe('the same picture with another target', () => {
  it.each(MODES)('is still the picture of the %s camera', (mode) => {
    const pose = poseOf(mode);
    const other = lookPast(pose, SUBJECT.tool);
    const [before, after] = [orbitOf(pose), orbitOf(other)];
    expect(other.position).toEqual(pose.position);
    expect(after.azimuth).toBeCloseTo(before.azimuth, 9);
    expect(after.elevation).toBeCloseTo(before.elevation, 9);
    // No other point of the line of sight is nearer.
    const near = distance(other.target, SUBJECT.tool);
    for (const k of [0.98, 1.02]) {
      const beside = placeOn({ ...after, distance: after.distance }).position;
      const point = beside.map((value, i) => value + (other.target[i]! - value) * k);
      expect(distance(point, SUBJECT.tool)).toBeGreaterThan(near);
    }
  });
});

describe('a walk', () => {
  const at = (azimuth: number): CameraPose => ({
    ...placeOn({ target: [0, 0, 0], distance: 1, azimuth, elevation: 0.5 }),
    target: [0, 0, 0],
    fov: 1,
    shift: [0, 0],
  });

  it('takes the short way round', () => {
    const walk = new Walk({ update: () => at(3) }, { update: () => at(-3) });
    while (!walk.isOver) {
      const { azimuth } = orbitOf(walk.update(SUBJECT, 1 / 60));
      expect(Math.abs(azimuth)).toBeGreaterThan(2.99);
    }
  });

  it('is a cut when a robot stands in the way', () => {
    const past = (isFree: (point: Vec3) => boolean): Walk => {
      const walk = new Walk({ update: () => at(-1) }, { update: () => at(1) }, isFree);
      walk.update(SUBJECT, 1 / 60);
      return walk;
    };
    expect(past(() => true).isOver).toBe(false);
    const robot = placeOn({ target: [0, 0, 0], distance: 1, azimuth: 0, elevation: 0.5 }).position;
    const walk = past((point) => length(sub(point, robot)) > 0.2);
    expect(walk.isOver).toBe(true);
    expect(walk.update(SUBJECT, 1 / 60)).toEqual(at(1));
  });

  it('keeps its side when the goal turns over to the other one', () => {
    let last = 0;
    let goal = 3;
    const walk = new Walk({ update: () => at(0) }, { update: () => at((goal += 0.02)) });
    while (!walk.isOver) {
      const { azimuth } = orbitOf(walk.update(SUBJECT, 1 / 60));
      const step = wrapAngle(azimuth - last);
      expect(step).toBeGreaterThan(-1e-9);
      expect(step).toBeLessThan(0.2);
      last = azimuth;
    }
  });
});
