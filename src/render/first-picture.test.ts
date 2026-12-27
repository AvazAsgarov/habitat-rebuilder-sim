/** Nobody can decide about a piece that is not in the picture. */
import { expect, test } from 'vitest';
import { setUp } from '../modes/last-seconds/scene';
import { SITUATIONS } from '../modes/last-seconds/situations';
import { ROBOTS } from '../robots';
import { toolPointIn } from '../robots/placing';
import { fromHeading } from '../shared/math';
import { apply } from '../shared/transform';
import { TEAMS } from '../spec/field';
import { createRig, USUAL_EDGES } from './cameras';
import { project } from './testing';

/** A usual window, and one that lost some height to the bars of the browser. */
const WINDOWS = [1366 / 768, 1366 / 641];

test.each(SITUATIONS)('$id shows every loose piece to the driver at the start', ({ scene }) => {
  for (const aspect of WINDOWS) {
    for (const team of TEAMS) {
      for (const robot of ROBOTS) {
        const { pieces, robots } = setUp(scene, { seed: 1, team, robotId: robot.id });
        const { x, z, heading } = robots[0]!.pose;
        const place = { position: [x, 0, z], rotation: fromHeading(heading) } as const;
        const tool = apply(place, toolPointIn(robot, 'carry'));
        const pose = createRig('driver').update(
          { team, robot: place.position, heading, tool, aspect, covered: USUAL_EDGES },
          0,
        );
        for (const { position } of pieces.slice(0, scene.loose.length)) {
          const seen = project(pose, aspect, position);
          expect(Math.abs(seen.x)).toBeLessThan(0.95);
          // Between the score and the keys.
          expect(seen.y).toBeLessThan(1 - 2 * USUAL_EDGES.top);
          expect(seen.y).toBeGreaterThan(2 * USUAL_EDGES.bottom - 1);
        }
      }
    }
  }
});
