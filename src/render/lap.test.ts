import { describe, expect, it } from 'vitest';
import { Matrix4, Quaternion, Vector3 } from 'three';
import { ROBOTS } from '../robots';
import { partTransforms, posePositions, solidsOf, toolPointIn } from '../robots/placing';
import type { RobotDefinition } from '../robots/types';
import { fromAxisAngle, IDENTITY, rotate, sub, type Vec3 } from '../shared/math';
import { compose } from '../shared/transform';
import { CONTAINER_SPOTS, START_POSES } from '../spec/field';
import { Cameraman } from './cameraman';
import { USUAL_EDGES, type CameraPose, type Subject } from './cameras';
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
    covered: USUAL_EDGES,
  },
});

/** What of a tree cannot be seen, from 0 to 1, when this robot has just placed it. */
function hiddenBy(robot: RobotDefinition, [x, , z]: Vec3, camera: Vec3): number {
  // It looks at the containers, and its claw is above the tree.
  const rotation = fromAxisAngle([0, 1, 0], Math.PI / 2);
  const [toolX, , toolZ] = rotate(rotation, toolPointIn(robot, 'place-cone'));
  const base = { position: [x - toolX, 0, z - toolZ] as Vec3, rotation };
  const places = partTransforms(robot, posePositions(robot, 'carry'));
  const solids = robot.parts.flatMap((part) =>
    solidsOf(part).map(({ shape, at, rotation: turn = IDENTITY }) => {
      const place = compose(compose(base, places.get(part.id)!), { position: at, rotation: turn });
      const frame = new Matrix4().compose(
        new Vector3(...place.position),
        new Quaternion(...place.rotation),
        new Vector3(1, 1, 1),
      );
      return { shape, inside: frame.invert() };
    }),
  );
  const isIn = ({ shape, inside }: (typeof solids)[number], point: Vector3): boolean => {
    const p = point.clone().applyMatrix4(inside);
    if (shape.type === 'cylinder')
      return Math.abs(p.y) < shape.length / 2 && Math.hypot(p.x, p.z) < shape.radius;
    return shape.size.every((size, axis) => Math.abs(p.getComponent(axis)) < size / 2);
  };
  const heights = [0.08, 0.1, 0.12, 0.14, 0.16, 0.18];
  const isHidden = heights.filter((height) => {
    const from = new Vector3(x, height, z);
    const way = new Vector3(...sub(camera, [x, height, z]));
    const steps = Math.ceil(way.length() / 0.004);
    return Array.from({ length: steps }, (_, i) =>
      from.clone().addScaledVector(way, (i + 1) / steps),
    ).some((point) => solids.some((solid) => isIn(solid, point)));
  });
  return isHidden.length / heights.length;
}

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

  it.each(ROBOTS)('$name does not stand between the camera and the tree it has placed', (robot) => {
    for (const tree of TREES) {
      for (const isCalm of [false, true]) {
        // The stamp comes after a second; from then on, a picture every other second.
        const { poses } = lap(tree, 0.37, { isCalm });
        const seen = poses.slice(60, isCalm ? 61 : undefined).filter((_, i) => i % 60 === 0);
        for (const { position } of seen) {
          expect(hiddenBy(robot, tree, position)).toBeLessThan(0.25);
          expect(Math.sign(position[0] - tree[0])).toBe(-Math.sign(tree[0]));
        }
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
