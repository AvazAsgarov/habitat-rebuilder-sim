import { beforeAll, describe, expect, test } from 'vitest';
import { ROBOTS } from '../robots';
import { createRandom } from '../shared/random';
import { createWorld } from '../sim';
import { IDLE } from '../sim/types';
import { START_POSES } from '../spec/field';
import { EDITION, packTrack, Recorder, unpackTrack, type Track } from './index';

const SECONDS = 20;
const team = 'blue';

/** A wild drive: full power in changing directions, over the bumper, with a moving arm. */
async function drive(robotId: string) {
  const world = await createWorld({
    pieces: [],
    robots: [{ team, robotId, pose: START_POSES.blue }],
  });
  const recorder = new Recorder(world, SECONDS);
  const random = createRandom(4);
  let command = IDLE;
  for (let i = 0; i <= SECONDS * world.rate; i++) {
    recorder.record(i, () => null);
    if (i % 60 === 0) {
      const pose = i % 240 === 0 ? 'pickup-block' : i % 240 === 120 ? 'carry' : null;
      const turn = i < 300 ? 0 : 2 * random() - 1;
      command = { ...IDLE, forward: i < 300 ? 1 : 2 * random() - 1, turn, pose };
    } else command = { ...command, pose: null };
    world.step({ blue: command });
  }
  const poseAt = (time: number) => recorder.lookAt(time)!.scene.robots[0]!;
  world.dispose();
  return { poseAt, track: packTrack(robotId, team, { seconds: SECONDS, poseAt }) };
}

/** Largest differences between two poses: millimetres and degrees. */
function difference(a: Float32Array, b: Float32Array): { mm: number; angle: number } {
  let [mm, angle] = [0, 0];
  for (let at = 0; at < a.length; at += 7) {
    const of = (pose: Float32Array, i: number) => pose[at + i]!;
    const way = Math.hypot(of(a, 0) - of(b, 0), of(a, 1) - of(b, 1), of(a, 2) - of(b, 2));
    // Half the angle between two rotations, from the way between their quaternions: exact when small.
    const apart = (sign: number) =>
      Math.hypot(...[3, 4, 5, 6].map((i) => of(a, i) - sign * of(b, i)));
    mm = Math.max(mm, 1000 * way);
    angle = Math.max(angle, (4 * Math.asin(Math.min(apart(1), apart(-1)) / 2) * 180) / Math.PI);
  }
  return { mm, angle };
}

describe.each(ROBOTS.map(({ id }) => id))('%s', (robotId) => {
  let driven: Awaited<ReturnType<typeof drive>>;
  beforeAll(async () => {
    driven = await drive(robotId);
  });

  test('every sample comes back exactly', () => {
    const run = unpackTrack(driven.track)!;
    expect(run.seconds).toBe(SECONDS);
    for (let i = 0; i <= SECONDS * 20; i++) {
      const { mm, angle } = difference(run.poseAt(i / 20), driven.poseAt(i / 20));
      expect(mm).toBeLessThan(0.5);
      expect(angle).toBeLessThan(0.1);
    }
  });

  test('between two samples it moves in a straight line, and that is close to the real way', () => {
    const run = unpackTrack(driven.track)!;
    // Only the frame of the robot: a wheel in the middle of a fast turn may be ahead or behind.
    const frame = (pose: Float32Array) => pose.subarray(0, 7);
    let [bent, away, longest] = [0, 0, 0];
    for (let i = 0; i < SECONDS * 20; i++) {
      const [from, to] = [i, i + 1].map((sample) => frame(driven.poseAt(sample / 20)));
      longest = Math.max(longest, difference(from!, to!).mm);
      for (const share of [1 / 3, 2 / 3]) {
        const time = (i + share) / 20;
        const shown = frame(run.poseAt(time));
        const line = from!.map((value, at) => value + share * (to![at]! - value));
        bent = Math.max(bent, difference(shown, line).mm);
        away = Math.max(away, difference(shown, frame(driven.poseAt(time + 1e-9))).mm);
      }
    }
    expect(bent).toBeLessThan(0.5);
    // It also drives into walls. One that stops in no time is shown 2/9 of the way between two
    // samples too early or too late, and one that also bounces back at half its speed 3/9.
    expect(away).toBeLessThan(longest / 3);
  });

  test('a minute takes much less than 100 KB', () => {
    expect((driven.track.samples.length * 60) / SECONDS).toBeLessThan(80_000);
  });

  test('says which robot drove, and with which runs it can be compared', () => {
    expect(driven.track).toMatchObject({ robotId, edition: EDITION, seconds: SECONDS });
  });

  test('before the start and after the end the robot stands still', () => {
    const run = unpackTrack(driven.track)!;
    expect(run.poseAt(-1)).toEqual(run.poseAt(0));
    expect(run.poseAt(99)).toEqual(run.poseAt(SECONDS));
  });
});

describe('a text that is not a run', () => {
  let track: Track;
  beforeAll(async () => {
    const { poseAt } = await drive('class-bot-plus');
    track = packTrack('class-bot-plus', 'blue', { seconds: 1.234, poseAt });
  });

  test('a run of any length can be packed', () => {
    expect(unpackTrack(track)!.seconds).toBe(1.234);
  });

  test('gives null and never fails', () => {
    const { samples } = track;
    const texts = ['', ' ', '{', 'AAAA', 'null', '€', samples.slice(1), samples.slice(0, -4)];
    // Without the signs that only fill up the end, a text would still be whole.
    texts.push(`${samples}AAAA`, samples.replace(/.=*$/, ''), samples + samples);
    for (const broken of texts) expect(unpackTrack({ ...track, samples: broken })).toBeNull();
    for (const broken of [null, {}, 7, 'track', [], { ...track, samples: undefined }]) {
      expect(unpackTrack(broken as Partial<Track> | null)).toBeNull();
    }
  });

  test('one changed character is noticed wherever it is', () => {
    const { samples } = track;
    for (let i = 0; i < samples.length - 4; i += 7) {
      const other = samples[i] === 'x' ? 'y' : 'x';
      const broken = samples.slice(0, i) + other + samples.slice(i + 1);
      expect(unpackTrack({ ...track, samples: broken }), `character ${i}`).toBeNull();
    }
  });

  test('neither does another length, nor the run of another or an unknown robot', () => {
    for (const seconds of [0, -1, NaN, Infinity, 1e9, 2]) {
      expect(unpackTrack({ ...track, seconds })).toBeNull();
    }
    expect(unpackTrack({ ...track, robotId: 'tree-lifter' })).toBeNull();
    expect(unpackTrack({ ...track, robotId: 'nobody' })).toBeNull();
  });
});
