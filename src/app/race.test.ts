import { expect, test } from 'vitest';
import { EXPERT, LEARNER } from '../control/autopilot';
import { getMode, type DrillStatus } from '../modes';
import type { Ghost } from '../modes/drill';
import { rampRunPilot } from '../modes/ramp-run/pilot';
import { Beginner } from '../modes/testing/beginner';
import { drillOptions, playDrill, type DrillPilot } from '../modes/testing/play-drill';
import { packTrack } from '../replay/track';
import { ROBOTS } from '../robots';
import { posePositions } from '../robots/placing';
import { placeRobot } from '../render/stage';
import { Race } from './race';

const robot = ROBOTS[0]!;
const joints = posePositions(robot, 'carry');

/** Out along z, a second of rest where the lane ends, and the same way back. */
const TURNED = 4.5;
const SECONDS = 9;
const poseAt = (time: number) => {
  const out = Math.min(time < TURNED ? time : SECONDS - time, 4);
  return placeRobot(robot, { x: -1.4, z: 1 - 0.8 * out, heading: 1 }, joints);
};
const END = 1 - 0.8 * 4;
const ghost: Ghost = { wayDone: (done, { z }) => (done < 3 ? 1 - z : z - END) };
/** The robot took its load and drove to the line before the clock of the drill began. */
const START = 5;
const best = {
  value: SECONDS,
  steps: [2, START, START + TURNED, START + SECONDS],
  track: packTrack(robot.id, 'blue', { seconds: SECONDS, poseAt }),
};
const again = (): Race => new Race(best, ghost);

/** Without a track nobody asks where the robot is. */
const NOWHERE = [0, 0, 0, 0, 0, 0, 1];

const status = (value: number | null, done: number): DrillStatus => ({
  ...{ task: '', of: 4, marks: [], value, done },
});

/** Drives the same way in more or less time and gives the gap at each moment. */
function gaps(factor: number, race = again()): [value: number, gap: number][] {
  const seen: [number, number][] = [];
  for (let time = 0; time < SECONDS; time += 1 / 60) {
    const value = time * factor;
    seen.push([value, race.update(status(value, time < TURNED ? 2 : 3), poseAt(time))!]);
  }
  return seen;
}

test('the same drive once more is always even, also where the way out and back are one', () => {
  for (const [, gap] of gaps(1)) expect(Math.abs(gap)).toBeLessThan(0.06);
});

test.each([0.8, 1.3])('a run with %f times the time shows it at every place', (factor) => {
  for (const [value, gap] of gaps(factor)) {
    // It is worked out five times a second. During the rest, any moment of it would be right.
    const resting = Math.abs(value / factor - TURNED) < 0.8;
    const right = value - value / factor;
    expect(Math.abs(gap - right)).toBeLessThan(resting ? 1.2 : 0.3);
  }
});

test('at the end it is the difference of both times', () => {
  const race = again();
  expect(race.update(status(10.25, 4), poseAt(0))).toBeCloseTo(1.25, 6);
});

test('there is no gap before the time runs, and none after a mistake', () => {
  const race = again();
  expect(race.update(status(null, 1), NOWHERE)).toBeNull();
  expect(race.update(status(2, 2), poseAt(1))).toBeCloseTo(1, 1);
  expect(race.update(status(null, 2), poseAt(1))).toBeNull();
});

test('standing still falls back second by second', () => {
  const race = again();
  race.update(status(1, 2), poseAt(1));
  expect(race.update(status(4, 2), poseAt(1))).toBeCloseTo(3, 1);
});

test('without a track the steps tell it, and a late step already before it is done', () => {
  const race = new Race({ value: 9, steps: [3, 6, 9] });
  const at = (value: number, done: number) => race.update(status(value, done), NOWHERE);
  // Before the first step nobody knows who is faster.
  expect(at(0, 0)).toBeNull();
  expect(at(1, 0)).toBeNull();
  expect(at(2, 1)).toBe(-1);
  // Still ahead: the best run had the second piece at 6.
  expect(at(5, 1)).toBe(-1);
  expect(at(8, 1)).toBe(2);
  expect(at(8.5, 2)).toBe(2.5);
  // A piece that is lost again does not win time back.
  expect(at(8.8, 1)).toBeGreaterThanOrEqual(2.5);
  expect(at(10, 3)).toBe(1);
});

test('who joins in the middle says nothing before it is sure', () => {
  const race = new Race({ value: 9, steps: [3, 6, 9] });
  const at = (value: number, done: number) => race.update(status(value, done), NOWHERE);
  expect(at(4, 1)).toBeNull();
  expect(at(5, 1)).toBeNull();
  // The best run had the second piece at 6.
  expect(at(6.5, 1)).toBe(0.5);
  expect(at(7, 2)).toBe(1);
});

test('a track that cannot be read leaves the steps', () => {
  const broken = { ...best.track, samples: 'nonsense' };
  const race = new Race({ ...best, track: broken }, ghost);
  race.update(status(0.1, 2), NOWHERE);
  expect(race.update(status(5.5, 3), NOWHERE)).toBeCloseTo(1, 6);
});

test.each(ROBOTS.map(({ id }) => id))(
  'in the real drill %s sees its gap grow and shrink without jumps',
  async (robotId) => {
    const options = drillOptions({ modeId: 'ramp-run', robotId, seed: 1 });
    const { drill } = await playDrill(options, rampRunPilot(options, EXPERT));
    const { value, steps, track } = drill!;
    const best = { value: value!, steps: steps!, track: track! };

    const drive = async (pilot: DrillPilot): Promise<{ gaps: number[]; value: number }> => {
      const race = new Race(best, getMode('ramp-run').drill!.ghost);
      const gaps: number[] = [];
      const { drill } = await playDrill(options, pilot, (update) => {
        const gap = race.update(update.status.drill!, update.scene.robots[0]!);
        if (gap !== null) gaps.push(gap);
      });
      return { gaps, value: drill!.value! };
    };

    const same = await drive(rampRunPilot(options, EXPERT));
    expect(same.gaps.length).toBeGreaterThan(100);
    expect(Math.max(...same.gaps.map(Math.abs))).toBeLessThan(0.15);

    const others: [DrillPilot, number][] = [
      [rampRunPilot(options, LEARNER), 0.6],
      // It turns to the other side, and stops again and again while it turns.
      [new Beginner(options, 'right'), 0.6],
      // It drives first and turns at home.
      [new Beginner(options, 'backwards'), 1],
    ];
    for (const [pilot, most] of others) {
      const slower = await drive(pilot);
      expect(slower.gaps.at(-1)).toBeCloseTo(slower.value - value!, 3);
      const jumps = slower.gaps.slice(1).map((gap, i) => Math.abs(gap - slower.gaps[i]!));
      expect(Math.max(...jumps)).toBeLessThan(most);
    }
  },
  120_000,
);
