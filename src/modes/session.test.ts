import { describe, expect, test, vi } from 'vitest';
import type { BotOptions, BotOrder } from '../control/bot/types';
import type { Action, Pace } from '../control/types';
import { FakeWorld } from '../rules/testing/fake-world';
import { rulesOf } from '../rules/testing/play';
import { DRIVES, scene, type Scene } from '../rules/testing/scene';
import { IDLE } from '../sim';
import type { WorldSetup, WorldState } from '../sim/types';
import {
  MODES,
  Session,
  getMode,
  seenBy,
  type BotFactory,
  type SessionOptions,
  type SessionUpdate,
} from './index';

const OPTIONS: SessionOptions = {
  modeId: 'solo-match',
  robotId: 'class-bot-plus',
  level: 'medium',
  treeValue: 140,
  team: 'blue',
  seed: 7,
};
const RIVAL = { robotId: 'tree-lifter', skill: 'regular' } as const;
const FRIEND = { robotId: 'tree-lifter', level: 'easy', pace: 'calm' } as const;
const COUNTDOWN = 3 * 120;

const atHome = () => scene().robot('blue', 12, 129, DRIVES);
const withTree = () => atHome().tree([1, 2, 3], 'blue', 0);

async function start(
  change: Partial<SessionOptions> = {},
  show: (time: number) => Scene = atHome,
  makeBot?: BotFactory,
) {
  let world!: FakeWorld;
  const makeWorld = (setup: WorldSetup) => Promise.resolve((world = new FakeWorld(setup, show)));
  const session = await Session.create({ ...OPTIONS, ...change }, makeWorld, makeBot);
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

test('the player chooses the pace, also in the middle of a match', async () => {
  const { session, world, keys, run } = await start({ modeId: 'free-practice', pace: 'calm' });
  const turn = () => Math.abs(world.steps.at(-1)!.blue!.turn);
  keys(['left']);
  run(0.05);
  const calm = turn();
  session.setPace('full');
  run(0.25);
  expect(calm).toBeLessThan(0.3);
  expect(turn()).toBeGreaterThanOrEqual(0.5);
});

describe('breakdowns', () => {
  const damage = { hardHits: 2, hitAgo: 1.5, broken: ['hand'], worn: ['hand'] } as const;
  const crashed = () => scene().robot('blue', 12, 129, { ...DRIVES, damage });

  test('are off unless the player wants them', async () => {
    const { world, run, session } = await start({}, atHome);
    expect(world.setup.breakdowns).toBeUndefined();
    session.finish();
    const { status, result } = run(4);
    expect(status).not.toHaveProperty('damage');
    expect(result).not.toHaveProperty('damage');
  });

  test('show in the status of the match and in its result', async () => {
    const { world, run, session } = await start({ breakdowns: true }, crashed);
    expect(world.setup.breakdowns).toBe(true);
    run(COUNTDOWN / 120 + 1);
    session.finish();
    const { status, result } = run(4);
    expect(status.damage).toEqual({ blue: damage });
    expect(result!.damage).toEqual({ hardHits: 2, worn: ['hand'] });
  });
});

test('the result keeps the fastest pace, so going slower at the end hides nothing', async () => {
  const { session, run } = await start({ modeId: 'free-practice', pace: 'calm' });
  session.setPace('normal');
  run(0.1);
  session.setPace('calm');
  session.finish();
  const { result } = run(4);
  expect(result!.pace).toBe('normal');
  expect(result!.paces).toEqual(['calm', 'normal']);
});

test('status and result name all speeds only after a change', async () => {
  const { session, run } = await start({ modeId: 'free-practice', pace: 'full' });
  expect(run(0.1).status).not.toHaveProperty('paces');
  session.setPace('full');
  expect(run(0.1).status).not.toHaveProperty('paces');
  session.setPace('normal');
  expect(run(0.1).status).toMatchObject({ pace: 'full', paces: ['normal', 'full'] });
});

test('a piece in the hand costs 50 when the clock runs out, and nothing when somebody stops', async () => {
  const loaded = () => atHome().block(1).inClaw('blue', 12, 117);
  const held = ({ result }: SessionUpdate) => rulesOf(result!.score.items);
  const played = await start({}, loaded);
  played.run(3 + 180);
  expect(held(played.run(4))).toEqual(['P-HELD']);
  for (const modeId of ['solo-match', 'free-practice']) {
    const stopped = await start({ modeId }, loaded);
    stopped.run(3 + 60);
    stopped.session.finish();
    expect(held(stopped.run(4)), modeId).toEqual([]);
  }
});

test('in the last 30 seconds it costs 50 as well when somebody stops: that is leaving it as it is', async () => {
  const loaded = () => atHome().block(1).inClaw('blue', 12, 117);
  for (const seconds of [30, 10]) {
    const { session, run } = await start({ modeId: 'last-seconds' }, loaded);
    run(3 + seconds);
    session.finish();
    const { result } = run(4);
    expect(rulesOf(result!.score.items)).toEqual(['P-HELD']);
    expect(result!.drill).toMatchObject({ value: 0, stars: 0 });
  }
});

describe('in the last 30 seconds a loose piece', () => {
  const inHand = () => atHome().block(1).inClaw('blue', 12, 117);
  const onMat = () => atHome().block(1).onMat(12, 117);
  const newsOf = ({ moments }: SessionUpdate) =>
    moments.map(({ kind, rule, points }) => [kind, rule, points]);

  test('is good news in its place, and not in the hand', async () => {
    const inPlace = () => atHome().block(1).inContainer('blue', 0);
    const show = (time: number): Scene => (time < 5 ? onMat() : time < 10 ? inHand() : inPlace());
    const drill = await start({ modeId: 'last-seconds' }, show);
    expect(newsOf(drill.run(3 + 8))).toEqual([]);
    expect(newsOf(drill.run(4))).toEqual([
      ['gain', 'S-BLOCK1', 10],
      ['gain', 'P-LOOSE', 50],
    ]);
    // In a match it is one in the hand already, because there is time to bring it away.
    const match = await start({}, show);
    expect(newsOf(match.run(3 + 8))).toEqual([['gain', 'P-LOOSE', 50]]);
  });

  test('costs the same all the way from the hand onto the mat, and back into the hand', async () => {
    const show = (time: number): Scene => (time < 5 || time >= 10 ? inHand() : onMat());
    const { run } = await start({ modeId: 'last-seconds' }, show);
    run(3);
    for (let time = 0; time < 15; time += 0.05) {
      const update = run(0.05);
      expect(update.status.drill!.value, `after ${time} s`).toBe(0);
      expect(newsOf(update)).toEqual([]);
    }
  });

  test('is bad news when it was pushed out of a container', async () => {
    const { run } = await start({ modeId: 'last-seconds' }, (time) =>
      time < 5 ? atHome().block(1).inContainer('blue', 0) : onMat(),
    );
    expect(newsOf(run(3 + 10))).toEqual([
      ['loss', 'S-BLOCK1', -10],
      ['loss', 'P-LOOSE', -50],
    ]);
  });
});

test('in the last 30 seconds nobody gets three stars for a piece pushed to the other team', async () => {
  /** Two blocks on each other win 140, and the third one was loose from the beginning. */
  const starsWith = async (third: number): Promise<number> => {
    const before = () => atHome().block(1).onMat(20, 40).block(2).onMat(30, 40);
    const after = () => atHome().block(1).inContainer('blue', 0).block(2).on(1);
    const { run } = await start({ modeId: 'last-seconds', seed: 1 }, (time) =>
      time < 5 ? before().block(3).onMat(60, 40) : after().block(3).onMat(third, 40),
    );
    const { value, stars } = run(3 + 30 + 4).result!.drill!;
    expect(value).toBe(140);
    return stars;
  };
  expect(await starsWith(60)).toBe(3);
  expect(await starsWith(121)).toBe(2);
});

test('the stars of a drill count for the fastest pace, so a change on the way earns nothing', async () => {
  /** A ramp run at one speed: out over both lines, and home with the hand first. */
  const drive = (time: number): Scene => {
    const isOut = time < 3;
    const y = isOut ? 110 - 20 * time : 50 + 20 * (time - 3);
    const heading = isOut ? 90 : -90;
    return scene().robot('blue', 20, y, { heading }).block(0).inClaw('blue', 20, y);
  };
  const starsAt = async (atTheEnd: Pace): Promise<number> => {
    const { session, run } = await start({ modeId: 'ramp-run', pace: 'calm' }, drive);
    run(3 + 4);
    session.setPace(atTheEnd);
    const { stars, value } = run(6).result!.drill!;
    expect(value).toBeCloseTo(4.8, 1);
    return stars;
  };
  expect(await starsAt('calm')).toBe(3);
  expect(await starsAt('full')).toBeLessThan(3);
});

test('the player hears about the bumper, but only while a drive key is down on it', async () => {
  // The program holds the robot back until it has turned. The player still needs the hint.
  const onIt = () => scene().robot('blue', 60, 84, { drive: { forward: 0 } });
  const stuck = async (held: Action[], seconds: number) => {
    const { keys, run } = await start({ modeId: 'free-practice' }, onIt);
    keys(held);
    return run(seconds).status.robot;
  };
  expect(await stuck(['forward'], 2.1)).toMatchObject({ isStuckOnBumper: true });
  expect(await stuck(['back'], 2.1)).toMatchObject({ isStuckOnBumper: true });
  expect(await stuck(['forward'], 1.9)).toMatchObject({ isStuckOnBumper: false });
  expect(await stuck([], 2.1)).toMatchObject({ isStuckOnBumper: false });
  expect(await stuck(['forward', 'back'], 2.1)).toMatchObject({ isStuckOnBumper: false });
});

test('the player hears that the hand is too low for the bumper, and nothing else then', async () => {
  const atFoot = () =>
    scene().robot('blue', 40, 72, { heading: 90 }).touch('robot:blue:mechanism', 'bumper');
  const { keys, run } = await start({ modeId: 'free-practice' }, atFoot);
  keys(['forward']);
  expect(run(1.9).status.robot.isHandAtBumper).toBe(false);
  expect(run(3).status.robot).toMatchObject({ isHandAtBumper: true, wayFree: null });
  // A turn key alone gets it nowhere, too.
  const turning = await start({ modeId: 'free-practice' }, atFoot);
  turning.keys(['left']);
  expect(turning.run(2.1).status.robot.isHandAtBumper).toBe(true);
});

test('the player hears that the hand is still in the container, but only when backing off', async () => {
  const atContainer = () =>
    scene().robot('blue', 12, 20).touch('robot:blue:mechanism', 'container:blue:0:wall');
  const heard = async (held: Action[], seconds: number) => {
    const { keys, run } = await start({ modeId: 'free-practice' }, atContainer);
    keys(held);
    return run(seconds).status.robot.isHandInContainer;
  };
  expect(await heard(['back'], 2.1)).toBe(true);
  expect(await heard(['back'], 1.9)).toBe(false);
  expect(await heard(['forward'], 4)).toBe(false);
  expect(await heard([], 4)).toBe(false);
});

test('the player hears how to get off a cone', async () => {
  const onCone = () =>
    scene()
      .robot('blue', 70, 110, DRIVES)
      .cone(1)
      .onMat(70, 110)
      .tilt(1, 90)
      .move(1, [0, -0.057, 0])
      .touch('robot:blue:drivetrain', 'piece:1');
  const { run } = await start({ modeId: 'free-practice' }, onCone);
  expect(run(1.9).status.robot.wayOffCone).toBeNull();
  expect(run(0.2).status.robot.wayOffCone).toBe('back');
});

/** A block in the open nursery holds the frame of the robot. */
const atBlock = () =>
  scene().robot('blue', 70, 110).block(0).onMat(70, 100).touch('robot:blue:drivetrain', 'piece:0');

test('the player hears when pieces hold the robot, but only where no other hint knows better', async () => {
  const heldBy = async (look: () => Scene) => {
    const { keys, run } = await start({ modeId: 'free-practice' }, look);
    keys(['forward']);
    expect(run(2.9).status.robot.wayFree).toBeNull();
    return run(0.2).status.robot;
  };
  expect(await heldBy(atBlock)).toMatchObject({ wayFree: 'back', wayOffCone: null });
  const onCone = () =>
    scene()
      .robot('blue', 70, 110, DRIVES)
      .cone(1)
      .onMat(70, 110)
      .tilt(1, 90)
      .move(1, [0, -0.057, 0])
      .touch('robot:blue:drivetrain', 'piece:1');
  expect(await heldBy(onCone)).toMatchObject({ wayFree: null, wayOffCone: 'back' });
});

test('the player hears that the robot has fallen over, and not that something holds it', async () => {
  const touching = (lean: number) => () =>
    scene()
      .robot('blue', 70, 110, { lean })
      .touch('robot:blue:drivetrain', 'piece:0')
      .block(0)
      .onMat(70, 100);
  const { keys, run } = await start({ modeId: 'free-practice' }, touching(100));
  keys(['forward']);
  expect(run(0.9).status.robot.hasFallen).toBe(false);
  expect(run(0.2).status.robot).toMatchObject({ hasFallen: true, wayFree: null });
  expect(run(5).status.robot).toMatchObject({ hasFallen: true, wayFree: null });
});

test('that hint is gone as soon as the robot stands again', async () => {
  const until = (seconds: number) => (time: number) =>
    scene().robot('blue', 70, 110, { lean: time < seconds ? 100 : 0 });
  const { run } = await start({ modeId: 'free-practice' }, until(3));
  expect(run(2.9).status.robot.hasFallen).toBe(true);
  expect(run(0.2).status.robot.hasFallen).toBe(false);
});

describe('the match clock', () => {
  test('three seconds of countdown, in which nothing moves', async () => {
    const { session, world, keys, run } = await start();
    expect(session.update().status).toMatchObject({ phase: 'countdown', countdown: 3 });
    keys(['forward', 'left'], ['grip']);
    expect(run(2).status).toMatchObject({ phase: 'countdown', countdown: 1, elapsed: 0 });
    expect(world.steps).toHaveLength(0);
    expect(run(1).status).toMatchObject({ phase: 'running', countdown: 0, remaining: 180 });
    run(0.125);
    // The ramp starts now. Driving is no measure for it: this robot stands still and gets more power.
    expect(world.steps.at(-1)!.blue!.turn).toBeCloseTo(0.25, 1);
    run(0.5);
    // The keys are still down and drive now, but the claw forgot the early press.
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

  test('a robot that still rolls into a tree does so whatever happens elsewhere', async () => {
    const rolling = (elsewhere: boolean) => (time: number) => {
      const at = Math.min(time, 1.5);
      const speed = time < 1.5 ? 1.3 : 0;
      const shown = scene().robot('blue', 40, 90 - 10 * at, { velocity: [0, 0, -speed] });
      if (time < 1.4) shown.tree([1, 2, 3], 'blue', 0);
      else shown.block(1).inContainer('blue', 0);
      return elsewhere ? shown.block(9).onMat(70, 110).speed(9, 0.5) : shown;
    };
    for (const elsewhere of [false, true]) {
      const { session, run } = await start({}, rolling(elsewhere));
      run(4);
      session.finish();
      expect(run(3).result!.score.total).toBe(10);
    }
  });

  test('a cone that stands still for an instant while it rocks is not at rest', async () => {
    const rocking = (time: number) =>
      time < 2 ? withTree().speed(3, Math.abs(0.2 * Math.sin(time * 20))) : atHome();
    const { session, run } = await start({}, rocking);
    run(4);
    session.finish();
    expect(run(0.9).status.phase).toBe('settling');
    expect(run(0.5).result!.score.total).toBe(0);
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
  /** Drives over the border one second into the match and stays there. */
  const crossing = (time: number) => (time < 1 ? atHome() : scene().robot('blue', 72, 50, DRIVES));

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
    expect(session.moments).toMatchObject([{ kind: 'penalty', rule: 'P-CROSS' }]);
  });

  test('show up in the score at the same moment', async () => {
    const { run } = await start({}, crossing);
    run(3.9);
    const updates = Array.from({ length: 30 }, () => run(1 / 120));
    const first = updates.find(({ events }) => events.length > 0)!;
    expect(first.status.scores.blue!.total).toBe(-50);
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
    const { session, run } = await start({}, () => scene().robot('blue', 30, 76, DRIVES));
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
      scene().robot('blue', 30, 40, DRIVES).cone(1).inClaw('blue', 30, 28).block(2).onMat(10, 50),
    );
    const { status } = run(4);
    expect(status.robot).toMatchObject({ team: 'blue', carrying: 1, cones: 1, loose: 1 });
    expect(status.scores.blue).toMatchObject({ endPenalties: -50, total: -50 });
    expect(status.scores.red).toBeUndefined();
  });

  test('the score follows the pieces within a third of a second, together with the moment', async () => {
    const { run } = await start({}, (time) => (time < 1 ? atHome() : withTree()));
    for (let update = run(3.9); ; update = run(1 / 60)) {
      expect(update.status.elapsed).toBeLessThan(1.34);
      expect(update.status.scores.blue!.total).toBe(update.moments.length > 0 ? 140 : 0);
      if (update.moments.length > 0) break;
    }
  });

  test('the score does not flicker while a claw opens around a tree', async () => {
    const opening = (time: number) =>
      time < 1 ? atHome() : Math.floor(time * 20) % 2 && time < 2 ? twoLeft() : withTree();
    const twoLeft = () => atHome().block(1).inContainer('blue', 0).block(2).on(1);
    const { run } = await start({}, opening);
    const shown = new Set([run(3.9).status.scores.blue!.total]);
    for (let i = 0; i < 120; i++) shown.add(run(1 / 60).status.scores.blue!.total);
    expect([...shown]).toEqual([0, 140]);
  });

  test('the picture matches the state', async () => {
    const { run } = await start();
    expect(run(4).scene.robots[0]![0]).toBe(120);
  });
});

describe('a match against a bot', () => {
  const AGAINST: Partial<SessionOptions> = { modeId: 'bot-match', opponent: RIVAL };
  const bothHome = () => atHome().robot('red', 129, 129, DRIVES);

  /** Remembers what it was shown and gives the orders of a script. */
  const scripted = (script: (time: number) => Partial<BotOrder> = () => ({})) => {
    const seen: WorldState[] = [];
    const made: BotOptions[] = [];
    const makeBot: BotFactory = (options) => {
      made.push(options);
      return {
        update(state, dt) {
          expect(dt).toBeCloseTo(1 / 120, 9);
          seen.push(state);
          return { command: IDLE, rescue: false, ...script(state.time) };
        },
      };
    };
    return { seen, made, makeBot };
  };

  test('the bot gets its team, robot, level and seed, and is asked once per step of play', async () => {
    const { seen, made, makeBot } = scripted();
    const { session, run, world } = await start(AGAINST, bothHome, makeBot);
    expect(made).toEqual([{ team: 'red', ...RIVAL, seed: 7 }]);
    run(3);
    expect(seen).toHaveLength(0);
    run(2);
    expect(seen.map(({ tick }) => tick)).toEqual(Array.from({ length: 240 }, (_, i) => i));
    session.finish();
    run(1);
    expect(seen).toHaveLength(240);
    expect(world.steps.at(-1)).toEqual({});
  });

  test.each(['blue', 'red'] as const)(
    'both robots get their orders, the player is %s',
    async (team) => {
      const other = team === 'blue' ? 'red' : 'blue';
      const { makeBot, made } = scripted(() => ({ command: { ...IDLE, forward: -0.5 } }));
      const { run, keys, world } = await start({ ...AGAINST, team }, bothHome, makeBot);
      expect(made[0]!.team).toBe(other);
      keys(['forward']);
      const { status } = run(4);
      expect(world.steps.at(-1)).toMatchObject({
        [team]: { forward: 1 },
        [other]: { forward: -0.5 },
      });
      expect(status.robot.team).toBe(team);
      expect(Object.keys(status.scores).sort()).toEqual(['blue', 'red']);
    },
  );

  test('the bot can ask for a rescue, which costs its own team', async () => {
    const away = () => atHome().robot('red', 110, 76, DRIVES);
    const { makeBot } = scripted((time) => ({ rescue: time === 1 }));
    const { run, session } = await start(AGAINST, away, makeBot);
    const { events, moments, status } = run(5);
    expect(events).toMatchObject([{ rule: 'P-TOUCH', team: 'red', points: -50 }]);
    expect(moments).toMatchObject([{ kind: 'penalty', rule: 'P-TOUCH', team: 'red', points: -50 }]);
    expect(status.scores).toMatchObject({ blue: { total: 0 }, red: { total: -50 } });
    expect(status.robot.rescueIn).toBeNull();
    session.finish();
    const result = run(0.1).result!;
    expect(result.log).toEqual([]);
    expect(rulesOf(result.opponent!.log)).toEqual(['P-TOUCH']);
  });

  test('the display hears why the bot stands still, as long as it does', async () => {
    const { makeBot } = scripted((time) =>
      time < 1 ? {} : { standstill: time < 2 ? 'waits for rescue' : time < 3 ? 'finished' : null },
    );
    const { run } = await start(AGAINST, bothHome, makeBot);
    const hears = (seconds: number) => run(seconds).status.rivalStandstill;
    expect(hears(3.5)).toBeUndefined();
    expect(hears(1)).toBe('waits for rescue');
    expect(hears(1)).toBe('finished');
    expect(hears(1)).toBeUndefined();
  });

  test.each([
    ['a match to judge', { modeId: 'judging', careless: { blue: [], red: [] } }],
    ['the strategy lab', { pilot: { skill: 'regular' } }],
    ['a drill', { modeId: 'nursery-rush' }],
  ] as const)('nobody hears it in %s', async (_name, change) => {
    const { makeBot } = scripted(() => ({ standstill: 'stuck' }));
    const { run } = await start({ ...AGAINST, ...change }, bothHome, makeBot);
    expect(run(5).status.rivalStandstill).toBeUndefined();
  });

  test('the result has both teams', async () => {
    const show = () => bothHome().tree([1, 2, 3], 'red', 2).block(4).inContainer('blue', 0);
    const { run, session } = await start(AGAINST, show, scripted().makeBot);
    run(4);
    session.finish();
    const result = run(0.1).result!;
    expect(result).toMatchObject({ team: 'blue', score: { team: 'blue', total: 10 } });
    expect(result.opponent).toMatchObject({
      team: 'red',
      ...RIVAL,
      score: { total: 140 },
      log: [],
    });
    expect(result.opponent!.score.items.every(({ time }) => time === 1)).toBe(true);
  });

  test('the result knows how both robots worked, for the advice after a defeat', async () => {
    // Red brings a block over the bumper after a second, blue stands in its nursery.
    const show = (time: number) =>
      atHome()
        .block(1)
        .inClaw('red', 129, time < 1 ? 110 : 60);
    const { run, session } = await start(AGAINST, show, scripted().makeBot);
    run(3 + 2);
    session.finish();
    const result = run(4).result!;
    expect(result.work).toMatchObject({ trips: 0, pieces: 0 });
    expect(result.work!.stood).toBeCloseTo(2, 5);
    expect(result.opponent!.work).toMatchObject({ trips: 1, pieces: 1 });
    expect(result.opponent!.work!.lastTripAt).toBeCloseTo(1, 1);
  });

  test('without a bot nobody is compared', async () => {
    const { run, session } = await start();
    run(4);
    session.finish();
    expect(run(4).result).not.toHaveProperty('work');
  });

  test('a mode without an opponent ignores one, a mode with one needs it', async () => {
    const { makeBot, made } = scripted();
    const { run, session } = await start({ opponent: RIVAL }, atHome, makeBot);
    run(4);
    session.finish();
    expect(run(0.1).result).not.toHaveProperty('opponent');
    expect(made).toEqual([]);
    await expect(start({ modeId: 'bot-match' })).rejects.toThrow('opponent');
  });
});

describe('a match against a friend', () => {
  const AGAINST: Partial<SessionOptions> = {
    ...{ modeId: 'friend-match', pace: 'normal', opponent: FRIEND },
  };
  const bothHome = () => atHome().robot('red', 129, 129, DRIVES);
  const press = (session: Session, team: 'blue' | 'red', held: Action[], pressed: Action[] = []) =>
    session.setInput({ held: new Set(held), pressed: new Set(pressed) }, team);

  test('each drives their own robot with their own keys', async () => {
    const { session, run, world } = await start(AGAINST, bothHome);
    expect(session.teams).toEqual(['blue', 'red']);
    expect(world.setup.robots).toMatchObject([
      { team: 'blue', robotId: 'class-bot-plus' },
      { team: 'red', robotId: 'tree-lifter' },
    ]);
    run(3);
    press(session, 'blue', ['forward']);
    press(session, 'red', ['back'], ['grip']);
    session.step();
    session.step();
    const [first, second] = world.steps.slice(-2);
    expect(first!.blue!.forward).toBeGreaterThan(0);
    expect(first!.red!.forward).toBeLessThan(0);
    expect(first).toMatchObject({ blue: { grip: false }, red: { grip: true } });
    // One press closes the claw, and it stays closed.
    expect(second).toMatchObject({ blue: { grip: false }, red: { grip: true } });
    const { status } = run(1);
    expect(status.robot).toMatchObject({ team: 'blue' });
    expect(status.friend).toMatchObject({ team: 'red' });
    expect(seenBy(status, 'red')).toMatchObject({
      robot: { team: 'red' },
      friend: { team: 'blue' },
    });
    expect(seenBy(status, 'blue')).toBe(status);
  });

  test('a rescue costs only the team that asked for it', async () => {
    const { session, run } = await start(AGAINST, () => bothHome().robot('red', 110, 76, DRIVES));
    run(3);
    session.rescue('red');
    const { events, status } = run(1);
    expect(events).toMatchObject([{ rule: 'P-TOUCH', team: 'red', points: -50 }]);
    expect(status.scores).toMatchObject({ blue: { total: 0 }, red: { total: -50 } });
  });

  test('the picture knows whose robot is rescued, also in a replay between two recorded moments', async () => {
    const { session, run } = await start(AGAINST, () => bothHome().robot('red', 110, 76, DRIVES));
    expect(run(4).status).not.toHaveProperty('rescues');
    session.rescue('red');
    const { elapsed, rescues } = run(1).status;
    expect(rescues).toEqual({ red: { since: expect.closeTo(1, 1) } });
    expect(run(6).status).not.toHaveProperty('rescues');
    const since = (time: number): number => session.lookAt(time)!.status.rescues!.red!.since;
    // Slow motion asks for more moments than there are.
    const moments = Array.from({ length: 20 }, (_, i) => since(elapsed + i / 400));
    moments.forEach((one, i) => expect(one - moments[0]!).toBeCloseTo(i / 400, 5));
    expect(session.lookAt(elapsed - 1.1)!.status).not.toHaveProperty('rescues');
  });

  test('each has a speed of their own, and the result knows the fastest of both', async () => {
    const { session, run } = await start(AGAINST, bothHome);
    run(3.1);
    session.setPace('full', 'red');
    run(0.1);
    session.setPace('calm', 'red');
    session.finish();
    const result = run(4).result!;
    expect(result.pace).toBe('normal');
    expect(result.opponent).toMatchObject({ ...FRIEND, team: 'red', pace: 'full' });
    expect(result.opponent).not.toHaveProperty('skill');
  });

  test('the result has the points, the penalties and the damage of both', async () => {
    const damage = { hardHits: 1, hitAgo: 1, broken: [], worn: ['hand'] } as const;
    const show = () =>
      scene()
        .robot('blue', 12, 129, DRIVES)
        .robot('red', 129, 129, { ...DRIVES, damage })
        .tree([1, 2, 3], 'red', 2)
        .block(4)
        .inContainer('blue', 0);
    const { session, run } = await start({ ...AGAINST, breakdowns: true }, show);
    run(4);
    session.finish();
    expect(run(4).result).toMatchObject({
      score: { total: 10 },
      opponent: { score: { total: 140 }, log: [], damage: { hardHits: 1, worn: ['hand'] } },
    });
  });

  test('nobody can take the last seconds away from the other', async () => {
    const { session, run } = await start(AGAINST, bothHome);
    expect(run(12).status.canRewind).toBe(false);
    expect(session.rewind()).toBe(false);
  });

  test('a bot cannot take the seat of a friend, nor a friend the one of a bot', async () => {
    await expect(start({ ...AGAINST, opponent: RIVAL })).rejects.toThrow('friend');
    await expect(start({ ...AGAINST, modeId: 'bot-match' })).rejects.toThrow('bot');
  });

  test('alone, nobody drives for the other team', async () => {
    const { session } = await start();
    expect(session.teams).toEqual(['blue']);
    expect(() => press(session, 'red', [])).toThrow('red');
  });
});

test('a crew is in the result, and can go back in time together', async () => {
  const { session, run } = await start({ crew: true });
  run(3 + 8);
  expect(session.rewind()).toBe(true);
  session.finish();
  expect(run(4).result).toMatchObject({ crew: true, rewinds: 1 });
});

describe('a race against a bot', () => {
  const RUSH: Partial<SessionOptions> = { modeId: 'nursery-rush', opponent: RIVAL };
  const idle: BotFactory = () => ({ update: () => ({ command: IDLE, rescue: false }) });
  const field = () => atHome().robot('red', 129, 129, DRIVES);

  test('ends with the clock when both are stuck', async () => {
    const { run } = await start(RUSH, field, idle);
    expect(run(3 + 179).status).toMatchObject({
      phase: 'running',
      drill: { done: 0, value: 179, rival: { done: 0 } },
    });
    const { status, result } = run(4);
    expect(status.phase).toBe('finished');
    expect(result!.drill).toEqual({
      value: null,
      because: 'You had 0 of 4: the first piece was missing.',
      stars: 0,
    });
  });

  test('ends in the moment in which one has the set, and nobody leads by points', async () => {
    const show = (time: number) => (time < 2 ? field() : field().tree([1, 2, 3], 'blue', 0));
    const { run } = await start(RUSH, show, idle);
    const { result, moments } = run(8);
    expect(moments).toContainEqual(expect.objectContaining({ kind: 'gain', points: 140 }));
    expect(moments.map(({ kind }) => kind)).not.toContain('lead');
    expect(result!.drill!.value).toBeCloseTo(2, 2);
    expect(result!.seconds).toBe(result!.drill!.value);
  });

  test('a player who stops has no set, and the next start has nothing of this one', async () => {
    const carrying = () => field().block(1).inContainer('blue', 0);
    const first = await start(RUSH, carrying, idle);
    expect(first.run(5).status.drill).toMatchObject({ done: 1 });
    first.session.finish();
    expect(first.run(4).result!.drill).toMatchObject({ value: null, stars: 0 });
    first.session.dispose();
    const second = await start({ ...RUSH, robotId: 'roller-tube' }, field, idle);
    expect(second.session.update().status.drill).toMatchObject({
      task: 'Take a cone.',
      done: 0,
      value: 0,
      rival: { done: 0 },
    });
  });
});

describe('moments', () => {
  test('are handed over once', async () => {
    const { run, session } = await start({}, (time) => (time < 1 ? atHome() : withTree()));
    expect(run(3.9).moments).toEqual([]);
    expect(run(1).moments).toMatchObject([{ kind: 'gain', team: 'blue', points: 140 }]);
    expect(run(1).moments).toEqual([]);
    session.finish();
    expect(run(1).moments).toEqual([]);
  });

  test('the last 30 seconds begin once, and only with a clock', async () => {
    const { run } = await start({ team: 'red' }, () => scene().robot('red', 129, 129, DRIVES));
    expect(run(3 + 149.9).moments).toEqual([]);
    expect(run(0.2).moments).toEqual([
      {
        kind: 'last-seconds',
        team: 'red',
        points: 0,
        rule: null,
        at: null,
        pieces: [],
        time: 150,
        since: 150,
      },
    ]);
    expect(run(40).moments).toEqual([]);
    const practice = await start({ modeId: 'free-practice' });
    expect(practice.run(200).moments).toEqual([]);
  });

  test('points that change after the end count for the end', async () => {
    const falling = (time: number) =>
      time < 1.5 ? withTree().speed(3, 0.5) : atHome().block(1).inContainer('blue', 0);
    const { session, run } = await start({}, falling);
    run(4);
    session.finish();
    const { moments, result } = run(3);
    expect(moments).toMatchObject([{ kind: 'loss', points: -130, rule: 'S-TREE', time: 1 }]);
    expect(result!.score.total).toBe(10);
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

describe('going back', () => {
  /** Over the middle line in the fifth second. */
  const crossing = (time: number) =>
    time > 4.2 && time < 5 ? scene().robot('blue', 72, 50, DRIVES) : atHome();
  const kindsOf = (moments: readonly { kind: string }[]) => moments.map(({ kind }) => kind);

  test('leads five seconds back or a little more, and then everything waits for a second', async () => {
    const { session, world, run } = await start({}, crossing);
    const before = run(3 + 8.4);
    expect(before.status).toMatchObject({ elapsed: 8.4, canRewind: true, rewinds: 0 });
    expect(before.status.scores.blue!.playPenalties).toBe(-50);
    expect(session.rewind()).toBe(true);
    const { status, scene, events, moments } = session.update();
    expect(status).toMatchObject({ phase: 'countdown', countdown: 1, elapsed: 3, remaining: 177 });
    expect(status.rewinds).toBe(1);
    expect(scene.pieces[0]).toBe(3 * 120);
    expect([events, moments]).toEqual([[], []]);
    expect(run(0.5).status).toMatchObject({ countdown: 0.5, elapsed: 3 });
    expect(world.steps).toHaveLength(3 * 120);
    expect(run(1.5).status).toMatchObject({ phase: 'running', countdown: 0, elapsed: 4 });
  });

  test('takes back what happened since, and it can happen again', async () => {
    const { session, run } = await start({}, crossing);
    expect(rulesOf(run(3 + 8).events)).toEqual(['P-CROSS']);
    expect(kindsOf(session.moments)).toEqual(['penalty']);
    session.rewind();
    expect(session.moments).toEqual([]);
    expect(session.recording.end).toBe(3);
    expect(session.update().status.scores.blue!.playPenalties).toBe(0);
    expect(rulesOf(run(1 + 4).events)).toEqual(['P-CROSS']);
    session.finish();
    const { result } = run(1);
    expect(rulesOf(result!.log)).toEqual(['P-CROSS']);
    expect(result).toMatchObject({ rewinds: 1, seconds: 7, score: { playPenalties: -50 } });
    expect(kindsOf(session.moments)).toEqual(['penalty']);
  });

  test('takes back a hint of the lost seconds, and leaves one that was there before', async () => {
    const { session, keys, run } = await start({ modeId: 'free-practice' }, atBlock);
    const hint = () => session.update().status.robot.wayFree;
    keys(['forward']);
    expect(run(7.5).status.robot.wayFree).toBe('back');
    session.rewind();
    expect(session.update().status.elapsed).toBe(2);
    expect(hint()).toBeNull();
    // It comes at the same moment as before: after three seconds with the key down.
    run(1 + 0.9);
    expect(hint()).toBeNull();
    run(0.2);
    expect(hint()).toBe('back');
    run(6.4);
    keys([]);
    session.rewind();
    expect(session.update().status.elapsed).toBe(4);
    expect(hint()).toBe('back');
    run(1 + 1);
    expect(hint()).toBe('back');
  });

  test('goes further each time, down to the start', async () => {
    const { session, run } = await start();
    const back = () => {
      const isDone = session.rewind();
      const { elapsed, canRewind, rewinds } = session.update().status;
      return [isDone, elapsed, canRewind, rewinds];
    };
    run(3 + 12.5);
    expect(back()).toEqual([true, 7, true, 1]);
    expect(back()).toEqual([true, 2, true, 2]);
    expect(back()).toEqual([true, 0, false, 3]);
    expect(back()).toEqual([false, 0, false, 3]);
    run(1 + 0.5);
    expect(back()).toEqual([true, 0, false, 4]);
  });

  test('is not possible before the start and after the result', async () => {
    const { session, run } = await start();
    expect(run(2).status.canRewind).toBe(false);
    expect(session.rewind()).toBe(false);
    run(5);
    session.finish();
    expect(run(1)).toMatchObject({ status: { canRewind: false }, result: { rewinds: 0 } });
    expect(session.rewind()).toBe(false);
  });

  test('switches robots on again that the end has switched off', async () => {
    const rolling = () => atHome().block(1).inContainer('blue', 0).speed(1, 1);
    const { session, world, run } = await start({}, rolling);
    run(3 + 180 + 1);
    expect(world.off).toBe(true);
    expect(session.update().status).toMatchObject({ phase: 'settling', canRewind: true });
    session.rewind();
    expect(world.off).toBe(false);
    expect(run(1 + 4).status).toMatchObject({ phase: 'running', elapsed: 179 });
    expect(run(5).result).toMatchObject({ seconds: 180, rewinds: 1 });
  });

  test.each([155.5, 156.5])(
    'from %d s the last seconds begin once, whether they are taken back or not',
    async (seconds) => {
      const { session, run } = await start();
      run(3 + seconds);
      session.rewind();
      run(1 + 20);
      expect(kindsOf(session.moments)).toEqual(['last-seconds']);
      expect(session.moments[0]).toMatchObject({ time: 150, since: 150 });
    },
  );

  test('the speed that was tried only in the lost seconds is forgotten', async () => {
    const paceAfter = async (inTheEnd: 'calm' | 'normal') => {
      const { session, run } = await start({ pace: 'calm' });
      run(3 + 6);
      session.setPace('full');
      run(1);
      session.setPace(inTheEnd);
      session.rewind();
      session.finish();
      return run(1).result!.pace;
    };
    expect(await paceAfter('calm')).toBe('calm');
    // This one goes on after going back.
    expect(await paceAfter('normal')).toBe('normal');
  });

  test('works in free practice, which forgets what is older than five minutes', async () => {
    const { session, world, run } = await start({ modeId: 'free-practice' });
    run(400);
    const kept = () => world.saved.filter(({ released }) => !released).length;
    expect(kept()).toBe(301);
    expect(session.recording.start).toBeGreaterThanOrEqual(90);
    session.rewind();
    expect(kept()).toBe(296);
    expect(session.update().status).toMatchObject({ phase: 'countdown', elapsed: 395 });
    while (session.rewind());
    expect(session.update().status).toMatchObject({ elapsed: 100, remaining: null });
    expect(kept()).toBe(1);
    session.dispose();
    expect(kept()).toBe(0);
  });

  test.each(MODES.filter(({ opponent, drill }) => opponent || drill))(
    'is not possible in $title, and costs nothing there',
    async ({ id, opponent: kind }) => {
      const opponent = kind === 'friend' ? FRIEND : RIVAL;
      // Precision looks at the pieces 3 to 5.
      const show = () => atHome().robot('red', 129, 129, DRIVES).tree([3, 4, 5], 'blue', 0);
      const makeBot: BotFactory = () => ({ update: () => ({ command: IDLE, rescue: false }) });
      const { session, world, run } = await start({ modeId: id, opponent }, show, makeBot);
      expect(run(3 + 8).status).toMatchObject({ canRewind: false, rewinds: 0 });
      expect(session.rewind()).toBe(false);
      expect(world.saved).toEqual([]);
    },
  );
});

test('an unknown mode or robot fails before the physics starts', async () => {
  const makeWorld = vi.fn();
  await expect(Session.create({ ...OPTIONS, modeId: 'x' }, makeWorld)).rejects.toThrow('x');
  await expect(Session.create({ ...OPTIONS, robotId: 'y' }, makeWorld)).rejects.toThrow('y');
  const strange = { modeId: 'bot-match', opponent: { ...RIVAL, robotId: 'z' } };
  await expect(Session.create({ ...OPTIONS, ...strange }, makeWorld)).rejects.toThrow('z');
  expect(makeWorld).not.toHaveBeenCalled();
});

describe('modes', () => {
  test('free practice, the four matches and the drills exist', () => {
    expect(MODES.map(({ id, seconds, opponent }) => [id, seconds, opponent])).toEqual([
      ['free-practice', null, undefined],
      ['solo-match', 180, undefined],
      ['bot-match', 180, 'bot'],
      ['judging', 180, 'bot'],
      ['friend-match', 180, 'friend'],
      ['tournament', 180, 'bot'],
      ['precision', 120, undefined],
      ['ramp-run', 90, undefined],
      ['nursery-rush', 180, 'bot'],
      ['last-seconds', 30, undefined],
    ]);
    expect(() => getMode('nothing')).toThrow('nothing');
  });

  // The drills have starts of their own, and tests of them.
  test.each(MODES.filter(({ drill }) => !drill))(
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
