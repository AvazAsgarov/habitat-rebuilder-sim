import { expect, test } from 'vitest';
import { FakeWorld } from '../rules/testing/fake-world';
import { scene } from '../rules/testing/scene';
import { fromAxisAngle, IDENTITY, type Quat, type Vec3 } from '../shared/math';
import type { SceneFrame } from '../sim/types';
import { START_POSES } from '../spec/field';
import { Recorder } from './index';

/** Pieces that are where the test puts them at each step. */
class MovingWorld extends FakeWorld {
  constructor(
    private readonly place: (tick: number) => readonly [Vec3, Quat],
    private readonly dents: (tick: number) => Float32Array | undefined,
  ) {
    super(
      {
        pieces: [{ kind: 'block', position: [0, 0, 0], rotation: IDENTITY }],
        robots: [{ team: 'blue', robotId: 'class-bot-plus', pose: START_POSES.blue }],
      },
      () => scene(),
    );
  }

  override frame(into?: SceneFrame): SceneFrame {
    const frame = super.frame(into);
    const [position, rotation] = this.place(this.steps.length);
    frame.pieces.set([...position, ...rotation]);
    const dents = this.dents(this.steps.length);
    if (dents) frame.dents = dents;
    else delete frame.dents;
    return frame;
  }
}

function recording(
  place: (tick: number) => readonly [Vec3, Quat] = (tick) => [[tick / 1000, 0, 0], IDENTITY],
  keepSeconds = 300,
  dents: (tick: number) => Float32Array | undefined = () => undefined,
) {
  const world = new MovingWorld(place, dents);
  const recorder = new Recorder<number>(world, keepSeconds);
  const record = (decides = false): void => {
    const tick = world.steps.length;
    recorder.record(tick, () => tick, decides);
  };
  record();
  /** `decides` are steps at which the referee says something. */
  const run = (seconds: number, ...decides: number[]): void => {
    for (let i = 0; i < seconds * world.rate; i++) {
      world.step({});
      record(decides.includes(world.steps.length));
    }
  };
  /** Where the piece is at a step. */
  const at = (tick: number) => Array.from(recorder.lookAt(tick / world.rate)!.scene.pieces);
  return { recorder, run, at };
}

test('gives back every sample as it was, and what lies between two of them blended', () => {
  const { recorder, run, at } = recording();
  run(12);
  expect([recorder.start, recorder.end]).toEqual([0, 12]);
  // Steps 599 and 601 lie between two samples, and 600 begins another part of the recording.
  for (const tick of [0, 1, 2, 7.5, 599, 599.3, 600, 601, 1440]) {
    expect(at(tick)[0], `step ${tick}`).toBeCloseTo(tick / 1000, 6);
  }
  expect(recorder.lookAt(1)).toMatchObject({ time: 1, note: 120 });
  expect(recorder.lookAt(1.01)!.note).toBe(120);
});

test('every sample is found by the time of its step, however that is rounded', () => {
  const { recorder, run } = recording();
  run(8);
  for (let tick = 0; tick <= 960; tick += 2) expect(recorder.lookAt(tick / 120)!.note).toBe(tick);
});

test('the dents in the foam come back too, also between two samples', () => {
  // The piece is pressed in from the 13th to the 24th step.
  const { recorder, run } = recording(undefined, 300, (tick) =>
    tick > 12 && tick <= 24
      ? new Float32Array([0.03, 0, 0, -0.001 * (tick - 12), 0, 0])
      : undefined,
  );
  run(1);
  const depth = (tick: number) => recorder.lookAt(tick / 120)!.scene.dents?.[3];
  for (const tick of [0, 12, 26, 120]) expect(depth(tick), `step ${tick}`).toBeUndefined();
  expect(depth(14)).toBeCloseTo(-0.002, 6);
  expect(depth(23)).toBeCloseTo(-0.011, 6);
  expect(depth(25)).toBeCloseTo(-0.006, 6);
  recorder.cut(20 / 120);
  run(0.1);
  expect(depth(20)).toBeCloseTo(-0.008, 6);
});

test('beyond its ends it stands still', () => {
  const { recorder, run } = recording();
  run(2);
  expect(recorder.lookAt(-5)).toMatchObject({ time: 0, note: 0 });
  expect(recorder.lookAt(99)).toMatchObject({ time: 2, note: 240 });
});

test('a step at which the referee decides is kept as it was, also between two samples', () => {
  // The piece bounces at step 61: neither its neighbours nor the middle of them show the touch.
  const bounce = (tick: number): readonly [Vec3, Quat] => [
    [0, Math.abs(tick - 61) / 1000, 0],
    IDENTITY,
  ];
  const plain = recording(bounce);
  plain.run(1);
  expect(plain.at(61)[1]).toBeCloseTo(0.001, 6);
  const decided = recording(bounce);
  decided.run(1, 61);
  expect(decided.at(61)[1]).toBe(0);
  expect(decided.recorder.lookAt(61 / 120)!.note).toBe(61);
  expect(decided.at(62)[1]).toBeCloseTo(0.001, 6);
});

test('turns the short way, and the rotation stays a rotation', () => {
  const turned = (angle: number): Quat => fromAxisAngle([0, 1, 0], angle);
  const opposite = ([x, y, z, w]: Quat): Quat => [-x, -y, -z, -w];
  const { at, run } = recording((tick) => [
    [0, 0, 0],
    tick === 0 ? turned(0.1) : opposite(turned(0.3)),
  ]);
  run(1);
  const [, , , x, y, z, w] = at(1);
  expect(Math.hypot(x!, y!, z!, w!)).toBeCloseTo(1, 6);
  expect(2 * Math.atan2(y!, w!)).toBeCloseTo(0.2, 3);
});

test('a jump is not drawn as a flight', () => {
  const { at, run } = recording((tick) => [[tick < 2 ? 0 : 1, 0, 0], IDENTITY]);
  run(1);
  expect([at(1.9)[0], at(2)[0]]).toEqual([0, 1]);
});

test('knows nothing any more of what was cut off, and records on from there', () => {
  const { recorder, run, at } = recording();
  run(12);
  recorder.cut(4);
  expect(recorder.end).toBe(4);
  expect(recorder.lookAt(9)).toMatchObject({ time: 4, note: 480 });
  recorder.record(482, () => 482);
  expect(recorder.end).toBeCloseTo(482 / 120, 9);
  // The world of this test did not go back: the new sample shows its present place.
  expect(at(482)[0]).toBeCloseTo(1.44, 6);
  recorder.cut(0);
  expect([recorder.start, recorder.end]).toEqual([0, 0]);
});

test('a very long session drops its oldest minutes', () => {
  const { recorder, run } = recording(undefined, 20);
  run(60);
  expect(recorder.end).toBe(60);
  expect(recorder.start).toBeGreaterThanOrEqual(35);
  expect(recorder.start).toBeLessThanOrEqual(40);
  expect(recorder.lookAt(10)!.time).toBe(recorder.start);
});
