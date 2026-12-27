import { beforeAll, describe, expect, test } from 'vitest';
import { EXPERT } from '../../control/autopilot';
import { PACES } from '../../progress';
import { ROBOTS } from '../../robots';
import { otherTeam, TEAMS } from '../../spec/field';
import data from '../measured-drills.json' with { type: 'json' };
import type { Measured } from '../star-targets';
import { drillOptions, playDrill, type DrillPilot } from '../testing/play-drill';
import { followPlan } from './pilot';
import { SITUATIONS } from './situations';
import { courseOf, targetsOf, worthOf } from './worth';

const cases = SITUATIONS.map((situation, i) => ({ ...situation, situation, seed: i + 1 }));
const driven = ROBOTS.flatMap(({ id }) => PACES.map((pace) => ({ robotId: id, pace })));
const measured: Readonly<Record<string, Measured>> = data;
const IDLE: DrillPilot = {
  next: () => ({ held: new Set(), pressed: new Set() }),
  wantsRescue: false,
};

test('each can be told from the others', () => {
  expect(new Set(SITUATIONS.map(({ id }) => id)).size).toBe(SITUATIONS.length);
  expect(new Set(SITUATIONS.map(({ title }) => title)).size).toBe(SITUATIONS.length);
});

test.each(cases)('$id says in one short sentence why its first choice is the best', (one) => {
  expect(one.why).toMatch(/^[A-Z].+\.$/);
  expect(one.why.length).toBeLessThan(100);
  expect(one.title.length).toBeLessThan(30);
  for (const { title } of one.choices) expect(title.length).toBeLessThan(40);
});

describe.each(cases)('$id, as it was measured', ({ situation }) => {
  const [best, ...others] = situation.choices;

  // Without its numbers every choice is worth nothing, and the tests below would only say that.
  beforeAll(() => {
    const isMeasured = situation.choices.every(({ id }) => measured[courseOf(situation.id, id)]);
    if (isMeasured) return;
    const command = `npm run measure -- --only last-seconds/${situation.id}`;
    throw new Error(`"${situation.title}" is not measured yet: ${command}`);
  });

  test.each(driven)('the best choice wins with $robotId at $pace speed', (how) => {
    // For a careful student.
    for (const other of others) {
      expect(worthOf(situation, best, how)).toBeGreaterThan(worthOf(situation, other, how));
    }
    // For the exact driver, too: a better robot or more practice changes no decision.
    const exact = (choice: string): number[] =>
      measured[courseOf(situation.id, choice)]![how.robotId]![how.pace].expert.map(Number);
    for (const { id } of others) {
      expect(Math.min(...exact(best.id))).toBeGreaterThan(Math.max(...exact(id)));
    }
  });

  test.each(driven)('its stars go up with $robotId at $pace speed', (how) => {
    const [one, two, three] = targetsOf(situation, how);
    expect(two).toBeGreaterThanOrEqual(one);
    expect(three).toBeGreaterThan(two);
  });
});

/** Every situation with another robot and the other team, so that all of them get their turn. */
const played = cases.map((one, i) => ({
  ...one,
  robotId: ROBOTS[i % ROBOTS.length]!.id,
  team: TEAMS[i % TEAMS.length]!,
}));

describe.each(played)('$id, played by $robotId in $team', ({ situation, seed, robotId, team }) => {
  const play = async (
    pilot: (options: ReturnType<typeof drillOptions>) => DrillPilot,
    side = team,
  ) => {
    const options = drillOptions({ modeId: 'last-seconds', robotId, seed, team: side });
    return (await playDrill({ ...options, pace: 'full' }, pilot(options))).drill!;
  };

  test('doing nothing changes nothing, for both teams', async () => {
    for (const side of [team, otherTeam(team)]) {
      expect((await play(() => IDLE, side)).value).toBe(0);
    }
  }, 60_000);

  test('the exact driver gets the most from the best choice', async () => {
    const values: number[] = [];
    for (const { plan } of situation.choices) {
      const pace = 'full';
      const drill = await play((options) =>
        followPlan(plan, { ...options, pace }, EXPERT, options.seed),
      );
      values.push(drill.value!);
    }
    const [best, ...others] = values;
    for (const other of others) expect(best).toBeGreaterThan(other);
  }, 120_000);
});
