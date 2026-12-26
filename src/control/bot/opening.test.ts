/** The first seconds: nobody knows yet what the other robot is up to. */
import { expect, test } from 'vitest';
import { BUMPER } from '../../spec/field';
import type { BotSkill } from './types';
import { SKILLS } from './skills';
import { playAgainst } from './testing';

/** Slower than this it does not drive anywhere. On the slope of the bumper it may roll back a little. */
const LOOKS = 0.3;

test.each(Object.keys(SKILLS) as BotSkill[])(
  'a %s stops at the bumper and looks at the other robot before it goes on',
  { timeout: 60_000 },
  async (skill) => {
    let [isThere, last, looked] = [false, 0, 0];
    await playAgainst({
      robotId: 'class-bot-plus',
      skill,
      seed: 1,
      foe: 'at the containers',
      seconds: 7,
      watch: ({ robots, time }) => {
        const { position, velocity } = robots[0]!;
        isThere ||= position[2] < 0.6;
        const isBefore = position[2] > BUMPER.centerZ && position[2] < 0.6;
        const looks = isThere && isBefore && Math.hypot(velocity[0], velocity[2]) < LOOKS;
        if (looks) looked += time - last;
        last = time;
      },
    });
    expect(looked).toBeGreaterThan(0.5);
  },
);
