/** Nobody can decide about a piece that is not in the picture. */
import { describe, expect, test } from 'vitest';
import { setUp } from '../modes/last-seconds/scene';
import { SITUATIONS } from '../modes/last-seconds/situations';
import { ROBOTS } from '../robots';
import { partTransforms, posePositions, solidsOf, toolPointIn } from '../robots/placing';
import { fromHeading, type Vec3 } from '../shared/math';
import { apply, compose } from '../shared/transform';
import { ownerOf, TEAMS } from '../spec/field';
import { pieceHeight } from '../spec/pieces';
import { createRig, USUAL_EDGES } from './cameras';
import { isBetween, project } from './testing';

/** A usual window, and one that lost some height to the bars of the browser. */
const WINDOWS = [1366 / 768, 1366 / 641];

const starts = TEAMS.flatMap((team) => ROBOTS.map((robot) => ({ team, robot })));

/** What the driver camera sees when the clock starts. */
function lookAt({ scene }: (typeof SITUATIONS)[number], { team, robot }: (typeof starts)[number]) {
  const { pieces, robots } = setUp(scene, { seed: 1, team, robotId: robot.id });
  const { x, z, heading } = robots[0]!.pose;
  const place = { position: [x, 0, z], rotation: fromHeading(heading) } as const;
  const tool = apply(place, toolPointIn(robot, 'carry'));
  const parts = partTransforms(robot, posePositions(robot, 'carry'));
  return {
    loose: pieces.slice(0, scene.loose.length),
    from: (aspect: number) =>
      createRig('driver').update(
        { team, robot: place.position, heading, tool, aspect, covered: USUAL_EDGES },
        0,
      ),
    isHidden: (eye: Vec3, point: Vec3): boolean =>
      robot.parts.some((part) =>
        solidsOf(part).some((solid) =>
          isBetween(solid, compose(place, parts.get(part.id)!), eye, point),
        ),
      ),
  };
}

describe.each(SITUATIONS)('$id', (situation) => {
  test('every loose piece is in the picture, between the score and the keys', () => {
    for (const start of starts) {
      const { loose, from } = lookAt(situation, start);
      for (const aspect of WINDOWS) {
        for (const { position } of loose) {
          const { x, y } = project(from(aspect), aspect, position);
          expect(Math.abs(x)).toBeLessThan(0.95);
          expect(y).toBeLessThan(1 - 2 * USUAL_EDGES.top);
          expect(y).toBeGreaterThan(2 * USUAL_EDGES.bottom - 1);
        }
      }
    }
  });

  // On the own side a sign stands over it.
  test('no piece in the nursery is behind the robot', () => {
    for (const start of starts) {
      const { loose, from, isHidden } = lookAt(situation, start);
      const eye = from(WINDOWS[0]!).position;
      for (const { kind, position } of loose) {
        const [x, y, z] = position;
        if (ownerOf(x, z) !== null) continue;
        expect(isHidden(eye, position)).toBe(false);
        expect(isHidden(eye, [x, y + 0.4 * pieceHeight(kind), z])).toBe(false);
      }
    }
  });
});
