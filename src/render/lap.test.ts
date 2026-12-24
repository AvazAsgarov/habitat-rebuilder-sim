import { describe, expect, it } from 'vitest';
import type { Vec3 } from '../shared/math';
import { CONTAINER_SPOTS, START_POSES } from '../spec/field';
import { Cameraman } from './cameraman';
import type { CameraPose, Subject } from './cameras';
import { project, touchesWall } from './testing';

const DT = 1 / 30;
/** The result as it stands in windows from small to large, without and with the bill. */
const PAGES = [0.37, 0.52, 0.78];
const subject = (aspect: number): Subject => ({
  ...{
    team: 'blue',
    robot: [START_POSES.blue.x, 0, 0.9],
    heading: 1,
    tool: [-1, 0.2, 0.9],
    aspect,
  },
});

/** Films from the end of the match on, for one time there and back. */
function lap(tree: Vec3 | null, left: number, { isCalm = false, aspect = 16 / 9 } = {}) {
  const man = new Cameraman('driver', () => isCalm);
  const seen = subject(aspect);
  man.update(seen, DT);
  man.goRound(tree, { left, bottom: 0 });
  const poses: CameraPose[] = [];
  for (let t = 0; t < 50; t += DT) poses.push(man.update(seen, DT));
  return { man, seen, poses };
}

const TREES = CONTAINER_SPOTS.map(({ position: [x, , z] }): Vec3 => [x + 0.06, 0.1, z]);

describe('beside the result', () => {
  it.each(PAGES)('the tree stays in the free part of the picture when %f is covered', (left) => {
    for (const tree of TREES) {
      const { poses } = lap(tree, left);
      // After the way from the driver's place.
      for (const pose of poses.slice(60)) {
        const top = project(pose, 16 / 9, [tree[0], 0.2, tree[2]]);
        expect(top.x).toBeGreaterThan(2 * left - 1 + 0.05);
        expect(Math.max(top.x, Math.abs(top.y))).toBeLessThan(0.95);
        expect(touchesWall(pose.position)).toBe(false);
      }
    }
  });

  it('without a tree it shows the robot', () => {
    const { poses, seen } = lap(null, 0.4);
    const middle = project(poses.at(-1)!, seen.aspect, [seen.robot[0], 0.2, seen.robot[2]]);
    expect(middle.x).toBeCloseTo(0.4, 1);
    expect(Math.abs(middle.y)).toBeLessThan(0.2);
  });

  it('the camera goes slowly, and stands still for whoever asked for less motion', () => {
    const way = ({ poses }: ReturnType<typeof lap>): number[] =>
      poses.slice(60).map(({ position }, i) => {
        const before = poses[59 + i]!.position;
        return Math.hypot(...position.map((value, axis) => value - before[axis]!)) / DT;
      });
    expect(Math.max(...way(lap(TREES[1]!, 0.4)))).toBeLessThan(0.2);
    expect(Math.max(...way(lap(TREES[1]!, 0.4, { isCalm: true })))).toBe(0);
  });

  it('another size of the page moves the picture without a jump and without a new start', () => {
    const { man, seen, poses } = lap(TREES[1]!, 0.4);
    man.goRound(TREES[1]!, { left: 0.75, bottom: 0 });
    const next = man.update(seen, DT);
    expect(next.shift[0] - poses.at(-1)!.shift[0]).toBeLessThan(0.02);
    for (let i = 0; i < 90; i++) man.update(seen, DT);
    expect(man.update(seen, DT).shift[0]).toBeCloseTo(0.75, 2);
  });

  it('the next match begins with the camera that the player chose', () => {
    const { man, seen } = lap(TREES[1]!, 0.4);
    man.begin();
    expect(man.update(seen, DT)).toEqual(new Cameraman('driver', () => false).update(seen, DT));
  });
});
