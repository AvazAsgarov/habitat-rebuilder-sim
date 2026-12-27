import { expect, test } from 'vitest';
import { allowsCrew, allowsRewind, hasSpectators, MODES, type SessionOptions } from './index';
import { optionsFor } from './people';

const OPTIONS: SessionOptions = {
  ...{
    modeId: '',
    robotId: 'class-bot-plus',
    level: 'easy',
    treeValue: 140,
    team: 'blue',
    seed: 1,
  },
  crew: true,
};
const OPPONENTS = {
  bot: { robotId: 'tree-lifter', skill: 'rookie' },
  friend: { robotId: 'tree-lifter', level: 'easy' },
} as const;

test('two people can share a robot in every match and in practice, but not in a drill', () => {
  expect(MODES.filter(allowsCrew).map(({ id }) => id)).toEqual([
    'free-practice',
    'solo-match',
    'bot-match',
    'tournament',
  ]);
});

test('going back in time is for matches without an opponent, and not for drills', () => {
  expect(MODES.filter(allowsRewind).map(({ id }) => id)).toEqual(['free-practice', 'solo-match']);
});

test('spectators come to a match of two robots, not to practice, a drill or a match to judge', () => {
  const visited = MODES.filter(hasSpectators).map(({ id }) => id);
  expect(visited).toEqual(['bot-match', 'friend-match', 'tournament']);
});

test.each(MODES)('$id knows only the people that belong to it', (mode) => {
  const opponent = mode.opponent && OPPONENTS[mode.opponent];
  const chosen = optionsFor(mode, { ...OPTIONS, opponent: opponent ?? OPPONENTS.bot });
  expect(chosen.crew).toBe(allowsCrew(mode) ? true : undefined);
  expect(chosen.opponent).toBe(opponent);
});

test('the player chooses what the robot looks at in every match, and in no drill', () => {
  for (const mode of MODES) {
    const opponent = mode.opponent && OPPONENTS[mode.opponent];
    const { facing } = optionsFor(mode, { ...OPTIONS, facing: 'nursery', opponent });
    expect(facing, mode.id).toBe(mode.drill ? undefined : 'nursery');
  }
});
