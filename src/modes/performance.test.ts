import { expect, test } from 'vitest';
import type { Action } from '../control/types';
import { ROBOTS } from '../robots';
import { createRandom } from '../shared/random';
import { createWorld } from '../sim';
import { Session } from './index';

const PLAYED = 10;
/** Sixty pictures a second, two steps of the physics for each. */
const PICTURES = 60;

/**
 * Processor time, because other programs on the computer do not change it much. A busy computer
 * slows even that down: try again.
 */
test.each(ROBOTS)(
  'a second of a match against $name takes less than 0.6 seconds of work',
  { retry: 2, timeout: 60_000 },
  async ({ id }) => {
    const random = createRandom(3);
    const session = await Session.create(
      {
        modeId: 'bot-match',
        robotId: 'class-bot-plus',
        level: 'medium',
        treeValue: 140,
        team: 'blue',
        seed: 3,
        opponent: { robotId: id, skill: 'champion' },
      },
      createWorld,
    );
    const play = (held: readonly Action[]): void => {
      session.setInput({ held: new Set(held), pressed: new Set() });
      for (let picture = 0; picture < PICTURES; picture++) {
        session.step();
        session.step();
        session.update();
      }
    };
    for (let countdown = 0; countdown < 3; countdown++) play([]);

    const costs: number[] = [];
    for (let second = 0; second < PLAYED; second++) {
      const before = process.cpuUsage();
      play(random() < 0.5 ? ['forward', 'left'] : ['forward', 'right']);
      const { user, system } = process.cpuUsage(before);
      costs.push((user + system) / 1000);
    }
    expect(costs.sort((a, b) => a - b)[PLAYED >> 1]).toBeLessThan(600);
    session.dispose();
  },
);
