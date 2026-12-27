/** Two drivers who have no idea what they are doing, finished trees, and pieces that rain on them. */
import { expect, test } from 'vitest';
import type { Action } from '../control/types';
import { POSES, ROBOTS } from '../robots';
import { Referee } from '../rules';
import { createRandom, type Random } from '../shared/random';
import { createWorld, IDLE, type World } from '../sim';
import { standing } from '../sim/testing';
import type { PieceStart, RobotStart } from '../sim/types';
import { CONTAINER, CONTAINER_SPOTS, otherTeam, TEAMS, type Team } from '../spec/field';
import { BLOCK } from '../spec/pieces';
import { outcomeOf, Session, type Moment } from './index';
import type { SessionUpdate } from './types';

const KEYS: readonly Action[] = ['forward', 'forward', 'back', 'left', 'right'];
const PRESSES: readonly Action[] = ['grip', 'pose:pickup-block', 'pose:carry', 'pose:place-2'];
const PLAYED = 15;

/** Three trees in every team's containers. */
const trees: PieceStart[] = CONTAINER_SPOTS.flatMap(({ index, position: [x, , z] }) => {
  if (index === 3) return [];
  const level = (floor: number): number => CONTAINER.floor + floor * BLOCK.height;
  return [
    standing('block', x, z, level(0)),
    standing('block', x, z, level(1)),
    standing('cone', x, z, level(2)),
  ];
});

/** One piece after the other falls from high above, most of them into the containers. */
const rain = (random: Random): PieceStart[] =>
  Array.from({ length: 18 }, (_, i) => {
    const [x, , z] = CONTAINER_SPOTS[i % CONTAINER_SPOTS.length]!.position;
    const beside = i % 3 === 0 ? 0.5 * random() : 0;
    const kind = i % 2 ? 'cone' : 'block';
    return standing(kind, x + 0.1 * (random() - 0.5), z + beside, 3 + 6 * i);
  });

const before = (team: Team, robotId: string): RobotStart => {
  const [x, , z] = CONTAINER_SPOTS.find((spot) => spot.team === team && spot.index === 1)!.position;
  return { team, robotId, pose: { x: x + 0.2, z: z + 0.85, heading: Math.PI / 2 } };
};

const matches = ROBOTS.map(({ id }, i) => ({
  robotId: id,
  other: ROBOTS[(i + 1) % ROBOTS.length]!.id,
  team: TEAMS[i % 2]!,
}));

test.each(matches)('$robotId as $team against $other', async ({ robotId, other, team }) => {
  const random = createRandom(ROBOTS.length + robotId.length);
  let world!: World;
  let order = { command: IDLE, rescue: false };
  const session = await Session.create(
    {
      modeId: 'bot-match',
      robotId,
      level: 'medium',
      treeValue: 140,
      team,
      seed: 5,
      opponent: { robotId: other, skill: 'regular' },
    },
    async () => {
      const pieces = [...trees, ...rain(random)];
      const robots = [before(team, robotId), before(otherTeam(team), other)];
      return (world = await createWorld({ pieces, robots }));
    },
    () => ({
      update({ tick }) {
        const isNew = tick % world.rate === 0;
        if (!isNew) return { command: { ...order.command, pose: null }, rescue: false };
        const pose = POSES[Math.floor(random() * POSES.length)]!;
        const forward = random() * 1.8 - 0.7;
        const turn = random() < 0.5 ? 0 : random() * 1.4 - 0.7;
        const command = { forward, turn, pose, grip: random() < 0.5, jog: {} };
        return (order = { command, rescue: random() < 0.05 });
      },
    }),
  );
  const moments: Moment[] = [];
  // Another referee watches the same match. What the screen shows may be late, but not made up.
  const referee = new Referee({ treeValue: 140 });
  const charged = { blue: 0, red: 0 };
  const totals: Record<Team, number[]> = { blue: [], red: [] };
  const step = (seconds: number) => {
    let update!: SessionUpdate;
    for (let i = 0; i < seconds * world.rate && !update?.result; i++) {
      session.step();
      update = session.update();
      moments.push(...update.moments);
      const { phase, scores } = update.status;
      if (phase === 'countdown') continue;
      const state = world.observe();
      if (phase === 'running') {
        for (const { team: payer, points } of referee.update(state)) charged[payer] += points;
      } else referee.watchEnd(state);
      for (const side of TEAMS) {
        // What only the end can say counts after it. This match is stopped by hand.
        const { earned, endPenalties } =
          phase === 'running' ? referee.scoreSoFar(state, side) : referee.score(state, side, false);
        totals[side] = [earned + endPenalties + charged[side], ...totals[side]].slice(
          0,
          world.rate,
        );
        expect(totals[side]).toContain(scores[side]!.total);
      }
    }
    return update;
  };

  step(3);
  const start = step(0.1).status.scores;
  expect(start).toMatchObject({ blue: { trees: 3 }, red: { trees: 3 } });
  // What has happened until now is in these scores already.
  moments.length = 0;
  for (let second = 0; second < PLAYED; second++) {
    const held = KEYS.filter(() => random() < 0.35);
    session.setInput({
      held: new Set(held),
      pressed: new Set(PRESSES.filter(() => random() < 0.2)),
    });
    if (random() < 0.05) session.rescue();
    for (let part = 0; part < 6; part++) step(1 / 6);
  }
  session.finish();
  const result = step(4).result!;

  // Every point of the match was shown once, no more and no less.
  const scores = { [team]: result.score, [otherTeam(team)]: result.opponent!.score };
  const shown = (side: Team) =>
    moments.filter((moment) => moment.team === side).reduce((sum, { points }) => sum + points, 0);
  for (const side of TEAMS) expect(start[side]!.total + shown(side)).toBe(scores[side]!.total);
  const { winner, margin } = outcomeOf(result)!;
  expect(scores.blue!.total - scores.red!.total).toBe(winner === 'red' ? -margin : margin);
  for (const { at, time, points, kind } of moments) {
    expect(Number.isFinite(time) && time >= 0 && time <= PLAYED + 0.1).toBe(true);
    if (points !== 0) expect(at!.every(Number.isFinite)).toBe(true);
    expect(points > 0).toBe(kind === 'gain');
  }
  // A lot happens here, far more than in a real match, and still a player could follow it.
  expect(moments.length).toBeGreaterThan(PLAYED);
  expect(moments.length).toBeLessThan(PLAYED * 4);
  expect(scores.blue!.playPenalties).toBe(
    [...result.log, ...result.opponent!.log]
      .filter((event) => event.team === 'blue')
      .reduce((sum, { points }) => sum + points, 0),
  );
  session.dispose();
});
