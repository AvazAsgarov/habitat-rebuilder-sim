import { describe, expect, test, vi } from 'vitest';
import type { Action } from '../control/types';
import { FakeWorld } from '../rules/testing/fake-world';
import { rulesOf } from '../rules/testing/play';
import { scene, type Scene } from '../rules/testing/scene';
import { MODES, Session, getMode, type SessionOptions, type SessionUpdate } from './index';

const OPTIONS: SessionOptions = {
  modeId: 'solo-match',
  robotId: 'class-bot-plus',
  level: 'medium',
  treeValue: 140,
  team: 'blue',
  seed: 7,
};
const RIVAL = { robotId: 'tree-lifter', skill: 'regular' } as const;
const COUNTDOWN = 3 * 120;

const atHome = () => scene().robot('blue', 12, 129);
const withTree = () => atHome().tree([1, 2, 3], 'blue', 0);

async function start(change: Partial<SessionOptions> = {}, show: (time: number) => Scene = atHome) {
  let world!: FakeWorld;
  const session = await Session.create({ ...OPTIONS, ...change }, (setup) => {
    world = new FakeWorld(setup, show);
    return Promise.resolve(world);
  });
  return {
    session,
    world,
    keys(held: readonly Action[], pressed: readonly Action[] = []): void {
      session.setInput({ held: new Set(held), pressed: new Set(pressed) });
    },
    run(seconds: number): SessionUpdate {
      for (let i = 0; i < Math.round(seconds * 120); i++) session.step();
      return session.update();
    },
  };
}

describe('the match clock', () => {
  test('three seconds of countdown, in which nothing moves', async () => {
    const { session, world, keys, run } = await start();
    expect(session.update().status).toMatchObject({ phase: 'countdown', countdown: 3 });
    keys(['forward'], ['grip']);
    expect(run(2).status).toMatchObject({ phase: 'countdown', countdown: 1, elapsed: 0 });
    expect(world.steps).toHaveLength(0);
    expect(run(1).status).toMatchObject({ phase: 'running', countdown: 0, remaining: 180 });
    run(0.125);
    expect(world.steps.at(-1)!.blue!.forward).toBeCloseTo(0.5, 1);
    run(0.5);
    // The key is still down and drives now, but the claw forgot the early press.
    expect(world.steps.at(-1)!.blue).toMatchObject({ forward: 1, grip: false });
  });

  test('a full match takes 180 seconds and gives one result', async () => {
    const { session, world, run } = await start({}, withTree);
    run(3);
    expect(run(179.5).status).toMatchObject({ phase: 'running', remaining: 0.5 });
    const phases = new Set<string>();
    const results = [];
    for (let i = 0; i < 240; i++) {
      session.step();
      const { status, result } = session.update();
      phases.add(status.phase);
      if (result) results.push(result);
    }
    expect([...phases]).toEqual(['running', 'settling', 'finished']);
    expect(results).toHaveLength(1);
    expect(results[0]).toMatchObject({
      modeId: 'solo-match',
      robotId: 'class-bot-plus',
      level: 'medium',
      team: 'blue',
      seed: 7,
      treeValue: 140,
      seconds: 180,
      score: { total: 140, trees: 1 },
      log: [],
    });
    expect(results[0]!.score.items.every((item) => item.time === 180)).toBe(true);
    expect(world.off).toBe(true);
    // The commands stop at 0:00, and a finished match stands still.
    expect(world.steps.filter((commands) => commands.blue)).toHaveLength(180 * 120);
    expect(world.steps.length).toBeLessThanOrEqual(180 * 120 + 2);
    expect(run(1).status).toMatchObject({ phase: 'finished', elapsed: 180, remaining: 0 });
  });

  test('the state is judged when every piece lies still', async () => {
    const falling = (time: number) =>
      time < 1.5 ? atHome().block(1).inContainer('blue', 0).speed(1, 0.02) : withTree();
    const { session, run } = await start({}, falling);
    run(4);
    session.finish();
    expect(run(0.4)).toMatchObject({ status: { phase: 'settling', elapsed: 1 }, result: null });
    expect(run(0.2).result).toMatchObject({ seconds: 1, score: { total: 140 } });
  });

  test('or after three seconds, when a piece never comes to rest', async () => {
    const { session, run } = await start({}, () => withTree().speed(3, 0.5));
    run(4);
    session.finish();
    expect(run(2.9).status.phase).toBe('settling');
    expect(run(0.1).result?.score.total).toBe(140);
  });

  test('ending early counts the score of that moment', async () => {
    const { session, run } = await start({}, withTree);
    run(13);
    session.finish();
    expect(run(0.1).result).toMatchObject({ seconds: 10, score: { total: 140 } });
    session.finish();
    expect(run(1)).toMatchObject({ status: { phase: 'finished' }, result: null });
  });

  test('ending during the countdown gives an empty result', async () => {
    const { session, run } = await start();
    run(1);
    session.finish();
    expect(run(0.1).result).toMatchObject({ seconds: 0, score: { total: 0 }, log: [] });
  });

  test('free practice starts at once and has no clock', async () => {
    const { run, session } = await start({ modeId: 'free-practice' });
    expect(session.update().status).toMatchObject({ phase: 'running', remaining: null });
    expect(run(300).status).toMatchObject({ phase: 'running', elapsed: 300, remaining: null });
  });
});

describe('penalties', () => {
  /** Drives over the middle line one second into the match and stays there. */
  const crossing = (time: number) => (time < 1 ? atHome() : scene().robot('blue', 72, 50));

  test('are handed over once and stay in the score and the log', async () => {
    const { session, run } = await start({}, crossing);
    expect(run(3.9).events).toEqual([]);
    const update = run(0.2);
    expect(rulesOf(update.events)).toEqual(['P-CROSS']);
    expect(update.events[0]!.time).toBeCloseTo(1, 2);
    expect(update.status.scores.blue).toMatchObject({ playPenalties: -50, total: -50 });
    expect(run(1).events).toEqual([]);
    session.finish();
    const { result } = run(0.1);
    expect(rulesOf(result!.log)).toEqual(['P-CROSS']);
    expect(result!.score.total).toBe(-50);
    expect(rulesOf(session.recording.events)).toEqual(['P-CROSS']);
  });

  test('show up in the score at the same moment', async () => {
    const { run } = await start({}, crossing);
    run(3.9);
    for (let update = run(1 / 120); ; update = run(1 / 120)) {
      if (update.events.length === 0) continue;
      expect(update.status.scores.blue!.total).toBe(-50);
      break;
    }
  });

  test('for play stop at 0:00', async () => {
    const { session, run } = await start({}, (time) =>
      time < 1 ? atHome().cone(1).inContainer('blue', 0).speed(1, 1) : crossing(time),
    );
    run(3.9);
    session.finish();
    const { events, result } = run(1);
    expect(events).toEqual([]);
    expect(result!.score.playPenalties).toBe(0);
  });

  test('a rescue costs one P-TOUCH', async () => {
    const { session, run } = await start({}, () => scene().robot('blue', 30, 76));
    session.rescue();
    expect(run(3.5).status.robot.rescueIn).toBeNull();
    session.rescue();
    const update = run(0.5);
    expect(rulesOf(update.events)).toEqual(['P-TOUCH']);
    expect(update.status.robot.rescueIn).toBeGreaterThan(4);
    expect(run(6).status.robot.rescueIn).toBeNull();
    expect(run(0.1).status.scores.blue!.total).toBe(-50);
  });
});

describe('input and display', () => {
  test('a tap between two steps is not lost and counts once', async () => {
    const { session, world, keys } = await start();
    for (let i = 0; i < COUNTDOWN; i++) session.step();
    keys([], ['grip', 'pose:carry']);
    keys([]);
    session.step();
    session.step();
    expect(world.steps.map(({ blue }) => blue!.grip)).toEqual([true, true]);
    expect(world.steps.map(({ blue }) => blue!.pose)).toEqual(['carry', null]);
  });

  test('the display shows what is carried and what lies loose', async () => {
    const { run } = await start({}, () =>
      scene().robot('blue', 30, 40).cone(1).inClaw('blue', 30, 28).block(2).onMat(10, 50),
    );
    const { status } = run(4);
    expect(status.robot).toMatchObject({ team: 'blue', carrying: 1, loose: 1, speed: 0 });
    expect(status.scores.blue).toMatchObject({ endPenalties: -50, total: -50 });
    expect(status.scores.red).toBeUndefined();
  });

  test('the score follows the pieces within a fifth of a second', async () => {
    const { run } = await start({}, (time) => (time < 1 ? atHome() : withTree()));
    expect(run(3.9).status.scores.blue!.total).toBe(0);
    expect(run(0.35).status.scores.blue!.total).toBe(140);
  });

  test('the picture matches the state', async () => {
    const { run } = await start();
    expect(run(4).scene.robots[0]![0]).toBe(120);
  });
});

test('records from the first moment to the end', async () => {
  const { session, world, run } = await start();
  run(14);
  expect([session.recording.start, session.recording.end]).toEqual([0, 11]);
  session.dispose();
  expect(world.disposed).toBe(true);
  expect(world.saved.every((saved) => saved.released)).toBe(true);
});

test('an unknown mode or robot fails before the physics starts', async () => {
  const makeWorld = vi.fn();
  await expect(Session.create({ ...OPTIONS, modeId: 'x' }, makeWorld)).rejects.toThrow('x');
  await expect(Session.create({ ...OPTIONS, robotId: 'y' }, makeWorld)).rejects.toThrow('y');
  expect(makeWorld).not.toHaveBeenCalled();
});

describe('modes', () => {
  test('free practice, the solo match and the full match exist', () => {
    expect(MODES.map(({ id, seconds, opponent }) => [id, seconds, opponent])).toEqual([
      ['free-practice', null, undefined],
      ['solo-match', 180, undefined],
      ['bot-match', 180, 'bot'],
    ]);
    expect(() => getMode('nothing')).toThrow('nothing');
  });

  test.each(MODES)(
    '$title puts every robot in its own plot and fills the nursery by the seed',
    (mode) => {
      const setup = (seed: number, team: 'blue' | 'red' = 'blue') =>
        mode.createSetup({ seed, team, robotId: 'class-bot-plus', opponent: RIVAL });
      expect(setup(1).pieces).toHaveLength(36);
      expect(setup(1)).toEqual(setup(1));
      expect(setup(1).pieces).not.toEqual(setup(2).pieces);
      expect(setup(1, 'red').robots).toMatchObject([
        { team: 'red', robotId: 'class-bot-plus' },
        ...(mode.opponent ? [{ team: 'blue', robotId: 'tree-lifter' }] : []),
      ]);
      const [mine, other] = setup(1, 'red').robots;
      expect(mine!.pose.x).toBeGreaterThan(0);
      if (other) expect(other.pose.x).toBeLessThan(0);
    },
  );
});
