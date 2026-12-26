/** A robot starts as its player has turned it, and nothing else about the start changes. */
import { expect, test } from 'vitest';
import { PACES } from '../progress';
import { ROBOTS } from '../robots';
import { headingOf } from '../shared/math';
import { createWorld } from '../sim';
import type { WorldState } from '../sim/types';
import { startPose } from '../spec/field';
import { getMode, Session, type SessionOptions } from './index';

const [first, second] = ROBOTS;
const OPTIONS: SessionOptions = {
  ...{ modeId: 'solo-match', robotId: first!.id, team: 'blue', facing: 'nursery' },
  ...{ level: 'medium', treeValue: 140, seed: 3 },
};
const FRIEND = { robotId: second!.id, level: 'easy' } as const;

test('each of two friends turns the own robot, and the bot looks at its containers', () => {
  const headings = (modeId: string, change: Partial<SessionOptions>) =>
    getMode(modeId)
      .createSetup({ ...OPTIONS, ...change })
      .robots.map(({ pose }) => pose.heading);
  const [blue, red] = [startPose('blue').heading, startPose('red').heading];
  const [toRight, toLeft] = [
    startPose('blue', 'nursery').heading,
    startPose('red', 'nursery').heading,
  ];
  expect(headings('solo-match', {})).toEqual([toRight]);
  expect(headings('solo-match', { team: 'red' })).toEqual([toLeft]);
  expect(headings('solo-match', { facing: undefined })).toEqual([blue]);
  const friends = (facing: 'containers' | 'nursery') =>
    headings('friend-match', { opponent: { ...FRIEND, facing } });
  expect(friends('containers')).toEqual([toRight, red]);
  expect(friends('nursery')).toEqual([toRight, toLeft]);
  const bot = { robotId: second!.id, skill: 'rookie' } as const;
  expect(headings('bot-match', { opponent: bot })).toEqual([toRight, red]);
});

const cases = ROBOTS.flatMap(({ id, name }) => PACES.map((pace) => ({ id, name, pace })));

test.each(cases)(
  'two times $name at $pace speed look at the nursery, stand still and then drive to it',
  async ({ id, pace }) => {
    let look!: () => WorldState;
    const session = await Session.create(
      {
        ...{ ...OPTIONS, modeId: 'friend-match', robotId: id, pace },
        opponent: { robotId: id, level: 'medium', pace, facing: 'nursery' },
      },
      async (setup) => {
        const world = await createWorld(setup);
        look = () => world.observe();
        return world;
      },
    );
    const teams = session.teams;
    const start = look().robots;
    const picture = session.update().scene.robots.map((numbers) => numbers.slice());
    teams.forEach((team, i) => {
      const off = headingOf(start[i]!.rotation) - startPose(team, 'nursery').heading;
      expect(Math.cos(off)).toBeCloseTo(1, 6);
    });

    while (session.update().status.phase === 'countdown') session.step();
    look().robots.forEach(({ position, rotation }, i) => {
      const [x, , z] = start[i]!.position;
      expect(Math.hypot(position[0] - x, position[2] - z)).toBeLessThan(0.001);
      expect(Math.cos(headingOf(rotation) - headingOf(start[i]!.rotation))).toBeCloseTo(1, 5);
    });

    for (const team of teams) {
      session.setInput({ held: new Set(['forward']), pressed: new Set() }, team);
    }
    for (let i = 0; i < 120; i++) session.step();
    look().robots.forEach(({ position }, i) => {
      const [x, , z] = start[i]!.position;
      expect(Math.abs(x) - Math.abs(position[0])).toBeGreaterThan(0.1);
      expect(Math.abs(position[2] - z)).toBeLessThan(0.02);
    });
    expect(session.recording.lookAt(0)!.scene.robots).toEqual(picture);
    session.dispose();
  },
);
