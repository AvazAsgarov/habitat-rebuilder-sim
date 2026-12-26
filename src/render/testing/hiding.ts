/** For tests: what a drawn robot hides from somebody who looks at it. */
import type { BufferGeometry } from 'three';
import type { PoseName, RobotDefinition } from '../../robots/index';
import { partTransforms, posePositions } from '../../robots/placing';
import { dot, fromHeading, normalize, rotate, sub, type Vec3 } from '../../shared/math';
import { apply, compose } from '../../shared/transform';
import type { ContainerSpot } from '../../spec/field';
import type { Subject } from '../cameras';
import { robotBuilder } from '../robots/index';

/** Corners of triangles, three after another. */
type Triangles = readonly Vec3[];

export interface AtContainer {
  readonly subject: Omit<Subject, 'aspect' | 'covered'>;
  readonly triangles: Triangles;
}

/** A robot that stands before a container with its hand over the middle, as it is drawn. */
export function standAt(robot: RobotDefinition, pose: PoseName, spot: ContainerSpot): AtContainer {
  const places = partTransforms(robot, posePositions(robot, pose));
  const heading = Math.PI / 2;
  const rotation = fromHeading(heading);
  const { part, toolPoint } = robot.gripper;
  const [x, y, z] = rotate(rotation, apply(places.get(part)!, toolPoint));
  const position: Vec3 = [spot.position[0] - x, 0, spot.position[2] - z];
  const look = robotBuilder(robot.id)(robot, spot.team);
  const shapes = [
    ...robot.parts.map(({ id }) => ({ on: id, shape: look.parts[id]!() })),
    ...Object.entries(look.fitting)
      .filter(([, { isBroken }]) => !isBroken)
      .map(([id, { on }]) => ({ on, shape: look.fittings[id]!() })),
  ];
  return {
    subject: {
      team: spot.team,
      robot: position,
      heading,
      tool: [spot.position[0], y, spot.position[2]],
    },
    triangles: shapes.flatMap(({ on, shape }) => {
      const place = compose({ position, rotation }, places.get(on)!);
      return cornersOf(shape).map((corner) => apply(place, corner));
    }),
  };
}

function cornersOf(shape: BufferGeometry): Vec3[] {
  const { index } = shape;
  const at = shape.getAttribute('position');
  return Array.from({ length: index?.count ?? at.count }, (_, i): Vec3 => {
    const corner = index ? index.getX(i) : i;
    return [at.getX(corner), at.getY(corner), at.getZ(corner)];
  });
}

/** Cells of the net in which the points are looked up, along each side. */
const CELLS = 40;
/** What touches a point, such as the pad on a block, does not hide it. */
const TOUCHING = 0.0015;

/** The points that somebody at `eye` can see past these triangles. */
export function seenPast(triangles: Triangles, eye: Vec3, points: readonly Vec3[]): Vec3[] {
  // Everything as it appears on a flat picture, and how far away it is.
  const ahead = normalize(sub(points[Math.floor(points.length / 2)]!, eye));
  const right = normalize([-ahead[2], 0, ahead[0]]);
  const up: Vec3 = [
    right[1] * ahead[2] - right[2] * ahead[1],
    right[2] * ahead[0] - right[0] * ahead[2],
    right[0] * ahead[1] - right[1] * ahead[0],
  ];
  const project = (point: Vec3): Vec3 => {
    const way = sub(point, eye);
    const far = dot(way, ahead);
    return [dot(way, right) / far, dot(way, up) / far, far];
  };
  const spots = points.map(project);
  const [from, to] = [Math.min, Math.max].map((most) =>
    [0, 1].map((axis) => most(...spots.map((spot) => spot[axis]!))),
  );
  const cellOf = (value: number, axis: 0 | 1): number =>
    Math.floor(((value - from![axis]!) / (to![axis]! - from![axis]! + 1e-9)) * CELLS);
  const net = Array.from({ length: CELLS * CELLS }, (): number[] => []);
  spots.forEach(([x, y], i) => net[cellOf(y, 1) * CELLS + cellOf(x, 0)]!.push(i));

  const isHidden = points.map(() => false);
  for (let i = 0; i < triangles.length; i += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => project(triangles[i + k]!)) as [Vec3, Vec3, Vec3];
    const area = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]);
    if (Math.min(a[2], b[2], c[2]) < 0.02 || Math.abs(area) < 1e-14) continue;
    const cells = ([0, 1] as const).map((axis) => [
      Math.max(0, cellOf(Math.min(a[axis], b[axis], c[axis]), axis)),
      Math.min(CELLS - 1, cellOf(Math.max(a[axis], b[axis], c[axis]), axis)),
    ]) as [[number, number], [number, number]];
    for (let row = cells[1][0]; row <= cells[1][1]; row++) {
      for (let column = cells[0][0]; column <= cells[0][1]; column++) {
        for (const k of net[row * CELLS + column]!) {
          const [x, y, far] = spots[k]!;
          const u = ((x - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (y - a[1])) / area;
          const v = ((b[0] - a[0]) * (y - a[1]) - (x - a[0]) * (b[1] - a[1])) / area;
          if (u < 0 || v < 0 || u + v > 1) continue;
          if (1 / ((1 - u - v) / a[2] + u / b[2] + v / c[2]) < far - TOUCHING) isHidden[k] = true;
        }
      }
    }
  }
  return points.filter((_, i) => !isHidden[i]);
}
