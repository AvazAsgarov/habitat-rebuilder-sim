import { describe, expect, test } from 'vitest';
import { length, sub, type Vec3 } from '../../shared/math';
import { USUAL_EDGES, type Subject } from '../cameras';
import { project } from '../testing';
import { LookRig } from './look-rig';
import { sceneOf } from './testing';

const subject = { aspect: 16 / 9, covered: USUAL_EDGES } as Subject;
const DT = 1 / 60;
const START = { azimuth: 0.3, elevation: 0.6 };
/** One robot stands at the spot, the other one close behind it. */
const crowd = sceneOf(
  [],
  [
    { x: -1, z: -0.8, heading: 0.4 },
    { x: -0.55, z: -0.8, heading: 2 },
  ],
);
const SPOT: Vec3 = [-0.78, 0.08, -0.8];
const rigAt = (middle: Vec3, radius = 0.2): LookRig =>
  new LookRig(middle, radius, START, () => crowd.skins);

/** Metres that the camera goes from one picture to the next. */
function stepsOf(rig: LookRig, pictures: number, each: (i: number) => void = () => {}): number[] {
  let last = rig.update(subject, DT).position;
  return Array.from({ length: pictures }, (_, i) => {
    each(i);
    const { position } = rig.update(subject, DT);
    expect(crowd.skins.isFree(position)).toBe(true);
    const step = length(sub(position, last));
    last = position;
    return step;
  });
}

describe('the camera at the spot', () => {
  test('never goes into a robot, however the hand turns it, and never jumps', () => {
    const rig = rigAt(SPOT, 0.09);
    const steps = stepsOf(rig, 900, (i) => {
      rig.turn(0.02 * Math.sin(i / 50), 0.012 * Math.cos(i / 31));
      if (i % 40 === 0) rig.zoom(i % 80 === 0 ? 0.6 : 1.5);
    });
    expect(Math.max(...steps)).toBeLessThan(0.13);
    expect(Math.max(...steps)).toBeGreaterThan(0.005);
  });

  test('all the pieces of a scene lie beside or above a card that hides a small window', () => {
    // The replay in a window of 640 by 360.
    const [aspect, right, deck] = [640 / 360, 0.21, 0.28];
    const card = { width: 0.52, height: 0.22 };
    const small = { aspect, covered: { top: 0, bottom: deck, left: 0, right, card } } as Subject;
    const pieces = Array.from({ length: 24 }, (_, i): Vec3 => {
      const angle = (i / 12) * Math.PI;
      return [0.9 + Math.cos(angle), 0.02, 0.6 + Math.sin(angle)];
    });
    const hidden = (isWhole: boolean): number => {
      const rig = new LookRig([0.9, 0.05, 0.6], 1, START, () => crowd.skins, isWhole);
      const pose = rig.update(small, DT);
      return pieces.filter((at) => {
        const seen = project(pose, aspect, at);
        const [across, down] = [(1 + seen.x) / 2, (1 - seen.y) / 2];
        expect(across > 0 && across < 1 - right && down > 0 && down < 1 - deck).toBe(true);
        return across < card.width && down > 1 - deck - card.height;
      }).length;
    };
    expect(hidden(false)).toBeGreaterThan(3);
    expect(hidden(true)).toBe(0);
  });

  test('stays over the floor and does not turn over', () => {
    const rig = rigAt([0.9, 0.05, 0.6]);
    rig.turn(0, -5);
    stepsOf(rig, 120);
    expect(rig.update(subject, DT).position[1]).toBeGreaterThan(0.02);
    rig.turn(0, 9);
    stepsOf(rig, 120);
    const { position } = rig.update(subject, DT);
    expect(position[2]).toBeGreaterThan(0.6);
  });

  test('held keys go right, up and nearer, and stand still when they are let go', () => {
    const rig = rigAt([0.9, 0.05, 0.6]);
    const before = rig.update(subject, DT).position;
    rig.walk({ right: 1, up: 1, nearer: 1 });
    stepsOf(rig, 30);
    rig.walk({ right: 0, up: 0, nearer: 0 });
    stepsOf(rig, 90);
    const after = rig.update(subject, DT).position;
    expect(after[0]).toBeGreaterThan(before[0]);
    expect(after[1] / length(sub(after, [0.9, 0.05, 0.6]))).toBeGreaterThan(
      before[1] / length(sub(before, [0.9, 0.05, 0.6])),
    );
    expect(length(sub(after, [0.9, 0.05, 0.6]))).toBeLessThan(
      length(sub(before, [0.9, 0.05, 0.6])),
    );
    expect(stepsOf(rig, 1)[0]).toBeLessThan(1e-4);
  });

  test('goes back to its angle the short way round', () => {
    const rig = rigAt([0.9, 0.05, 0.6]);
    const before = rig.update(subject, DT).position;
    rig.turn(3, 0.1);
    rig.zoom(0.5);
    stepsOf(rig, 120);
    rig.letGo();
    const steps = stepsOf(rig, 120);
    expect(length(sub(rig.update(subject, DT).position, before))).toBeLessThan(1e-3);
    expect(steps.reduce((sum, step) => sum + step, 0)).toBeLessThan(4);
  });
});
