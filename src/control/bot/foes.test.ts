import { expect, test } from 'vitest';
import { playAgainst } from './testing';

const rulesBrokenBy = (team: 'red' | 'blue', log: readonly { rule: string; team: string }[]) =>
  log.filter((event) => event.team === team).map(({ rule }) => rule);

test.each([
  ['tree-lifter', 'on the bumper'],
  ['class-bot-plus', 'at the containers'],
  ['roller-tube', 'in circles'],
] as const)(
  '%s finds another way when a robot is %s',
  { timeout: 120_000 },
  async (robotId, foe) => {
    const report = await playAgainst({
      robotId,
      skill: 'champion',
      seed: 2,
      foe,
      seconds: 60,
    });
    expect(rulesBrokenBy('red', report.log)).toEqual([]);
    expect(report.bot.trees).toBeGreaterThan(0);
  },
);

type Report = Awaited<ReturnType<typeof playAgainst>>;
const played = new Map<string, Promise<Report[]>>();

/** Three matches of 60 seconds against a robot that does nothing else than this, played once. */
function harassedBy(foe: 'pushes' | 'rams'): Promise<Report[]> {
  const play = async () => {
    const reports: Report[] = [];
    for (const seed of [1, 2, 3])
      reports.push(
        await playAgainst({
          robotId: 'class-bot-plus',
          skill: 'regular',
          seed,
          foe,
          seconds: 60,
        }),
      );
    return reports;
  };
  if (!played.has(foe)) played.set(foe, play());
  return played.get(foe)!;
}

test.each(['pushes', 'rams'] as const)(
  'a robot that %s never gets the bot a penalty for a hit',
  { timeout: 240_000 },
  async (foe) => {
    for (const { log } of await harassedBy(foe))
      expect(rulesBrokenBy('red', log)).not.toContain('P-HIT');
  },
);

// A known gap, issue 65. These two are expected to fail: once the bot can do it, they turn red.
// Then take away "fails". Pieces that a rammer shoves over while the bot moves count against the
// bot, so there one match may go wrong.
test.fails.each([
  ['pushes', 3],
  ['rams', 2],
] as const)(
  'the bot still earns points when a robot %s it',
  { timeout: 240_000 },
  async (foe, goodMatches) => {
    const points = (await harassedBy(foe)).map(({ bot }) => bot.total);
    const good = points.filter((total) => total > 0);
    expect(good.length, points.join()).toBeGreaterThanOrEqual(goodMatches);
  },
);

test('waits calmly when the nursery is empty', { timeout: 120_000 }, async () => {
  const report = await playAgainst({
    robotId: 'class-bot-plus',
    skill: 'champion',
    seed: 1,
    pieces: { block: 2, cone: 1 },
    seconds: 45,
  });
  expect(report.bot.total).toBe(140);
  expect(report.log).toEqual([]);
});
