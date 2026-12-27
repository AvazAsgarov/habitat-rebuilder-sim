import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { EDITION } from '../replay/edition';
import type { BestRun } from './best-runs';
import {
  SKILLS,
  isReached,
  lacks,
  lostToRewinds,
  nextStep,
  pathOf,
  proves,
  type Evidence,
} from './path';
import { loadResults, saveResult } from './results';
import type { SavedResult, Stars } from './types';

const match = (change: Partial<SavedResult> = {}): SavedResult => ({
  date: '2027-01-02T10:00:00.000Z',
  modeId: 'solo-match',
  robotId: 'class-bot-plus',
  level: 'easy',
  pace: 'calm',
  treeValue: 140,
  seconds: 180,
  total: 0,
  earned: 0,
  penalties: 0,
  trees: 0,
  ...change,
});
const against = (skill: 'rookie' | 'regular' | 'champion', mine: number, its: number) =>
  match({ modeId: 'bot-match', total: mine, opponent: { robotId: 'x', skill, total: its } });
const run = (modeId: string, stars: Stars, mostStars = stars): BestRun => ({
  ...{ modeId, robotId: 'tree-lifter', pace: 'calm', level: 'easy', value: 20 },
  ...{ better: 'higher', stars, mostStars, date: '2027-01-02T10:00:00.000Z', version: '0.4.0' },
  edition: EDITION,
});

const NOTHING: Evidence = { results: [], runs: [], steps: [] };
/** The ids of all skills that this player has reached. */
const done = (evidence: Partial<Evidence>): string[] =>
  pathOf({ ...NOTHING, ...evidence })
    .filter(({ isDone }) => isDone)
    .map(({ skill }) => skill.id);
const next = (evidence: Partial<Evidence>) => nextStep(pathOf({ ...NOTHING, ...evidence }));

/** Every drill that some step asks for, and those of them that one drives against the clock. */
const DRILLS = SKILLS.flatMap(({ target, modeIds }) => (target.kind === 'stars' ? modeIds : []));
const DRIVING = SKILLS.find(({ id }) => id === 'all-stars')!.modeIds;

const EVERYTHING: Evidence = {
  results: [match({ trees: 3, earned: 420 }), against('champion', 900, 500)],
  runs: [...new Set(DRILLS)].map((id) => run(id, 3)),
  steps: ['tournament'],
};

describe('the next step', () => {
  test('of a new player is the first skill', () => {
    expect(next({})).toMatchObject({ skill: { id: 'bumper' }, modeId: 'free-practice' });
  });

  test('of a new player has no clock until the first tree', () => {
    const modes = SKILLS.map(({ modeIds }) => modeIds[0]);
    expect(modes.slice(0, 3)).toEqual(['free-practice', 'free-practice', 'solo-match']);
    expect(modes.slice(3)).not.toContain('free-practice');
  });

  test('is the first one that is missing, whatever was reached after it', () => {
    const results = [match({ trees: 4, earned: 560 })];
    expect(next({ results })?.skill.id).toBe('no-touch');
    expect(next({ results, runs: [run('precision', 1)] })?.skill.id).toBe('rival');
    expect(next({ runs: [run('ramp-run', 1)] })?.skill.id).toBe('first-block');
  });

  describe('is never what the player has just done', () => {
    const four = { trees: 4, earned: 560, penalties: -20, total: 540 };
    const drill = (modeId: string, stars: Stars = 0) =>
      match({ modeId, seconds: 40, drill: { value: 9, stars } });

    test('after a match, whether it was won or lost', () => {
      for (const skill of ['rookie', 'regular', 'champion'] as const) {
        const lost = { ...against(skill, 540, 980), ...four };
        expect(next({ results: [lost] })?.skill.id).toBe('no-touch');
        const won = { ...against(skill, 540, 280), ...four };
        // Whoever has won has collected beside a rival. The clean match is still open.
        expect(next({ results: [won], runs: [run('precision', 1)] })?.skill.id).toBe('clean-match');
        const clean = { ...won, penalties: 0 };
        expect(next({ results: [clean], runs: [run('precision', 1)] })?.skill.id).toBe(
          'last-seconds',
        );
      }
    });

    test('after more trees than containers without a penalty: some stand side by side', () => {
      const trees = (count: number) => match({ trees: count, earned: 140 * count });
      expect(next({ results: [trees(4)] })?.skill.id).toBe('no-touch');
      expect(next({ results: [trees(5)] })?.skill.id).toBe('rival');
    });

    test('after a drill, also without a star', () => {
      expect(done({ results: [drill('ramp-run')] })).toEqual(['bumper']);
      expect(done({ results: [drill('nursery-rush')] })).toEqual(['bumper']);
      expect(done({ results: [drill('precision')] })).toEqual(['first-block', 'first-tree']);
      // There somebody else has built most of it.
      expect(done({ results: [drill('last-seconds', 1)] })).toEqual([]);
      // The pieces of that drill lie on the side of the containers.
      expect(next({ results: [drill('precision', 1)] })?.skill.id).toBe('bumper');
    });

    test('nor after a drill whose result is long gone, as its best run is kept', () => {
      expect(done({ runs: [run('ramp-run', 0)] })).toEqual(['bumper']);
      expect(done({ runs: [run('precision', 0)] })).toEqual(['first-block', 'first-tree']);
    });
  });

  test('is what the steps before did not show: trees count for everything below them', () => {
    // Before 0.6 a match kept only the step that it was played for.
    expect(done({ steps: ['three-trees'] })).toEqual([
      ...['bumper', 'first-block', 'first-tree', 'three-trees'],
    ]);
    expect(done({ steps: ['first-tree'] })).toEqual(['first-block', 'first-tree']);
  });

  test('is none when everything is done', () => {
    expect(next(EVERYTHING)).toBeNull();
    expect(done(EVERYTHING)).toHaveLength(SKILLS.length);
  });

  test('of three stars in every driving drill is the drill where some are missing', () => {
    const all = (runs: BestRun[]) =>
      pathOf({ ...NOTHING, runs }).find(({ skill }) => skill.id === 'all-stars')!;
    expect(all([]).modeId).toBe('ramp-run');
    expect(all([run('ramp-run', 3), run('precision', 2)]).modeId).toBe('precision');
    expect(all([run('ramp-run', 3), run('precision', 3)])).toMatchObject({
      isDone: false,
      modeId: 'nursery-rush',
    });
  });
});

test('a tournament is done when its table says so, and no single match shows it', () => {
  const skill = SKILLS.at(-1)!;
  expect(skill.id).toBe('tournament');
  expect(next({ ...EVERYTHING, steps: [] })).toMatchObject({ skill, modeId: 'tournament' });
  for (const result of EVERYTHING.results) expect(proves(result, skill)).toBe(false);
  // Whoever has played one has not beaten everybody.
  expect(done({ steps: ['tournament'] })).toEqual(['tournament']);
});

test('what was reached in the middle of a match is done, whatever the match ended with', () => {
  const results = [match({ total: -50 })];
  expect(done({ results, steps: ['first-block'] })).toEqual(['first-block']);
  // A step of another version.
  expect(done({ steps: ['juggling'] })).toEqual([]);
});

test('during a match only what a driver carries and builds can be reached', () => {
  const at = (earned: number, trees: number, rewinds = 0, hasCrossed = false) =>
    SKILLS.filter((skill) => isReached(skill, { hasCrossed, earned, trees }, rewinds)).map(
      ({ id }) => id,
    );
  expect(at(0, 0)).toEqual([]);
  expect(at(0, 0, 3, true)).toEqual(['bumper']);
  expect(at(10, 0)).toEqual(['first-block']);
  expect(at(140, 1)).toEqual(['first-block', 'first-tree']);
  expect(at(420, 3)).toEqual(['first-block', 'first-tree', 'three-trees']);
  expect(at(420, 3, 1)).toEqual(['first-block', 'first-tree']);
});

test('a skill grows on the way to its target', () => {
  const share = (id: string, evidence: Partial<Evidence>) =>
    pathOf({ ...NOTHING, ...evidence }).find(({ skill }) => skill.id === id)!.share;
  const [half, whole, all] = [0.5, 1, DRIVING.length];
  expect(share('two-stars', { runs: [run('ramp-run', 1), run('precision', 3)] })).toBeCloseTo(
    (half + whole) / all,
  );
  expect(share('all-stars', { runs: [run('ramp-run', 3)] })).toBeCloseTo(whole / all);
  expect(share('three-trees', { results: [match({ trees: 2 })] })).toBeCloseTo(2 / 3);
  expect(share('three-trees', { results: [match({ trees: 8, seconds: 999 })] })).toBe(0);
  expect(share('beat-rookie', { results: [against('rookie', 10, 90)] })).toBe(0);
  expect(pathOf(EVERYTHING).every((step) => step.share === 1)).toBe(true);
});

describe('a skill is reached', () => {
  test('by the stars of a drill, and two stars reach what needs one', () => {
    expect(done({ runs: [run('precision', 1)] })).toContain('no-touch');
    expect(done({ runs: DRIVING.map((id) => run(id, 2)) })).toEqual([
      ...['bumper', 'first-block', 'first-tree', 'no-touch', 'rival', 'two-stars'],
    ]);
    expect(done({ runs: [run('precision', 0)] })).not.toContain('no-touch');
  });

  test('for good, also when a new version measured the best run again', () => {
    expect(done({ runs: [run('precision', 0, 2)] })).toContain('no-touch');
  });

  test('by a drill in the list of results, when its best run is not there', () => {
    const drill = match({ modeId: 'precision', drill: { value: 25, stars: 1 } });
    expect(done({ results: [drill] })).toContain('no-touch');
  });

  test('by a block that stands, whatever the penalties cost', () => {
    const poor = { modeId: 'free-practice', earned: 10, penalties: -300, total: -290 };
    expect(done({ results: [match(poor)] })).toEqual(['bumper', 'first-block']);
    expect(done({ results: [match({ penalties: -50, total: -50 })] })).toEqual([]);
  });

  test('by trees: one in any mode, three only in the time of a match', () => {
    const free = { modeId: 'free-practice', penalties: -20 };
    expect(done({ results: [match({ ...free, trees: 5, seconds: 900 })] })).toEqual(['first-tree']);
    expect(done({ results: [match({ penalties: -20, trees: 2 })] })).toEqual(['first-tree']);
    expect(done({ results: [match({ penalties: -20, trees: 3 })] })).toEqual([
      ...['first-tree', 'three-trees'],
    ]);
  });

  test('by a whole match with a tree and without a penalty', () => {
    expect(done({ results: [match({ trees: 1 })] })).toContain('clean-match');
    expect(done({ results: [match()] })).toEqual([]);
    expect(done({ results: [match({ trees: 1, seconds: 120 })] })).not.toContain('clean-match');
    expect(done({ results: [match({ trees: 1, seconds: 600 })] })).not.toContain('clean-match');
    expect(done({ results: [match({ trees: 1, penalties: -20 })] })).not.toContain('clean-match');
  });

  test('by beating a bot or a better one, but not by a draw or a match that was stopped', () => {
    expect(done({ results: [against('rookie', 150, 140)] })).toEqual(['rival', 'beat-rookie']);
    expect(done({ results: [against('champion', 150, 140)] })).toEqual([
      'rival',
      'beat-rookie',
      'beat-regular',
      'beat-champion',
    ]);
    expect(done({ results: [against('rookie', 140, 140)] })).toEqual([]);
    expect(done({ results: [{ ...against('rookie', 150, 0), seconds: 40 }] })).toEqual([]);
  });

  test('after going back in a match only by what a new player does first', () => {
    const results = [match({ trees: 3, earned: 420, total: 420, rewinds: 1 })];
    expect(done({ results })).toEqual(['bumper', 'first-block', 'first-tree']);
    const three = pathOf({ results, runs: [], steps: [] }).find(
      ({ skill }) => skill.id === 'three-trees',
    );
    expect(three!.share).toBe(0);
  });

  test('and a match says which steps it lost by going back', () => {
    const lost = (change: Partial<SavedResult>, evidence: Partial<Evidence> = {}) =>
      lostToRewinds({ ...NOTHING, results: [match(change)], ...evidence }).map(({ id }) => id);
    const three = { trees: 3, earned: 420, total: 420, penalties: -20 };
    expect(lost({ ...three, rewinds: 2 })).toEqual(['three-trees']);
    expect(lost({ ...three, penalties: 0, rewinds: 1 })).toEqual(['clean-match', 'three-trees']);
    // Nothing went back, nothing was good enough, or it had been done before.
    expect(lost(three)).toEqual([]);
    expect(lost({ ...three, trees: 2, rewinds: 1 })).toEqual([]);
    expect(lost({ ...three, rewinds: 1 }, { steps: ['three-trees'] })).toEqual([]);
    expect(lostToRewinds(NOTHING)).toEqual([]);
  });

  test('and whatever is missing for one has a name', () => {
    const missing = (id: string, change: Partial<SavedResult>) =>
      lacks(
        match(change),
        SKILLS.find((skill) => skill.id === id)!,
      );
    expect(missing('clean-match', { trees: 1, penalties: -50, seconds: 39 })).toEqual([
      ...['time', 'clean'],
    ]);
    expect(missing('clean-match', { trees: 1, seconds: 600 })).toEqual(['match']);
    expect(missing('first-block', { seconds: 600 })).toEqual(['block']);
    expect(missing('three-trees', { trees: 2, seconds: 39 })).toEqual(['trees']);
    expect(missing('beat-rookie', { total: 500 })).toEqual(['points']);
    expect(missing('clean-match', { trees: 1 })).toEqual([]);
    expect(missing('clean-match', { trees: 1, rewinds: 1 })).toEqual(['rewind']);
    expect(missing('three-trees', { trees: 2, rewinds: 1 })).toEqual(['rewind', 'trees']);
    expect(missing('first-tree', { trees: 1, rewinds: 9 })).toEqual([]);
  });

  test('never by two people, who share a robot or play against each other', () => {
    const great = { trees: 3, earned: 420, total: 900 };
    const friend = { robotId: 'x', total: 0 };
    const results = [
      match({ ...great, crew: true }),
      { ...against('champion', 900, 0), crew: true } as const,
      match({ ...great, modeId: 'friend-match', opponent: friend }),
    ];
    expect(done({ results })).toEqual([]);
    for (const result of results) {
      expect(SKILLS.map((skill) => lacks(result, skill))).toEqual(SKILLS.map(() => ['alone']));
    }
    // And going back is not what it lacked.
    expect(lostToRewinds({ ...NOTHING, results: [{ ...results[0]!, rewinds: 1 }] })).toEqual([]);
  });

  test('by a run of Precision that ended at a wall only as far as its first block', () => {
    const touched = { ...run('precision', 0), value: 0 };
    expect(done({ runs: [touched] })).toEqual(['first-block']);
    const drill = match({ modeId: 'precision', drill: { value: 0, stars: 0 } });
    expect(done({ results: [drill] })).toEqual(['first-block']);
  });

  test('never by a drill that did not count', () => {
    const drill = match({ modeId: 'precision', trees: 3, drill: { value: null, stars: 0 } });
    expect(done({ results: [drill] })).toEqual([]);
  });
});

describe('what was reached', () => {
  beforeEach(() => {
    const items = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => items.get(key) ?? null,
      setItem: (key: string, value: string) => void items.set(key, value),
    });
  });
  afterEach(() => vi.unstubAllGlobals());

  test('stays, however many better matches follow', () => {
    const { opponent: _, ...finished } = match();
    const play = (total: number, trees: number, endPenalties: number) =>
      saveResult({
        ...finished,
        score: { total, earned: total, trees, endPenalties, playPenalties: 0 },
      });
    play(140, 1, 0);
    for (let total = 200; total < 450; total++) play(total, 0, -20);
    expect(loadResults()).toHaveLength(200);
    expect(done({ results: loadResults() })).toEqual([
      ...['bumper', 'first-block', 'first-tree', 'clean-match'],
    ]);
  });
});

test('every skill has its own short name and one short sentence', () => {
  expect(new Set(SKILLS.map(({ id }) => id)).size).toBe(SKILLS.length);
  expect(new Set(SKILLS.map(({ title }) => title)).size).toBe(SKILLS.length);
  for (const { title, why } of SKILLS) {
    expect(title.length, title).toBeLessThanOrEqual(26);
    expect(why, title).toMatch(/^[A-Z].{8,48}\.$/);
  }
});
