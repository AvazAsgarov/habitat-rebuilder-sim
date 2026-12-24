/** Reads the places of big parts from a robot definition, so that no size is written down twice. */
import type { Vec3 } from '../../shared/math';
import type { Collider, Part, RobotDefinition } from '../../robots/types';

/** A collider that is a box, with its place in the part. */
export interface Box extends Collider {
  readonly size: Vec3;
}

export function partOf(robot: RobotDefinition, id: string): Part {
  const part = robot.parts.find((candidate) => candidate.id === id);
  if (!part) throw new Error(`${robot.id} has no part ${id}`);
  return part;
}

export function boxesOf(robot: RobotDefinition, id: string): Box[] {
  return partOf(robot, id).colliders.map((collider, index) => {
    if (collider.shape.type !== 'box') throw new Error(`${robot.id} ${id} ${index} is not a box`);
    return { ...collider, size: collider.shape.size };
  });
}

export function boxOf(robot: RobotDefinition, id: string, index: number): Box {
  const box = boxesOf(robot, id)[index];
  if (!box) throw new Error(`${robot.id} ${id} has no box ${index}`);
  return box;
}
