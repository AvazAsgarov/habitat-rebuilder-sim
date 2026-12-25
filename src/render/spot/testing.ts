/** Helpers for the tests of this folder: scenes that somebody built by hand. */
import { Box3, Vector3 } from 'three';
import type { Clip } from '../../modes/clips';
import { getRobot, ROBOTS } from '../../robots/index';
import { posePositions } from '../../robots/placing';
import { IDENTITY, type Quat, type Vec3 } from '../../shared/math';
import type { PieceStart, SceneFrame, WorldSetup } from '../../sim/types';
import type { StartPose } from '../../spec/field';
import type { PieceKind } from '../../spec/pieces';
import { piecesFrame, placeRobot } from '../stage';
import type { Edges } from '../types';
import { skinsOf, type Limb, type Skins } from './skins';
import { solidsOf } from './solids';

export const LYING: Quat = [0, 0, Math.SQRT1_2, Math.SQRT1_2];

export const piece = (kind: PieceKind, position: Vec3, rotation: Quat = IDENTITY): PieceStart => ({
  kind,
  position,
  rotation,
});

/** The blue robot stands at the first place, the red one at the second. */
export function sceneOf(pieces: readonly PieceStart[], places: readonly StartPose[] = []) {
  const robot = ROBOTS[0]!;
  const setup: WorldSetup = {
    pieces,
    robots: places.map((pose, i) => ({
      robotId: robot.id,
      team: i === 0 ? 'blue' : 'red',
      pose,
    })),
  };
  const joints = posePositions(robot, 'carry');
  const scene: SceneFrame = {
    pieces: piecesFrame(pieces),
    robots: places.map((pose) => placeRobot(robot, pose, joints)),
  };
  return { setup, scene, solids: solidsOf(setup, scene), skins: skinsIn(setup, scene) };
}

/** What is drawn of a robot is not needed here: its simple shapes are nearly as large. */
function skinsIn({ pieces, robots }: WorldSetup, scene: SceneFrame): Skins {
  const bodies = robots.map(({ robotId }) => {
    const robot = getRobot(robotId);
    const parts = robot.parts.flatMap(({ colliders }, on) =>
      colliders.map(({ shape, at }): Limb => {
        const size: Vec3 =
          shape.type === 'box'
            ? shape.size
            : [2 * shape.radius, Math.max(shape.length, 2 * shape.radius), 2 * shape.radius];
        const box = new Box3().setFromCenterAndSize(new Vector3(...at), new Vector3(...size));
        return { box, on };
      }),
    );
    return { robot, limbs: parts };
  });
  return skinsOf(
    scene,
    pieces.map(({ kind }) => kind),
    bodies,
  );
}

export const clip = (change: Partial<Clip>): Clip => ({
  kind: 'penalty',
  team: 'blue',
  rule: 'P-WALL',
  points: -50,
  count: 1,
  time: 10,
  first: 10,
  from: 7,
  to: 12,
  at: [0, 0, 0],
  pieces: [],
  ...change,
});

/** What the replay covers in windows of these sizes. */
export const WINDOWS: readonly (readonly [string, number, Edges])[] = [
  [
    '640x360',
    640 / 360,
    {
      ...{ top: 0, bottom: 0.28, left: 0, right: 0.21 },
      corners: {
        topLeft: { width: 0.59, height: 0.17 },
        bottomLeft: { width: 0.52, height: 0.23 },
        bottomRight: { width: 0.24, height: 0.18 },
      },
    },
  ],
  [
    '1366x641',
    1366 / 641,
    {
      ...{ top: 0, bottom: 0.17, left: 0, right: 0.21 },
      corners: {
        topLeft: { width: 0.31, height: 0.11 },
        bottomLeft: { width: 0.31, height: 0.16 },
        bottomRight: { width: 0.23, height: 0.12 },
      },
    },
  ],
];
