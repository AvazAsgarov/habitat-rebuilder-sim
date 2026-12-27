/** The next move to the first tree, from what is in the hand and in the containers. */
import { describe, expect, test } from 'vitest';
import type { RobotStatus } from '../../modes/types';
import { getRobot, ROBOTS } from '../../robots';
import { BUMPER } from '../../spec/field';
import { treeMove } from './first-tree';
import { robotStatus } from './testing';

const NURSERY = BUMPER.centerZ + 0.8;
const HOME = BUMPER.centerZ - 0.8;
type Loaded = Pick<RobotStatus, 'carrying' | 'cones'>;
const holds = (blocks: number, cones: number): Loaded => ({ carrying: blocks + cones, cones });

const [CLASS, LIFTER, TUBE] = ['class-bot-plus', 'tree-lifter', 'roller-tube'] as const;
/** `blocks`: they wait in a container. */
function move(robotId: string, load: Loaded, blocks: 0 | 1 | 2, z = HOME): string {
  const status = robotStatus({
    ...{ ...load, toolPoint: [-1, 0.2, z] },
    building: { blocks, ready: 0, strays: [] },
  });
  const { text, keys } = treeMove(status, getRobot(robotId), 'easy');
  return [text, ...keys].join(' ');
}

describe('behind the bumper a load goes where it brings a tree nearer', () => {
  test.each([
    [CLASS, holds(1, 0), 0, 'Drive to a blue container and set it in: 4 Space 3'],
    [CLASS, holds(1, 0), 1, 'Set it on the block in the container: 5 Space 3'],
    [CLASS, holds(1, 0), 2, 'Set it into an empty container: 4 Space 3'],
    [CLASS, holds(0, 1), 2, 'Set it on top of the two blocks: 6 Space 3'],
    [LIFTER, holds(2, 1), 0, 'Drive to a blue container and set it in: 4 Space 3'],
    [LIFTER, holds(2, 1), 1, 'Set it into an empty container: 4 Space 3'],
    [LIFTER, holds(1, 1), 1, 'Set both on the block in the container: 5 Space 3'],
    [TUBE, holds(1, 1), 1, 'Set both on the block in the container: 5 Space 3'],
    [TUBE, holds(0, 1), 2, 'Set it on top of the two blocks: 6 Space 3'],
  ] as const)('%s with %o on %i blocks', (robotId, load, blocks, line) => {
    expect(move(robotId, load, blocks)).toBe(line);
  });
});

describe('a load that no tree comes of goes back', () => {
  test.each([
    [CLASS, holds(0, 1), 0, 'Two blocks go under a cone. Take it back.'],
    [CLASS, holds(0, 1), 1, 'Two blocks go under a cone. Take it back.'],
    // Its hand does not reach the top of two blocks in a container.
    [LIFTER, holds(0, 1), 2, 'Two blocks go under a cone. Take it back.'],
    [LIFTER, holds(1, 1), 0, 'One more block goes under it. Take it back.'],
    [TUBE, holds(1, 1), 2, 'One more block goes under it. Take it back.'],
  ] as const)('%s with %o over %i blocks', (robotId, load, blocks, line) => {
    expect(move(robotId, load, blocks)).toBe(line);
  });

  test('or is put down before the way over', () => {
    expect(move(CLASS, holds(0, 1), 1, NURSERY)).toBe(
      'Two blocks go under a cone. Put it back: 2 Space',
    );
    expect(move(LIFTER, holds(1, 0), 0, NURSERY)).toBe(
      'Begin with a cone. Put the block down: 1 Space',
    );
  });
});

describe.each(ROBOTS)('$name', ({ id, capacity }) => {
  /** Everything that its hand can hold, over every number of blocks that can wait. */
  const cases = Array.from({ length: capacity + 1 }, (_, cones) =>
    Array.from({ length: capacity - cones + 1 }, (_, blocks) => holds(blocks, cones)),
  )
    .flat()
    .filter(({ carrying }) => carrying > 0)
    .flatMap((load) => ([0, 1, 2] as const).map((blocks) => ({ load, blocks })));

  test('never reads behind the bumper that the way over was wrong', () => {
    for (const { load, blocks } of cases) {
      if (move(id, load, blocks, NURSERY) !== 'Drive straight over the yellow bumper.') continue;
      expect(move(id, load, blocks), JSON.stringify({ load, blocks })).toMatch(/^(Drive to|Set)/);
    }
  });

  test('has lines that can be read at a glance', () => {
    for (const { load, blocks } of cases) {
      for (const z of [NURSERY, HOME]) {
        expect(move(id, load, blocks, z).split(':')[0]!.length).toBeLessThan(50);
      }
    }
  });
});
