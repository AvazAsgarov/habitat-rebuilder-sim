/** The picture at the end of a scene must show what the referee saw, not a moment before or after. */
import { expect, test } from 'vitest';
import { Session } from '../../modes';
import { ROBOTS } from '../../robots';
import { createRandom } from '../../shared/random';
import { createWorld } from '../../sim';
import { standing } from '../../sim/testing';
import type { WorldSetup } from '../../sim/types';
import { CONTAINER, CONTAINER_SPOTS, PLAN, rectToWorld } from '../../spec/field';
import { BLOCK } from '../../spec/pieces';
import { evidenceOf } from './evidence';
import { solidsOf } from './solids';

const SECONDS = 12;
/** What the eye takes for a touch, in metres. */
const TOUCH = 0.004;

/** In every container a tree, and pieces that fall on it one after the other. */
function shower(): WorldSetup['pieces'] {
  const random = createRandom(11);
  const near = () => 0.1 * (random() - 0.5);
  return CONTAINER_SPOTS.flatMap(({ position: [x, , z] }, i) => [
    ...[0, 1].map((floor) => standing('block', x, z, CONTAINER.floor + floor * BLOCK.height)),
    standing('cone', x, z, CONTAINER.floor + 2 * BLOCK.height),
    ...[0, 1].map((k) => standing(k ? 'cone' : 'block', x + near(), z + near(), 2 + i + 9 * k)),
    standing('block', x + near(), z + 0.45, 1 + i),
  ]);
}

test('every scene stops with the things touching', async () => {
  let setup!: WorldSetup;
  const session = await Session.create(
    {
      modeId: 'solo-match',
      robotId: ROBOTS[0]!.id,
      level: 'easy',
      treeValue: 140,
      team: 'blue',
      seed: 1,
    },
    ({ robots }) => {
      // Straight on it goes over the border.
      const pose = { x: -0.6, z: 0.3, heading: 0 };
      setup = { pieces: shower(), robots: robots.map((robot) => ({ ...robot, pose })) };
      return createWorld(setup);
    },
  );
  session.setInput({ held: new Set(['forward']), pressed: new Set() });
  for (let i = 0; i < SECONDS * 120; i++) session.step();
  session.update();

  const seen = new Set<string>();
  for (const clip of session.review().clips) {
    if (!['P-WALL', 'P-TREE', 'P-LOOSE', 'P-CROSS'].includes(clip.rule ?? '')) continue;
    const { scene } = session.lookAt(clip.time)!;
    const { touches } = evidenceOf(clip, setup, solidsOf(setup, scene));
    const label = `${clip.rule} at ${clip.time.toFixed(3)}`;
    if (clip.rule === 'P-CROSS') {
      // Its first step over the line, not the long way that follows.
      const border = rectToWorld(PLAN.redTape).maxX;
      expect(touches[0]!.at[0], label).toBeGreaterThan(border);
      expect(touches[0]!.at[0], label).toBeLessThan(border + 0.02);
    } else if (clip.rule === 'P-LOOSE') {
      // It counts from the moment at which it is out of the container, and then it still falls.
      expect(touches.length, label).toBe(clip.pieces.length);
    } else {
      // Several of them in one scene stop at the last one. The first ones may be over by then.
      expect(touches.length, label).toBeGreaterThan(0);
      for (const { gap } of touches) expect(gap, label).toBeLessThan(TOUCH);
    }
    seen.add(clip.rule!);
  }
  session.dispose();
  expect([...seen].sort()).toEqual(['P-CROSS', 'P-LOOSE', 'P-TREE', 'P-WALL']);
});
