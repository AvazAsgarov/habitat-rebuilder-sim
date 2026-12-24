import type { BufferGeometry } from 'three';
import { describe, expect, it } from 'vitest';
import { ROBOTS } from '../../robots/index';
import { jointPositions, partTransforms, posePositions, toolPointIn } from '../../robots/placing';
import type { Collider, RobotDefinition } from '../../robots/types';
import { conjugate, rotate, sub, type Transform, type Vec3 } from '../../shared/math';
import { apply } from '../../shared/transform';
import { CONTAINER } from '../../spec/field';
import { insideHalf } from '../world/containers';
import { robotBuilder } from './index';

/** The drawing may reach this much closer to the wall of a container than the physics does. */
const TOLERANCE = 0.002;

function cornersOf({ shape, at, rotation }: Collider): Vec3[] {
  const half: Vec3 =
    shape.type === 'box'
      ? [shape.size[0] / 2, shape.size[1] / 2, shape.size[2] / 2]
      : [shape.radius, shape.length / 2, shape.radius];
  return Array.from({ length: 8 }, (_, i) => {
    const corner: Vec3 = [
      i & 1 ? half[0] : -half[0],
      i & 2 ? half[1] : -half[1],
      i & 4 ? half[2] : -half[2],
    ];
    const [x, y, z] = rotation ? rotate(rotation, corner) : corner;
    return [x + at[0], y + at[1], z + at[2]];
  });
}

/** Points on all edges, close enough together that nothing thick can lie between them. */
function edgePoints(shape: BufferGeometry): Vec3[] {
  const at = shape.getAttribute('position');
  const corners = shape.getIndex()!;
  const points: Vec3[] = [];
  for (let i = 0; i < corners.count; i++) {
    const [a, b] = [corners.getX(i), corners.getX(i % 3 === 2 ? i - 2 : i + 1)];
    if (a > b) continue;
    const from: Vec3 = [at.getX(a), at.getY(a), at.getZ(a)];
    const way = sub([at.getX(b), at.getY(b), at.getZ(b)], from);
    const steps = Math.max(1, Math.ceil(Math.hypot(...way) / 0.004));
    for (let k = 0; k <= steps; k++) {
      const t = k / steps;
      points.push([from[0] + way[0] * t, from[1] + way[1] * t, from[2] + way[2] * t]);
    }
  }
  return points;
}

/** Room to the wall behind and in front, with the hand in the middle on the container's floor. */
function roomInContainer(
  robot: RobotDefinition,
  opening: number,
  pointsOf: (part: string) => readonly Vec3[],
): number {
  const places = partTransforms(robot, posePositions(robot, 'place-1', opening));
  const [middle] = toolPointIn(robot, 'place-1');
  let room = Infinity;
  for (const { id } of robot.parts.slice(1)) {
    for (const point of pointsOf(id)) {
      const [x, y] = apply(places.get(id)!, point);
      if (y >= CONTAINER.height) continue;
      const half = insideHalf(Math.max(CONTAINER.floor, y)).z;
      room = Math.min(room, half - Math.abs(x - middle));
    }
  }
  return room;
}

describe('drawn robots', () => {
  it.each(ROBOTS.map((robot) => [robot.id, robot] as const))(
    '%s goes through no wall that the physics does not feel',
    (id, robot) => {
      const look = robotBuilder(id)(robot, 'blue');
      const drawn = new Map(
        robot.parts.map((part) => [part.id, edgePoints(look.parts[part.id]!())]),
      );
      const solid = new Map(
        robot.parts.map((part) => [part.id, part.colliders.flatMap(cornersOf)]),
      );
      for (const opening of [robot.gripper.closed, robot.poses['place-1'].open]) {
        const real = roomInContainer(robot, opening, (part) => solid.get(part)!);
        const seen = roomInContainer(robot, opening, (part) => drawn.get(part)!);
        expect(seen, `opened ${opening}`).toBeGreaterThan(real - TOLERANCE);
      }
    },
  );

  const swinging = ROBOTS.flatMap((robot) => {
    const joint = robot.joints.find(({ id }) => id === 'lift' || id === 'arm')!;
    const ends = [joint.min, joint.max];
    return ends.map(
      (at) => [robot.id, Math.round((at * 180) / Math.PI), robot, joint, at] as const,
    );
  });
  it.each(swinging)(
    '%s keeps its hand out of the bars that carry it at %i degrees',
    (id, _, robot, joint, at) => {
      const look = robotBuilder(id)(robot, 'blue');
      const open = Object.fromEntries(
        robot.gripper.joints.map((name) => [name, robot.poses.carry.open]),
      );
      const places = partTransforms(robot, jointPositions(robot, { ...open, [joint.id]: at }));
      const bar = robot.parts.find((part) => part.id === joint.child)!.colliders[0]!;
      if (bar.shape.type !== 'box') throw new Error('The bar is not a box');
      const [length, height, width] = bar.shape.size;
      const place: Transform = places.get(joint.child)!;
      const isBar = (y: number, z: number): boolean =>
        Math.abs(y) < height / 2 - 0.001 && Math.abs(z) < width / 2 - 0.001;
      // Towards its shaft the fork of the arm gets narrow. The bars of a lift end in the hinge.
      const isFork = (x: number, y: number, z: number): boolean =>
        x < length - 0.005 && Math.abs(y) < 0.007 + (length - x) * 0.22 && Math.abs(z) < 0.01;
      const clash: string[] = [];
      for (const { id: part } of robot.parts) {
        if (part === 'frame' || part === joint.child || part.startsWith('lift-')) continue;
        for (const point of edgePoints(look.parts[part]!())) {
          const [x, y, z] = rotate(
            conjugate(place.rotation),
            sub(apply(places.get(part)!, point), place.position),
          );
          const inside = x < length - 0.03 ? isBar(y, z) : joint.id === 'arm' && isFork(x, y, z);
          if (inside) clash.push(`${part} at ${[x, y, z].map((v) => Math.round(v * 1000)).join()}`);
        }
      }
      expect(clash).toEqual([]);
    },
  );
});
