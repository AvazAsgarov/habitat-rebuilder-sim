import { describe, expect, test } from 'vitest';
import { getMode } from '../modes';
import { precisionPilot } from '../modes/precision/pilot';
import { rampRunPilot } from '../modes/ramp-run/pilot';
import { drillOptions, playDrill } from '../modes/testing/play-drill';
import type { SessionStatus } from '../modes/types';
import { LEARNER } from '../control/autopilot';
import { SKILLS, type Evidence } from '../progress';
import { ROBOTS } from '../robots';
import { BUMPER, TEAMS } from '../spec/field';
import { PathWatch } from './path-watch';

const NOTHING: Evidence = { results: [], runs: [], steps: [] };
const NURSERY = BUMPER.centerZ + 0.5;
const HOME = BUMPER.centerZ - 0.5;

const at = (carrying: number, z: number, earned = 0, trees = 0, rewinds = 0) =>
  ({
    robot: { team: 'blue', carrying, toolPoint: [0, 0.2, z] },
    scores: { blue: { earned, trees } },
    rewinds,
  }) as unknown as SessionStatus;

/** The ids of what is reached by these moments, in this order. */
function seen(modeId: string, moments: readonly SessionStatus[], known = NOTHING): string[] {
  const watch = new PathWatch();
  watch.start(getMode(modeId), known, null);
  return moments.flatMap((moment) => watch.see(moment).map(({ id }) => id));
}

describe('a load is carried over the bumper', () => {
  test('when it was in the hand on both sides', () => {
    expect(seen('solo-match', [at(0, NURSERY), at(1, NURSERY), at(1, HOME)])).toEqual(['bumper']);
    expect(seen('solo-match', [at(1, NURSERY), at(1, BUMPER.centerZ - 0.01)])).toEqual([]);
  });

  test('but not when it was lost on the way, or taken behind the bumper', () => {
    expect(seen('solo-match', [at(1, NURSERY), at(0, BUMPER.centerZ), at(1, HOME)])).toEqual([]);
    expect(seen('precision', [at(0, HOME), at(1, HOME), at(3, HOME)])).toEqual([]);
  });
});

test('what stood there from the start is nobody\u2019s work', () => {
  expect(seen('precision', [at(0, HOME, 140, 1), at(0, HOME, 140, 1)])).toEqual([]);
  expect(seen('precision', [at(0, HOME, 140, 1), at(0, HOME, 150, 1)])).toEqual(['first-block']);
});

test('three trees are seen only on the clock of a match, and never after going back', () => {
  const three = [at(0, HOME), at(0, HOME, 420, 3)];
  const early = ['first-block', 'first-tree'];
  expect(seen('bot-match', three)).toEqual([...early, 'three-trees']);
  expect(seen('free-practice', three)).toEqual(early);
  expect(seen('solo-match', [at(0, HOME), at(0, HOME, 420, 3, 1)])).toEqual(early);
});

test('nothing is told twice, and nothing that was done before', () => {
  const block = at(0, HOME, 10);
  expect(seen('solo-match', [at(0, HOME), block, at(0, HOME), block])).toEqual(['first-block']);
  expect(seen('solo-match', [at(0, HOME), block], { ...NOTHING, steps: ['first-block'] })).toEqual(
    [],
  );
});

test('a step that is played once more can be reached once more', () => {
  const watch = new PathWatch();
  const step = SKILLS.find(({ id }) => id === 'first-block')!;
  watch.start(getMode('free-practice'), { ...NOTHING, steps: ['first-block'] }, step);
  watch.see(at(0, HOME));
  expect(watch.see(at(0, HOME, 10))).toEqual([step]);
});

describe.each(TEAMS)('in the real physics, on %s', (team) => {
  test.each([
    ['ramp-run', rampRunPilot, ['bumper']],
    ['precision', precisionPilot, ['first-block', 'first-tree']],
  ] as const)('%s shows what its driver can do', async (modeId, pilotOf, wanted) => {
    const options = drillOptions({ modeId, robotId: ROBOTS[0]!.id, seed: 5, team });
    const watch = new PathWatch();
    watch.start(getMode(modeId), NOTHING, null);
    const reached: string[] = [];
    const { drill } = await playDrill(options, pilotOf(options, LEARNER), ({ status }) => {
      reached.push(...watch.see(status).map(({ id }) => id));
    });
    expect(drill!.value, drill!.because).not.toBeNull();
    expect(reached).toEqual(wanted);
  });
});
