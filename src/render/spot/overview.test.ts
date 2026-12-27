import { describe, expect, test } from 'vitest';
import type { Vec3 } from '../../shared/math';
import { CONTAINER, CONTAINER_SPOTS, insideHalf, TEAMS } from '../../spec/field';
import type { CameraPose, Subject } from '../cameras';
import { project } from '../testing';
import type { Overview } from '../types';
import { LookRig } from './look-rig';
import { overviewOf } from './overview';
import { sceneOf } from './testing';

const ASPECT = 16 / 9;
/** The desk of the referee is on the right, and the tape below. */
const covered = { top: 0.02, bottom: 0.14, left: 0, right: 0.27 };
const { skins } = sceneOf([]);

function look(place: Overview) {
  const { extent, angle, walk } = overviewOf(place);
  const rig = new LookRig(extent, angle, () => skins, walk);
  return (robot: Vec3, seconds = 0): CameraPose => {
    let pose: CameraPose;
    let left = seconds;
    do pose = rig.update({ aspect: ASPECT, covered, robot } as Subject, 1 / 60);
    while ((left -= 1 / 60) > 0);
    return pose;
  };
}

/** Shares of the picture between two places that are 10 cm apart. */
function sizeAt(pose: CameraPose, [x, y, z]: Vec3): number {
  const [one, other] = [-0.05, 0.05].map((aside) => project(pose, ASPECT, [x + aside, y, z]));
  return Math.abs(one!.x - other!.x);
}

describe.each(TEAMS)('the containers of %s', (team) => {
  const spots = CONTAINER_SPOTS.filter((spot) => spot.team === team);
  const { position } = look({ team, part: 'containers' })([0, 0, 0]);
  const floor = CONTAINER.floor;

  test('hide no part of their floor behind a wall', () => {
    const [low, rim] = [insideHalf(floor), insideHalf(CONTAINER.height)];
    for (const { position: middle } of spots) {
      for (const [x, z] of [
        [low.x, 0],
        [-low.x, 0],
        [0, low.z],
        [0, -low.z],
      ] as const) {
        // Where the ray from the edge of the floor to the camera passes the height of the rim.
        const from: Vec3 = [middle[0] + x, floor, middle[2] + z];
        const share = (CONTAINER.height - floor) / (position[1] - floor);
        const over = [0, 2].map((k) => from[k]! + share * (position[k]! - from[k]!));
        expect(Math.abs(over[0]! - middle[0])).toBeLessThan(rim.x);
        expect(Math.abs(over[1]! - middle[2])).toBeLessThan(rim.z);
      }
    }
  });
});

describe('the look at one robot', () => {
  const field = look('field')([0, 0, 0]);

  test('shows it much larger than the whole field does', () => {
    const robot: Vec3 = [-1, 0.1, 0.6];
    const near = look({ team: 'blue', part: 'robot' })(robot);
    expect(sizeAt(near, robot)).toBeGreaterThan(2 * sizeAt(field, robot));
  });

  test('goes along with it, calmly', () => {
    const watch = look({ team: 'blue', part: 'robot' });
    const [here, there]: [Vec3, Vec3] = [
      [-1, 0.1, 0.6],
      [0.4, 0.1, -0.9],
    ];
    const before = project(watch(here), ASPECT, here);
    const after = project(watch(there, 3), ASPECT, there);
    expect(after.x).toBeCloseTo(before.x, 2);
    expect(after.y).toBeCloseTo(before.y, 2);
    // A small step moves the robot in the picture, and not the picture.
    const near: Vec3 = [there[0] + 0.1, there[1], there[2]];
    const still = project(watch(near), ASPECT, there);
    expect(Math.hypot(still.x - before.x, still.y - before.y)).toBeLessThan(0.02);
  });

  test('shows the field up to its edge, and hardly more', () => {
    const corner: Vec3 = [-1.6, 0.1, 1.6];
    const pose = look({ team: 'blue', part: 'robot' })(corner);
    const { x, y } = project(pose, ASPECT, corner);
    expect(Math.abs(x)).toBeLessThan(1);
    expect(Math.abs(y)).toBeLessThan(1);
    // What is so far in front of the field lies below the picture.
    expect(project(pose, ASPECT, [-1.6, 0, 2.5]).y).toBeLessThan(-1);
  });

  test('never loses it, also at four times the speed', () => {
    const watch = look({ team: 'blue', part: 'robot' });
    for (let z = 1.2; z > -1.2; z -= (4 * 1.5) / 60) {
      const at: Vec3 = [-1, 0.1, z];
      const { x, y } = project(watch(at), ASPECT, at);
      expect((1 + x) / 2).toBeLessThan(1 - covered.right);
      expect((1 - y) / 2).toBeGreaterThan(0.15);
      expect((1 - y) / 2).toBeLessThan(1 - covered.bottom - 0.1);
    }
  });
});
