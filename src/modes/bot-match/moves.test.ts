import { expect, test } from 'vitest';
import type { RobotCommand } from '../../sim/types';
import { playAgainst, type MatchOptions } from '../testing/play-bot';

async function commandsOf(options: MatchOptions): Promise<RobotCommand[]> {
  const commands: RobotCommand[] = [];
  await playAgainst({ ...options, watch: (_, { command }) => commands.push(command) });
  return commands;
}

test('the same seed gives the same moves, another seed gives others', async () => {
  const options = {
    robotId: 'tree-lifter',
    skill: 'regular',
    foe: { robotId: 'class-bot-plus', skill: 'rookie' },
    seconds: 12,
  } as const;
  const first = await commandsOf({ ...options, seed: 3 });
  expect(first).toHaveLength(12 * 120);
  expect(await commandsOf({ ...options, seed: 3 })).toEqual(first);
  expect(await commandsOf({ ...options, seed: 4 })).not.toEqual(first);
}, 120_000);
