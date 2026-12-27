import { describe, expect, test } from 'vitest';
import { MODES } from '../../modes';
import { SKILLS, pathOf, type BestRun, type Step } from '../../progress';
import type { SavedResult } from '../../progress/types';
import { EDITION } from '../../replay';
import { ROBOTS } from '../../robots';
import { goalOf, offerOf, stepsDone } from './path-words';

const robot = ROBOTS[0]!;
const modeOf = (step: Step) => MODES.find(({ id }) => id === step.modeId)!;
const drills = MODES.filter(({ drill }) => drill);
const run = (modeId: string, change: Partial<BestRun> = {}): BestRun => ({
  ...{ modeId, robotId: robot.id, pace: 'calm', level: 'easy', value: 9.7, better: 'lower' },
  ...{ stars: 3, mostStars: 3, date: '2027-01-02T10:00:00.000Z' },
  ...{ version: '0.4.0', edition: EDITION },
  ...change,
});
const won: SavedResult = {
  ...{ date: '2027-01-02T10:00:00.000Z', modeId: 'bot-match', robotId: robot.id, level: 'easy' },
  ...{ pace: 'calm', treeValue: 140, seconds: 180, total: 900, earned: 900, penalties: 0 },
  ...{ trees: 3, opponent: { robotId: robot.id, skill: 'champion', total: 1 } },
};
/** The table of a tournament tells when it was played, and no result shows it. */
const steps = ['tournament'];
const offer = (results: SavedResult[], runs: BestRun[]) =>
  offerOf(pathOf({ results, runs, steps }), MODES, runs, robot);

test('every skill is played in a mode that exists, and has a goal for every robot', () => {
  for (const step of pathOf({ results: [], runs: [], steps: [] })) {
    for (const id of step.skill.modeIds) expect(MODES.map((mode) => mode.id)).toContain(id);
    for (const { id } of ROBOTS) {
      const goal = goalOf(step, modeOf(step), { robotId: id, pace: 'full' });
      expect(goal, step.skill.id).not.toMatch(/undefined|NaN/);
      expect(goal.length).toBeLessThan(45);
    }
  }
});

test('the goal beside a rival is to win, not a time', () => {
  const step = pathOf({ results: [], runs: [], steps: [] }).find(
    ({ skill }) => skill.id === 'rival',
  )!;
  expect(goalOf(step, modeOf(step), { robotId: robot.id, pace: 'calm' })).toBe('Beat the rival');
});

describe('what to do next', () => {
  test('is the first step of the path, with the bot that it needs', () => {
    expect(offer([], [])).toMatchObject({
      title: SKILLS[0]!.title,
      change: { modeId: SKILLS[0]!.modeIds[0] },
    });
    const beaten = { ...won, trees: 3, opponent: { ...won.opponent!, skill: 'rookie' as const } };
    const runs = drills.map(({ id, drill }) =>
      run(id, drill!.situations ? {} : { stars: 2, mostStars: 2 }),
    );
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

  test('or another situation, where a drill has several', () => {
    const [old, late] = ['2027-01-02', '2027-01-09'].map((day) => `${day}T10:00:00.000Z`);
    const runs = drills.map(({ id, drill }) => run(id, { date: drill!.situations ? old : late }));
    expect(offer([won], runs)).toMatchObject({
      title: 'Try another situation',
      change: { modeId: 'last-seconds' },
    });
  });

  test('or else the drill whose record has stood longest', () => {
    const runs = drills.map(({ id }, i) => run(id, { date: `2027-01-0${i === 0 ? 9 : 3 + i}` }));
    const { change, title } = offer([won], runs);
    expect(change.modeId).toBe(drills[1]!.id);
    expect(title).toMatch(/^Beat your 9\.70 s$|^Beat your 9 mm$|^Beat your 10 mm$/);
  });
});

describe('a result that finishes a step', () => {
  const nothing = { results: [], runs: [], steps: [] };
  const { opponent: _, ...alone } = won;
  const block = { ...alone, earned: 10, trees: 0, penalties: -50 };
  const tree = { ...alone, trees: 1 };
  const all = drills.map(({ id }) => run(id));

  test('says which one, and what the player can do now', () => {
    expect(stepsDone(nothing, { ...nothing, results: [block] })).toEqual({
      title: `Steps 1 and 2 of ${SKILLS.length} done`,
      skills: ['Get over the bumper', 'Place a block'],
    });
    const drill = { ...nothing, runs: [run('ramp-run', { stars: 1, mostStars: 1 })] };
    expect(stepsDone(nothing, drill)).toEqual({
      title: `Step 1 of ${SKILLS.length} done`,
      skills: ['Get over the bumper'],
    });
  });

  test('names all of them when it finishes several', () => {
    expect(stepsDone(nothing, { ...nothing, results: [tree] })).toEqual({
      title: `Steps 1, 2, 3 and 5 of ${SKILLS.length} done`,
      skills: ['Get over the bumper', 'Place a block', 'Finish a tree', 'Play without a penalty'],
    });
  });

  test('is silent when the same is reached again, or only a part of a step', () => {
    const known = { ...nothing, results: [tree] };
    expect(stepsDone(known, { ...known, results: [tree, tree] })).toBeNull();
    const one = { ...nothing, runs: [run('ramp-run', { stars: 1, mostStars: 1 })] };
    const two = { ...nothing, runs: [run('ramp-run', { stars: 2, mostStars: 2 })] };
    expect(stepsDone(one, two)).toBeNull();
  });

  test('says so when it was the last one', () => {
    const before = { results: [won], runs: all.slice(1), steps };
    expect(stepsDone(before, { ...before, runs: all })?.title).toBe(
      `All ${SKILLS.length} steps done`,
    );
  });
});
