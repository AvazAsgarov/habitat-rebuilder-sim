import { expect, test } from 'vitest';
import type { BotSkill } from '../../src/control/bot';
import type { BotAnswer } from './match';
import { botMeasurementOf, botTable, oddities } from './summary';

const answer = (skill: BotSkill, points: number, more: Partial<BotAnswer> = {}): BotAnswer => ({
  job: { robotId: 'digger', skill, seed: 1, foe: 'nobody', foeRobot: 'digger' },
  points,
  trees: Math.floor(points / 140),
  foePoints: 0,
  penalties: [],
  stood: { seconds: 4, since: 20 },
  rescues: 0,
  hasLeft: false,
  cost: 0.03,
  worst: 2,
  slowSteps: 0,
  ...more,
});

test('the numbers of a robot are the averages of its own matches', () => {
  const answers = [
    answer('rookie', 140),
    answer('rookie', 280),
    answer('regular', 420),
    answer('champion', 700),
  ];
  const measured = botMeasurementOf(answers, 'digger');
  expect(measured.rookie).toEqual({ points: 210, trees: 1.5, lowest: 140, highest: 280 });
  expect(measured.champion.points).toBe(700);
  expect(botTable([measured], (id) => `The ${id}`).split('\n')).toEqual([
    '| Bot | The digger |',
    '| --- | --- |',
    '| Points, Rookie | **210** (140 to 280) |',
    '| Trees, Rookie | 1.5 |',
    '| Points, Regular | **420** (420 to 420) |',
    '| Trees, Regular | 3 |',
    '| Points, Champion | **700** (700 to 700) |',
    '| Trees, Champion | 5 |',
  ]);
});

test('only what a player would find strange is worth a look', () => {
  expect(oddities(answer('rookie', 140, { penalties: ['P-LOOSE'] }))).toEqual([]);
  expect(
    oddities(
      answer('champion', 0, {
        penalties: ['P-HIT', 'P-HIT'],
        stood: { seconds: 25.4, since: 154.2 },
        rescues: 1,
        hasLeft: true,
        slowSteps: 3,
      }),
    ),
  ).toEqual([
    'stood 25 s from 154 s',
    '1 x rescued',
    '2 x hit the other robot',
    'a robot left the field',
    '3 steps over 4 ms',
  ]);
});
