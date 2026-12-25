import { describe, expect, test } from 'vitest';
import type { Clip } from '../../modes/clips';
import { add, length, normalize, sub, type Vec3 } from '../../shared/math';
import type { PieceStart } from '../../sim/types';
import { CONTAINER, CONTAINER_SPOTS, insideHalf, type StartPose } from '../../spec/field';
import { BLOCK } from '../../spec/pieces';
import { placeOn } from '../orbit';
import { bestAngle, type Angle } from './angle';
import { evidenceOf } from './evidence';
import { fitOf } from './fit';
import { BINS, blocks, FIELD, type Solid } from './solids';
import { clip, piece, sceneOf, WINDOWS } from './testing';

const DISTANCE = 0.8;
/** From the lower rim of a block, which touches the wall, to just over its upper one. */
const ABOVE = BLOCK.height + 0.003;

/** Where the camera stands for a scene, and what hides this point from it. */
function lookAt(made: Clip, pieces: readonly PieceStart[], robots: readonly StartPose[] = []) {
  const { setup, solids, skins } = sceneOf(pieces, robots);
  const evidence = evidenceOf(made, setup, solids);
  const angle = bestAngle(evidence, solids, skins, () => DISTANCE);
  const { position } = placeOn({ target: evidence.middle, distance: DISTANCE, ...angle });
  const limbs = solids.robots.flatMap(({ drivetrain, mechanism }) => [...drivetrain, ...mechanism]);
  const hides = (point: Vec3): Solid[] => {
    const line = sub(position, point);
    const way = normalize(line);
    return [...solids.pieces, ...limbs, ...BINS, ...FIELD].filter((solid) =>
      blocks(solid, point, way, length(line)),
    );
  };
  return { angle, position, skins, hides, touch: evidence.touches[0]! };
}

describe('from the chosen side nothing hides', () => {
  const SIDES = [
    ['towards the drivers', 0, 1],
    ['at the wall of the field', 0, -1],
    ['at the left', -1, 0],
    ['at the right', 1, 0],
  ] as const;
  test.each(SIDES)('a piece at the wall %s', (_, right, ahead) => {
    for (const [i, { position }] of CONTAINER_SPOTS.entries()) {
      const half = insideHalf(CONTAINER.floor);
      const block = piece('block', [
        position[0] + right * (half.x - BLOCK.radius),
        CONTAINER.floor + BLOCK.height / 2,
        position[2] + ahead * (half.z - BLOCK.radius),
      ]);
      const seen = lookAt(clip({ pieces: [0] }), [block]);
      // Just above the piece, where the wall and the piece go apart.
      const point = add(seen.touch.at, [-0.004 * right, ABOVE, -0.004 * ahead]);
      expect(seen.hides(point), `container ${i}`).toEqual([]);
      expect(seen.skins.isFree(seen.position)).toBe(true);
    }
  });

  test('a piece on the floor behind a robot', () => {
    const made = clip({ rule: 'P-LOOSE', pieces: [0] });
    const block = piece('block', [0.5, BLOCK.height / 2, -0.4]);
    const robot = { x: 0.5, z: 0, heading: Math.PI / 2 };
    const [alone, behind] = [lookAt(made, [block]), lookAt(made, [block], [robot])];
    const point = add(behind.touch.at, [0, ABOVE, 0]);
    expect(alone.hides(point)).toEqual([]);
    expect(behind.hides(point)).toEqual([]);
    expect(behind.angle).not.toEqual(alone.angle);
  });
});

test('nothing in the way: from the side of the drivers, and not from straight above', () => {
  const { angle } = lookAt(clip({ rule: 'P-LOOSE', pieces: [0] }), [
    piece('block', [0.5, BLOCK.height / 2, -0.4]),
  ]);
  expect(Math.abs(angle.azimuth)).toBeLessThan(Math.PI / 3);
  expect(angle.elevation).toBeLessThan(Math.PI / 3);
});

test('a hit is seen from the side, with one robot left and one right', () => {
  const places = [-0.21, 0.21].map((x) => ({ x, z: 0.3, heading: 0 }));
  const { position, touch } = lookAt(clip({ rule: 'P-HIT' }), [], places);
  const way = normalize(sub(position, touch.at));
  expect(Math.abs(way[0])).toBeLessThan(0.5);
});

test.each(WINDOWS)('pieces far apart fill the width, in a window of %s', (_, aspect, edges) => {
  // One behind the other for the drivers: seen from there, they would need a tall picture.
  const blocks = [-1.3, 0.3].map((z) => piece('block', [-0.9, BLOCK.height / 2, z]));
  const { setup, solids, skins } = sceneOf(blocks);
  const evidence = evidenceOf(clip({ rule: 'P-LOOSE', pieces: [0, 1], count: 2 }), setup, solids);
  const far = (angle: Angle): number => fitOf(evidence, angle, aspect, edges).distance;
  const chosen = bestAngle(evidence, solids, skins, far);
  expect(far(chosen)).toBeLessThan(0.95 * far({ azimuth: 0, elevation: chosen.elevation }));
});
