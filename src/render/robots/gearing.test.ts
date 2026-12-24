import type { BufferGeometry } from 'three';
import { describe, expect, it } from 'vitest';
import { ROBOTS } from '../../robots/index';
import { jointPositions, partTransforms, posePositions } from '../../robots/placing';
import {
  fromAxisAngle,
  length,
  sub,
  wrapAngle,
  type Transform,
  type Vec3,
} from '../../shared/math';
import { apply } from '../../shared/transform';
import { placeGear } from './gearing';
import { robotBuilder } from './index';
import { gearRadius } from './kit';

/** Corners of a shape in the world, once each. */
function cornersOf(shape: BufferGeometry, place: Transform): Vec3[] {
  const at = shape.getAttribute('position');
  const seen = new Map<string, Vec3>();
  for (let i = 0; i < at.count; i++) {
    const corner: Vec3 = [at.getX(i), at.getY(i), at.getZ(i)];
    seen.set(corner.map((v) => v.toFixed(5)).join(), apply(place, corner));
  }
  return [...seen.values()];
}

describe('gears', () => {
  const all = ROBOTS.flatMap((robot) => {
    const { gearing, gears, parts } = robotBuilder(robot.id)(robot, 'blue');
    return Object.entries(gearing).map(([id, gear]) => ({ robot, id, gear, gears, parts }));
  });
  /** These drive a part that swings. The others stand between a motor and something that spins. */
  const pairs = all.filter(({ robot, gear }) =>
    robot.joints.some(({ child, max }) => child === gear.by && max < Infinity),
  );
  it('of every robot are tested here', () => {
    expect(pairs.map(({ robot }) => robot.id)).toEqual(ROBOTS.map(({ id }) => id));
    expect(all.length - pairs.length).toBe(2);
  });

  it.each(pairs.map((pair) => [pair.robot.id, pair.id, pair] as const))(
    '%s: the teeth of gear %s fit into those of the gear it drives, at every angle',
    (_, id, { robot, gear, gears, parts }) => {
      const joint = robot.joints.find(({ child }) => child === gear.by)!;
      const [small, driven] = [gears[id]!(), parts[gear.by]!()];
      const axis = joint.anchor;
      const distance = Math.hypot(gear.at[0] - axis[0], gear.at[1] - axis[1]);
      const large = distance - gearRadius(45);
      expect(large).toBeCloseTo(gearRadius(125), 6);
      const face = gear.at[2] + 0.0075;
      const steps = 24;
      for (let i = 0; i <= steps; i++) {
        const angle = joint.min + ((joint.max - joint.min) * i) / steps;
        const places = partTransforms(
          robot,
          jointPositions(robot, { ...posePositions(robot, 'carry'), [joint.id]: angle }),
        );
        const [on, by] = [places.get(gear.on)!, places.get(gear.by)!];
        const place = placeGear(gear, on, by);
        // The tips of the teeth where both gears meet.
        const tips = (corners: Vec3[], center: Vec3, radius: number, other: Vec3): Vec3[] =>
          corners.filter((corner) => {
            const [x, y, z] = sub(corner, center);
            return (
              Math.abs(corner[2] - face) < 1e-4 &&
              Math.abs(z) < 0.1 &&
              Math.hypot(x, y) > radius + 0.0005 &&
              length(sub(corner, other)) < distance
            );
          });
        const middle: Vec3 = [axis[0], axis[1], face];
        const own: Vec3 = [place.position[0], place.position[1], face];
        const near = tips(cornersOf(small, place), own, gearRadius(45), middle).filter(
          (corner) => length(sub(corner, middle)) < large - 0.0002,
        );
        const far = tips(cornersOf(driven, by), middle, gearRadius(125), own);
        expect(near.length).toBeGreaterThan(1);
        // How far apart they are along the edge of the large gear. Two teeth at the same place
        // would be 0 apart; a tooth in the middle of a gap has over half a millimetre.
        const along = ([x, y]: Vec3): number => Math.atan2(y - axis[1], x - axis[0]);
        const gap = Math.min(
          ...near.flatMap((corner) =>
            far.map((other) => Math.abs(wrapAngle(along(corner) - along(other))) * large),
          ),
        );
        expect(gap, `at ${angle.toFixed(2)}`).toBeGreaterThan(0.0004);
      }
    },
  );

  it('of the rollers fit into each other at every angle', () => {
    const [front, back] = all.filter(({ id }) => id.startsWith('drive-'));
    const still: Transform = { position: [0, 0, 0], rotation: [0, 0, 0, 1] };
    const radius = gearRadius(45);
    expect(front!.gear.at[0] - back!.gear.at[0]).toBeCloseTo(2 * radius, 6);
    const middle = (front!.gear.at[0] + back!.gear.at[0]) / 2;
    const shape = front!.gears['drive-front']!();
    for (let i = 0; i <= 24; i++) {
      const roller: Transform = { ...still, rotation: fromAxisAngle([0, 0, 1], i / 24) };
      /** Heights of the tips that reach over the middle, into the teeth of the other gear. */
      const [a, b] = [front!, back!].map(({ gear }, k) =>
        cornersOf(shape, placeGear(gear, still, roller))
          .filter(([x]) => (k === 0 ? middle - x : x - middle) > 0.0005)
          .map(([, y]) => y),
      );
      const gap = Math.min(...a!.flatMap((y) => b!.map((other) => Math.abs(y - other))));
      expect(gap, `at ${i}`).toBeGreaterThan(0.0004);
    }
  });
});
