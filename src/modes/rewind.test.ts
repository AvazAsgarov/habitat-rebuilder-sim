/** Going back in time: from there on the match is the one that never went back. */
import { describe, expect, test } from 'vitest';
import { ROBOTS } from '../robots';
import { createRandom } from '../shared/random';
import type { WorldState } from '../sim/types';
import type { Moment, SessionUpdate } from './index';
import { everythingIn } from './testing/everything-in';
import {
  createRoughDriver,
  drive,
  ROUGH_SECONDS,
  startMatch,
  type Step,
} from './testing/taped-match';

const RATE = 120;
const PLAY_STEPS = ROUGH_SECONDS * RATE;
const REWIND_STEPS = 5 * RATE;

/** What may be different after going back, and why. All else must be as it was. */
const LEFT_OUT = {
  'Session.steps': 'counts the waiting before play goes on',
  'Session.waits': 'is shorter than at the start',
  'Session.rewinds': 'counts what this is about',
  'Session.recording': 'is compared below, picture by picture',
  'Session.checkpoints': 'hold only what is compared here',
  'PhysicsWorld.snapshots': 'the same',
  'PhysicsWorld.observe': 'is watched by the test',
  'Session.mode': 'never changes',
  'ArmDriver.robot': 'never changes',
  'RobotUnit.definition': 'never changes',
  'RobotUnit.outlines': 'never changes',
  'RobotBodies.definition': 'never changes',
  'RobotController.robot': 'never changes',
  'Object.driveStart': 'never changes',
  'Object.turnStart': 'never changes',
  'Ramp.start': 'never changes',
  'SimBody.passes': 'never changes',
  'SimBody.surface': 'never changes',
  'ContactWatcher.byPointer': 'has other addresses in every world',
  'Ring.next': 'says which of eight equal helpers is taken next',
  'Ring.items': 'are written again before each use',
  'ContactWatcher.reader': 'reads the pushes again after each step',
  'ContactWatcher.frictions': 'follow from the materials, and are only worked out once',
  // The memory of the engine itself is saved as a whole. Whatever got lost there shows in the pictures.
  ...Object.fromEntries(
    [
      'Engine.jolt',
      'Engine.system',
      'Engine.core',
      'Engine.bodyInterface',
      'SimBody.native',
      'RobotBodies.joints',
      'RobotBodies.shoulders',
      'RobotBodies.wheelJoints',
      'RobotBodies.treadJoints',
      'RobotBodies.links',
      'RobotBodies.bars',
      'ContactWatcher.listener',
    ].map((name) => [name, 'belongs to the engine']),
  ),
};

/** A number for everything that a player sees and hears after a step. */
function digestOf({ scene, status, events, moments, result }: SessionUpdate): number {
  const { rewinds: _, canRewind: __, ...shown } = status;
  let hash = 2166136261;
  const mix = (value: number): void => void (hash = Math.imul(hash ^ value, 16777619));
  for (const { buffer } of [scene.pieces, ...scene.robots]) new Uint32Array(buffer).forEach(mix);
  const said = JSON.stringify([shown, events, moments, { ...result, rewinds: 0 }]);
  for (let i = 0; i < said.length; i++) mix(said.charCodeAt(i));
  return hash;
}

interface Second {
  readonly state: WorldState;
  readonly update: SessionUpdate;
  readonly pending: readonly Moment[];
  /** Five seconds later. */
  readonly later: SessionUpdate | undefined;
}

const hardHits = (update: SessionUpdate | undefined): number =>
  update?.status.damage?.blue?.hardHits ?? 0;

/** Moments from which it is hard to go on. */
const HARD: Record<string, (second: Second) => boolean> = {
  'with a piece in the claw': ({ update }) => update.status.robot.carrying > 0,
  'on the bumper': ({ state }) => state.robots[0]!.position[1] > 0.02,
  'during a rescue': ({ update }) => update.status.robot.rescueIn !== null,
  'on the other side': ({ update }) => update.status.scores.blue!.playPenalties <= -100,
  'while points are not sure yet': ({ pending }) => pending.length > 0,
  'before a crash': ({ update, later }) => hardHits(later) > hardHits(update),
};

/** Plays the match once from start to end and writes down what there was. */
async function playOnce(robotId: string) {
  const { session, look } = await startMatch({ robotId, breakdowns: true });
  const driver = createRoughDriver(robotId);
  const steps: Step[] = [];
  const digests: number[] = [];
  /** Everything that the match remembers one step after each full second. */
  const memories: Map<string, unknown>[] = [];
  const seconds: Pick<Second, 'state' | 'update'>[] = [];
  while (session.update().status.phase === 'countdown') session.step();
  for (let i = 0; i < PLAY_STEPS; i++) {
    const step = driver(look());
    steps.push(step);
    const update = drive(session, step);
    digests.push(digestOf(update));
    if (i % RATE === 0) memories.push(everythingIn(session, LEFT_OUT));
    if (i % RATE === RATE - 1) seconds.push({ state: look(), update });
  }
  session.finish();
  let update: SessionUpdate;
  do {
    session.step();
    digests.push(digestOf((update = session.update())));
  } while (!update.result);
  const hard = Object.entries(HARD)
    .map(([name, isHard]) => {
      const second = seconds.findIndex((shown, i) => {
        const pending = session.moments.filter(({ since, time }) => since < i + 1 && i + 1 < time);
        return isHard({ ...shown, pending, later: seconds[i + 5]?.update });
      });
      return { name, second: second + 1 };
    })
    // From a later one the tape is too short to come back to it.
    .filter(({ second }) => second > 0 && second * RATE + REWIND_STEPS <= PLAY_STEPS);
  return { session, steps, digests, memories, hard, result: update.result };
}

const missing = new Set(Object.keys(HARD));

describe.each(ROBOTS.map(({ id }) => id))('%s', (robotId) => {
  // It goes back up to 20 times. GitHub needs 20 seconds for that, a busy notebook once took 170.
  test('goes on as if the lost seconds had never been', { timeout: 400_000 }, async () => {
    const original = await playOnce(robotId);
    const { steps, digests, memories, hard } = original;
    const random = createRandom(11);
    const presses = [
      ...hard.map(({ second }) => {
        const press = second * RATE + REWIND_STEPS + Math.floor(random() * RATE);
        return Math.min(press, PLAY_STEPS);
      }),
      ...Array.from({ length: 10 }, () => Math.floor(random() * PLAY_STEPS)),
    ].sort((a, b) => a - b);
    for (const { name } of hard) missing.delete(name);

    const { session } = await startMatch({ robotId, breakdowns: true });
    while (session.update().status.phase === 'countdown') session.step();
    let i = 0;
    const play = (until: number, name: string): void => {
      for (let first = i; i < until; i++) {
        const digest = digestOf(drive(session, steps[i]!));
        if (i === first && i % RATE === 0) {
          const memory = everythingIn(session, LEFT_OUT);
          const wrong = [...memories[i / RATE]!].filter(
            ([key, value]) => memory.get(key) !== value,
          );
          expect(wrong, `forgotten when it went back to step ${i}, ${name}`).toEqual([]);
          expect(memory.size).toBe(memories[i / RATE]!.size);
        }
        if (digest !== digests[i]) expect.fail(`step ${i} is different, ${name}`);
      }
    };
    /** Goes back, and presses keys while everything waits. */
    const goBack = (from: number): void => {
      expect(session.rewind()).toBe(true);
      const { status } = session.update();
      i = Math.round(status.elapsed * RATE);
      expect(i % RATE).toBe(0);
      expect(from - i).toBeGreaterThanOrEqual(Math.min(REWIND_STEPS, from));
      expect(from - i).toBeLessThan(REWIND_STEPS + RATE);
      for (let wait = 0; wait < RATE; wait++) {
        const { scene, status } = drive(session, { held: ['forward', 'left'], pressed: ['grip'] });
        expect(status.elapsed).toBe(i / RATE);
        expect(scene).toEqual(session.lookAt(i / RATE)!.scene);
      }
    };
    presses.forEach((press, index) => {
      play(press, `press ${index}`);
      goBack(i);
      if (index % 5 === 4 && i > 0) goBack(i);
    });
    play(PLAY_STEPS, 'after the last press');
    // The robots are switched off now. Going back switches them on again.
    session.finish();
    // One step before the last one, or the result would be out.
    for (let left = digests.length - PLAY_STEPS - 1; left > 0; left--) session.step();
    goBack(i);
    play(PLAY_STEPS, 'after going back from the end');
    session.finish();
    let update: SessionUpdate;
    do {
      session.step();
      update = session.update();
      expect(digestOf(update)).toBe(digests[i++]);
    } while (!update.result);

    const { rewinds, ...result } = update.result;
    expect(rewinds).toBeGreaterThan(presses.length);
    expect(result).toEqual({ ...original.result, rewinds: undefined });
    expect(session.moments).toEqual(original.session.moments);
    expect(session.recording.end).toBe(original.session.recording.end);
    for (let time = 0; time < session.recording.end; time += 0.37) {
      const { status: _, ...shown } = session.lookAt(time)!;
      expect(shown).toEqual({ time: shown.time, scene: original.session.lookAt(time)!.scene });
    }
    session.dispose();
    original.session.dispose();
  });
});

test('all of these moments came up, or the matches above would prove little', () => {
  expect([...missing]).toEqual([]);
});
