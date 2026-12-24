/** Places robots and pieces by hand, for pictures that need no physics. */
import { fromAxisAngle, fromHeading, IDENTITY, type Transform } from '../shared/math';
import { compose } from '../shared/transform';
import { partTransforms, type JointValues } from '../robots/placing';
import type { RobotDefinition, Wheel } from '../robots/types';
import type { PieceStart } from '../sim/types';
import { CONTAINER, CONTAINER_SPOTS, type StartPose, type Team } from '../spec/field';
import { BLOCK, CONE, type PieceKind } from '../spec/pieces';

/** Seen from the field: a place in the frame of a robot that stands `at` this pose. */
export const inField = (at: StartPose, place: Transform): Transform =>
  compose({ position: [at.x, 0, at.z], rotation: fromHeading(at.heading) }, place);

/**
 * Positions of all parts and wheels for given joint positions, in the order of SceneFrame. `rolled`
 * says how far a wheel has turned forward, in radians.
 */
export function placeRobot(
  robot: RobotDefinition,
  at: StartPose,
  joints: JointValues,
  rolled: (wheel: Wheel) => number = () => 0,
): Float32Array {
  const places = partTransforms(robot, joints);
  const local: Transform[] = [
    ...robot.parts.map(({ id }) => places.get(id)!),
    ...robot.wheels.map((wheel) => ({
      position: wheel.at,
      rotation: fromAxisAngle([0, 0, 1], -rolled(wheel)),
    })),
  ];
  return new Float32Array(
    local.flatMap((place) => {
      const { position, rotation } = inField(at, place);
      return [...position, ...rotation];
    }),
  );
}

export const piecesFrame = (pieces: readonly PieceStart[]): Float32Array =>
  new Float32Array(pieces.flatMap(({ position, rotation }) => [...position, ...rotation]));

/** The three pieces of one tree standing in a container, `offset` metres along its long side. */
export function treeAt(team: Team, index: number, offset: number): PieceStart[] {
  const spot = CONTAINER_SPOTS.find((c) => c.team === team && c.index === index)!;
  const x = spot.position[0] + offset;
  const z = spot.position[2];
  const base = CONTAINER.floor;
  return [
    { kind: 'block', position: [x, base + BLOCK.height / 2, z], rotation: IDENTITY },
    { kind: 'block', position: [x, base + 1.5 * BLOCK.height, z], rotation: IDENTITY },
    {
      kind: 'cone',
      position: [x, base + 2 * BLOCK.height + CONE.height / 2, z],
      rotation: IDENTITY,
    },
  ];
}

/** Quarter of the container's length: two trees share the floor evenly there. */
export const TREE_OFFSET = CONTAINER.bottomLength / 4;

/** Opening of each finger around a piece that is held this far above its base. */
export const gripFor = (kind: PieceKind, above = 0.015): number =>
  kind === 'block' ? BLOCK.radius + 0.003 : CONE.radius * (1 - above / CONE.height) + 0.003;
