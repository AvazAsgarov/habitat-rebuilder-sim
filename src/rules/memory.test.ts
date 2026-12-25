/** Saving and restoring: a match that goes on from a saved moment is the same match. */
import { describe, expect, test } from 'vitest';
import { getRobot } from '../robots';
import type { TreeStep } from '../robots/types';
import { clamp, headingOf, wrapAngle, type Vec2, type Vec3 } from '../shared/math';
import { createRandom, type Random } from '../shared/random';
import { fillNursery } from '../sim';
import { Pilot, ROBOT } from '../sim/testing';
import { IDLE, type RobotCommand, type SavedWorld, type WorldState } from '../sim/types';
import { PhysicsWorld } from '../sim/world';
import { CONTAINER_SPOTS, START_POSES, type StartPose, type Team } from '../spec/field';
import { Referee, type RefereeMemory, type RuleEvent } from './index';
import { rulesOf, written } from './testing/play';
import { scene } from './testing/scene';

const referee = () => new Referee({ treeValue: 140 });

describe('the memory', () => {
  /** Blue drives into the parked red robot. */
  const coming = scene()
    .robot('blue', 60, 110, { heading: 0, velocity: [0.5, 0, 0], drive: { forward: 1 } })
    .robot('red', 80, 110);
  const crash = scene()
    .robot('blue', 60, 110, { heading: 0, drive: { forward: 1 } })
    .robot('red', 80, 110)
    .touch('robot:blue:drivetrain', 'robot:red:drivetrain');
  const show = (judge: Referee, from: number, ...scenes: (typeof crash)[]) =>
    scenes.flatMap((shown, part) =>
      Array.from({ length: 12 }, (_, i) =>
        judge.update(shown.state(from + (part * 12 + i) / 120)),
      ).flat(),
    );

  test('is plain data: nothing gets lost when it is cloned or written down', () => {
    const judge = referee();
    for (const scenes of [[], [coming], [crash]]) {
      show(judge, 0, ...scenes);
      const memory = judge.save();
      expect(structuredClone(memory)).toStrictEqual(memory);
      expect(written(memory)).toStrictEqual(memory);
    }
  });

  test('does not change when the match goes on, neither after saving nor after restoring', () => {
    const judge = referee();
    show(judge, 0, coming);
    const memory = judge.save();
    const before = JSON.stringify(memory);
    for (let again = 0; again < 3; again++) {
      expect(rulesOf(show(judge, 0.1, crash))).toEqual(['P-HIT']);
      expect(JSON.stringify(memory)).toBe(before);
      judge.restore(memory);
    }
  });

  test('brings back an earlier time: a crash that is played again counts again', () => {
    const judge = referee();
    show(judge, 50, coming);
    const memory = judge.save();
    expect(rulesOf(show(judge, 100, coming, crash))).toEqual(['P-HIT']);
    judge.restore(memory);
    expect(judge.score(crash.state(50), 'blue').playPenalties).toBe(0);
    expect(rulesOf(show(judge, 50.1, coming, crash))).toEqual(['P-HIT']);
    expect(judge.score(crash.state(51), 'blue').playPenalties).toBe(-100);
  });

  test('a world that shows something else at the same step is looked at again', () => {
    const judge = referee();
    const shown = { ...scene().state() };
    const memory = judge.save();
    judge.score(shown, 'blue');
    Object.assign(shown, scene().block(1).inContainer('blue', 0).state());
    judge.restore(memory);
    expect(judge.score(shown, 'blue').total).toBe(10);
  });
});

const RATE = 120;
const PLAY_STEPS = 16 * RATE;
const SETTLE_STEPS = RATE / 2;
/** After this time the referee remembers the same as before, so the rest has to be the same too. */
const GO_ON_STEPS = 1.5 * RATE;

/** What happened from outside in one step of a match; null after the end, when the robots are off. */
type Step = {
  readonly commands: Partial<Record<Team, RobotCommand>>;
  readonly rescued: readonly Team[];
} | null;

/** Plays one step. `said` is all that the referee says about it and remembers afterwards. */
function playStep(world: PhysicsWorld, judge: Referee, step: Step) {
  if (!step) world.switchOff();
  for (const team of step?.rescued ?? []) world.rescue(team);
  world.step(step?.commands ?? {});
  const state = world.observe();
  const events = step ? judge.update(state) : [];
  const isScored = !step || events.length > 0 || state.tick % 24 === 0;
  const scores = isScored ? [judge.score(state, 'blue'), judge.score(state, 'red')] : [];
  const memory = judge.save();
  return { state, memory, said: JSON.stringify([events, scores, memory]) };
}

test('a meeting of two robots ends with the same charges, wherever it is saved', async () => {
  const world = await PhysicsWorld.create({
    pieces: [],
    robots: [
      { team: 'blue', robotId: ROBOT, pose: { x: -0.5, z: -0.6, heading: 0 } },
      { team: 'red', robotId: ROBOT, pose: { x: -1.1, z: -0.6, heading: 0 } },
    ],
  });
  /** Red runs into blue and shoves it over the border. Blue pushes itself free and runs into red. */
  const steps = Array.from({ length: 4.2 * RATE }, (_, i): Step => {
    const time = i / RATE;
    const hammers = time < 0.4 ? 0 : Math.floor(time * 8) % 2 ? 1 : -1;
    const blue = time < 1.4 ? hammers : time < 1.8 ? 0 : time < 2.6 ? -0.5 : time < 3.2 ? 0 : -1;
    const red = time < 1.4 ? 1 : time < 2.6 ? 0 : time < 3.2 ? -1 : 0;
    const commands = { blue: { ...IDLE, forward: blue }, red: { ...IDLE, forward: red } };
    return { commands, rescued: [] };
  });
  const chargesIn = (said: readonly string[]): string[] =>
    said.flatMap((text) =>
      (JSON.parse(text)[0] as RuleEvent[]).map(
        ({ team, rule, count, time }) => `${team} ${rule} ${count} at ${time.toFixed(3)}`,
      ),
    );

  const judge = referee();
  const moments: { at: number; world: SavedWorld; memory: RefereeMemory }[] = [];
  const original = steps.map((step, i) => {
    const { said, memory } = playStep(world, judge, step);
    if (i % 45 === 44) moments.push({ at: i + 1, world: world.save(), memory });
    return said;
  });
  // Blue pays for its own crash, and neither for the border nor for pushing itself free.
  expect(chargesIn(original).map((charge) => charge.replace(/ at .*/, ''))).toEqual([
    'red P-CROSS 1',
    'red P-HIT 1',
    'red P-CROSS 2',
    'blue P-HIT 1',
  ]);
  for (const { at, world: saved, memory } of moments) {
    world.restore(saved);
    const next = referee();
    next.restore(written(memory));
    const again = steps.slice(at).map((step) => playStep(world, next, step).said);
    expect(chargesIn(again), `saved at step ${at}`).toEqual(chargesIn(original.slice(at)));
    expect(again.at(-1)).toBe(original.at(-1));
  }
  world.dispose();
});

/** Red waits a second, then hunts blue: it rams, pushes, backs off, spins and needs rescues. */
function hunter(random: Random): (state: WorldState) => RobotCommand & { rescue: boolean } {
  let [until, power, turn] = [RATE, 0, 0];
  return ({ tick, robots }) => {
    const [blue, red] = [robots[0]!, robots[1]!];
    let rescue = false;
    if (tick >= until) {
      until = tick + Math.round((0.5 + 2.5 * random()) * RATE);
      const mood = random();
      rescue = mood > 0.93;
      power = mood < 0.7 ? 0.2 + 0.8 * random() : mood < 0.8 ? -0.5 : 0;
      turn = mood > 0.8 && mood < 0.9 ? 0.8 : 0;
    }
    const [dx, dz] = [blue.position[0] - red.position[0], blue.position[2] - red.position[2]];
    const error = wrapAngle(Math.atan2(-dz, dx) - headingOf(red.rotation));
    const steer = power > 0 ? clamp(1.5 * error, -0.6, 0.6) : turn;
    return { ...IDLE, forward: Math.abs(error) < 0.6 ? power : 0, turn: steer, rescue };
  };
}

/** The nearest piece of a kind, or the first container. */
function spotFor({ pieces, robots }: WorldState, over: TreeStep['over']): Vec2 {
  const [x, , z] = robots[0]!.position;
  const spots: readonly Vec3[] =
    over === 'container'
      ? CONTAINER_SPOTS.filter(({ team }) => team === 'blue').map(({ position }) => position)
      : pieces.filter(({ kind }) => kind === over).map(({ position }) => position);
  const far = ([px, , pz]: Vec3): number => Math.hypot(px - x, pz - z);
  const [toX, , toZ] = spots.reduce((best, next) => (far(next) < far(best) ? next : best));
  return [toX, toZ];
}

/** A pilot builds trees with blue while red disturbs. `play` does each step. */
function playMatch(world: PhysicsWorld, seed: number, play: (step: Step) => WorldState): void {
  const hunt = hunter(createRandom(seed));
  let state = world.observe();
  let steps = 0;
  const step = ({ blue }: { blue?: RobotCommand }): void => {
    // The pilot does not know that the match is over, and finishes its trip in a world at rest.
    if (steps === PLAY_STEPS) return;
    const { rescue, ...red } = hunt(state);
    const rescued: Team[] = rescue ? ['red'] : [];
    if (steps === PLAY_STEPS / 2) rescued.push('blue');
    steps += 1;
    state = play({ commands: { blue, red }, rescued });
  };
  const pilot = new Pilot({ rate: world.rate, observe: () => state, step } as PhysicsWorld);
  const { recipe } = getRobot(world.setup.robots[0]!.robotId);
  for (let next = 0; steps < PLAY_STEPS; next++) {
    const stop = recipe[next % recipe.length]!;
    pilot.follow(stop, spotFor(state, stop.over));
  }
  for (let i = 0; i < SETTLE_STEPS; i++) play(null);
}

/** Moments at which it is hard to go on, as the referee remembers them. */
const HARD_MOMENTS: Record<string, (memory: RefereeMemory, step: Step) => boolean> = {
  'during a push': ({ encounter: { parties } }) =>
    [parties.blue, parties.red].some(({ pushed }) => Math.hypot(...pushed) > 0.02),
  'after a hit': ({ encounter: { robotsTouch, parties } }) =>
    robotsTouch && parties.red.guiltySince !== null,
  'while one has started it': ({ encounter }) => encounter.starters.length === 1,
  'during a crossing': ({ rules }) => rules.red.cross.deepest !== null,
  'while the time to drive home runs': ({ encounter, rules }) =>
    [rules.blue, rules.red].some(
      ({ cross }) => cross.excused && cross.excused.since !== encounter.time,
    ),
  'during a rescue': ({ rules }) => rules.blue.touch.rescuing,
  'in the settling time': (_, step) => step === null,
};

/** Both near the way of blue, so that they meet at once. */
const AT_HOME: StartPose = { x: 0.35, z: 0, heading: Math.PI };
/** Red did not drive there, so it is excused until it drives on. */
const ACROSS: StartPose = { x: -0.5, z: 0, heading: Math.PI };

/** Seeds with crashes, pushes and crossings within the first seconds. */
const EVENTFUL_MATCHES = [
  ['class-bot-plus', 2, AT_HOME],
  ['tree-lifter', 4, AT_HOME],
  ['roller-tube', 1, ACROSS],
] as const;

test('real matches go on in the same way from any moment', { timeout: 180_000 }, async () => {
  const missing = new Set(Object.keys(HARD_MOMENTS));
  for (const [robotId, seed, red] of EVENTFUL_MATCHES) {
    const world = await PhysicsWorld.create({
      pieces: fillNursery(createRandom(seed)),
      robots: [
        { team: 'blue', robotId, pose: START_POSES.blue },
        { team: 'red', robotId: ROBOT, pose: red },
      ],
    });
    const random = createRandom(seed);
    const anyStep = Array.from({ length: 2 }, () => Math.floor(random() * PLAY_STEPS));
    const steps: Step[] = [];
    const original: string[] = [];
    const moments: { name: string; at: number; world: SavedWorld; memory: RefereeMemory }[] = [];
    const judge = referee();
    playMatch(world, seed, (step) => {
      const { state, said, memory } = playStep(world, judge, step);
      original.push(said);
      steps.push(step);
      const at = steps.length;
      const hard = [...missing].find((name) => HARD_MOMENTS[name]!(memory, step));
      if (hard) missing.delete(hard);
      if (hard || anyStep.includes(at)) {
        moments.push({ name: hard ?? 'at any step', at, world: world.save(), memory });
      }
      return state;
    });

    for (const { name, at, world: saved, memory } of moments) {
      // First a new referee takes over, then the same one goes back once more.
      const next = referee();
      for (const time of ['once', 'twice']) {
        world.restore(saved);
        next.restore(written(memory));
        const differs = steps
          .slice(at, at + GO_ON_STEPS)
          .findIndex((step, i) => playStep(world, next, step).said !== original[at + i]);
        expect(differs, `${robotId}, ${name} (${at}), ${time}`).toBe(-1);
      }
    }
    world.dispose();
  }
  // Without these moments the test would prove little.
  expect([...missing]).toEqual([]);
});
