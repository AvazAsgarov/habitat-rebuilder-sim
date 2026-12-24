import { describe, expect, test } from 'vitest';
import { version } from '../../../package.json';
import { MODES } from '../../modes';
import { SKILLS, pathOf, type BestRun, type Step } from '../../progress';
import type { SavedResult } from '../../progress/types';
import { ROBOTS } from '../../robots';
import { goalOf, offerOf } from './path-words';

const robot = ROBOTS[0]!;
const modeOf = (step: Step) => MODES.find(({ id }) => id === step.modeId)!;
const drills = MODES.filter(({ drill }) => drill);
const run = (modeId: string, change: Partial<BestRun> = {}): BestRun => ({
  ...{ modeId, robotId: robot.id, pace: 'calm', level: 'easy', value: 9.7, better: 'lower' },
  ...{ stars: 3, mostStars: 3, date: '2027-01-02T10:00:00.000Z', version },
  ...change,
});
const won: SavedResult = {
  ...{ date: '2027-01-02T10:00:00.000Z', modeId: 'bot-match', robotId: robot.id, level: 'easy' },
  ...{ pace: 'calm', treeValue: 140, seconds: 180, total: 900, earned: 900, penalties: 0 },
  ...{ trees: 3, opponent: { robotId: robot.id, skill: 'champion', total: 1 } },
};
const offer = (results: SavedResult[], runs: BestRun[]) =>
  offerOf(pathOf({ results, runs }), MODES, runs, robot);

test('every skill is played in a mode that exists, and has a goal for every robot', () => {
  for (const step of pathOf({ results: [], runs: [] })) {
    for (const id of step.skill.modeIds) expect(MODES.map((mode) => mode.id)).toContain(id);
    for (const { id } of ROBOTS) {
      const goal = goalOf(step, modeOf(step), id);
      expect(goal, step.skill.id).not.toMatch(/undefined|NaN/);
      expect(goal.length).toBeLessThan(45);
    }
  }
});

describe('what to do next', () => {
  test('is the first step of the path, with the bot that it needs', () => {
    expect(offer([], [])).toMatchObject({
      title: SKILLS[0]!.title,
      change: { modeId: SKILLS[0]!.modeIds[0] },
    });
    const beaten = { ...won, trees: 3, opponent: { ...won.opponent!, skill: 'rookie' as const } };
    const runs = drills.map(({ id }) => run(id, { stars: 2, mostStars: 2 }));
    expect(offer([beaten, { ...won, opponent: undefined }], runs).change).toEqual({
      modeId: 'bot-match',
      botSkill: 'regular',
    });
  });

  test('after the last step is a drill without a run of this robot', () => {
    const runs = drills.map(({ id }, i) => run(id, i === 1 ? { robotId: ROBOTS[1]!.id } : {}));
    expect(offer([won], runs)).toEqual({
      about: drills[1]!.title,
      title: `Try it with ${robot.name}`,
      change: { modeId: drills[1]!.id },
    });
  });

  test('or else the drill whose record has stood longest', () => {
    const runs = drills.map(({ id }, i) => run(id, { date: `2027-01-0${i === 0 ? 9 : 3 + i}` }));
    const { change, title } = offer([won], runs);
    expect(change.modeId).toBe(drills[1]!.id);
    expect(title).toMatch(/^Beat your 9\.70 s$|^Beat your 9 mm$|^Beat your 10 mm$/);
  });
});
