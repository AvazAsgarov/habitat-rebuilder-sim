/** How a match runs when the mode is a drill. The drill itself is a made-up one. */
import { beforeEach, expect, test, vi } from 'vitest';
import { FakeWorld } from '../rules/testing/fake-world';
import { scene } from '../rules/testing/scene';
import type { WorldState } from '../sim/types';
import type { DrillDefinition, DrillOutcome } from './drill';
import { Session } from './session';
import { soloSetup } from './setup';
import type { ModeDefinition, SessionUpdate } from './types';

/** Seconds of play after which the drill is done, or never. */
let doneAt: number | null = null;
let seen: number[] = [];
let finishedAt: number | null = null;
/** What a drill in points would say when everything has come to rest, or no such drill. */
let settled: DrillOutcome | null = null;

const drill: DrillDefinition = {
  measure: { label: 'Time', unit: 's', better: 'lower' },
  targets: () => [6, 4, 2],
  createJudge: () => {
    let outcome: DrillOutcome | null = null;
    let time = 0;
    return {
      update: (state: WorldState) => {
        time = state.time;
        seen.push(state.tick);
        if (doneAt !== null && time >= doneAt) outcome = { value: time, because: 'Done.' };
      },
      get status() {
        return { task: 'Wait.', done: 0, of: 1, value: time, marks: [] };
      },
      get outcome() {
        return outcome;
      },
      finish: (state: WorldState) => {
        finishedAt = state.time;
        return { value: null, because: 'Too slow.' };
      },
      ...(settled && { settle: () => settled! }),
    };
  },
};

const mode: ModeDefinition = {
  id: 'waiting',
  title: 'Waiting',
  summary: '',
  teaches: '',
  seconds: 8,
  drill,
  createSetup: soloSetup,
};

vi.mock('./list', () => ({ getMode: () => mode }));

async function start() {
  let world!: FakeWorld;
  const session = await Session.create(
    {
      modeId: 'waiting',
      robotId: 'class-bot-plus',
      level: 'medium',
      treeValue: 140,
      team: 'blue',
      seed: 7,
    },
    (setup) =>
      Promise.resolve((world = new FakeWorld(setup, () => scene().robot('blue', 12, 129)))),
  );
  const run = (seconds: number): SessionUpdate => {
    for (let i = 0; i < Math.round(seconds * 120); i++) session.step();
    return session.update();
  };
  return { session, run, world };
}

beforeEach(() => {
  doneAt = null;
  seen = [];
  finishedAt = null;
  settled = null;
});

test('the judge sees every step of play once and nothing of the countdown', async () => {
  const { run } = await start();
  expect(run(3).status).toMatchObject({ phase: 'running', drill: { task: 'Wait.', value: 0 } });
  expect(seen).toEqual([]);
  expect(run(1).status.drill?.value).toBeCloseTo(1, 6);
  expect(seen).toEqual(Array.from({ length: 120 }, (_, i) => i + 1));
});

test('a drill that is done ends the match at once and earns its stars', async () => {
  doneAt = 3;
  const { run, world } = await start();
  run(3);
  const { result, status } = run(4);
  expect(status.phase).toBe('finished');
  expect(result).toMatchObject({
    seconds: 3,
    drill: { value: 3, because: 'Done.', stars: 2 },
  });
  expect(world.off).toBe(true);
  expect(seen).toHaveLength(360);
  expect(finishedAt).toBeNull();
});

test('the clock is the latest end: then the judge decides with what is there', async () => {
  const { run } = await start();
  run(3);
  expect(run(9).result).toMatchObject({
    seconds: 8,
    drill: { value: null, because: 'Too slow.', stars: 0 },
  });
  expect(finishedAt).toBeCloseTo(8, 6);
});

test('a drill that the player stops is decided at that moment', async () => {
  const { session, run } = await start();
  run(5);
  session.finish();
  expect(run(4).result?.drill).toMatchObject({ value: null, stars: 0 });
  expect(finishedAt).toBeCloseTo(2, 6);
});

test('where points decide, they count when everything has come to rest', async () => {
  settled = { value: 2, because: 'At rest.' };
  const { run } = await start();
  run(3);
  expect(run(9).result?.drill).toMatchObject({ value: 2, because: 'At rest.', stars: 3 });
  expect(finishedAt).toBeCloseTo(8, 6);
});
