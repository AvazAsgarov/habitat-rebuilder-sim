import { Matrix4, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import type { CameraMode } from '../progress/types';
import { wrapAngle, type Vec3 } from '../shared/math';
import { Cameraman } from './cameraman';
import { createRig, USUAL_EDGES, type CameraPose, type Subject } from './cameras';
import { orbitOf } from './orbit';
import { project, touchesWall } from './testing';

const DT = 1 / 60;
const ASPECT = 16 / 9;
const MODES: readonly CameraMode[] = ['driver', 'chase', 'top', 'claw'];
const WAYS = MODES.flatMap((from) =>
  MODES.filter((to) => to !== from).map((to) => [from, to] as const),
);

type Place = readonly [x: number, z: number, heading: number];
const subjectAt = ([x, z, heading]: Place): Subject => ({
  team: 'blue',
  robot: [x, 0, z],
  heading,
  tool: [x + 0.3 * Math.cos(heading), 0.2, z - 0.3 * Math.sin(heading)],
  aspect: ASPECT,
  covered: USUAL_EDGES,
});

/** In the Starting Plot: far from the middle of the field, where the camera from above looks. */
const START: Place = [-1.485, 1.485, Math.PI / 2];
/** What a robot does while the camera is on its way. */
const DRIVES: Record<string, (seconds: number) => Subject> = {
  'a robot that stands': () => subjectAt(START),
  'a robot that turns left': (t) => subjectAt([-0.6, 0.6, 3.4 * t]),
  'a robot that turns right': (t) => subjectAt([-0.6, 0.6, 2 - 3.4 * t]),
  'a robot at full speed': (t) => subjectAt([-1.2 + 1.2 * Math.min(t, 2), 0.9, 0]),
};
const DRIVE_NAMES = Object.keys(DRIVES);

const distance = (a: readonly number[], b: readonly number[]): number =>
  Math.hypot(...a.map((value, i) => value - b[i]!));

/** Films a match: `act` is what the player does in that picture. */
function film(
  mode: CameraMode,
  drive: (seconds: number) => Subject,
  act: (man: Cameraman, picture: number) => void,
  { pictures = 180, isCalm = false } = {},
): Shot[] {
  const man = new Cameraman(mode, () => isCalm);
  return Array.from({ length: pictures }, (_, i) => {
    act(man, i);
    const subject = drive(i * DT);
    return { pose: man.update(subject, DT), subject };
  });
}

/** Where the camera changes: after half a second. */
const CHANGE = 30;
const changeTo =
  (mode: CameraMode) =>
  (man: Cameraman, i: number): void => {
    if (i === CHANGE) man.choose(mode);
  };

interface Shot {
  readonly pose: CameraPose;
  readonly subject: Subject;
}

/** Which way the camera looks, and which way is up in the picture. */
function axesOf({ position, target, up }: CameraPose): Vector3[] {
  const camera = new Matrix4().lookAt(
    new Vector3(...position),
    new Vector3(...target),
    new Vector3(...up),
  );
  return [0, 1, 2].map((i) => new Vector3().setFromMatrixColumn(camera, i));
}

/** The largest change from one picture to the next, as a player sees it. */
function largestStep(shots: readonly Shot[]) {
  let [moved, nearer, turned] = [0, 0, 0];
  for (let i = 1; i < shots.length; i++) {
    const [a, b] = [shots[i - 1]!, shots[i]!];
    const [then, now] = [a, b].map(({ pose, subject }) => project(pose, ASPECT, subject.tool));
    moved = Math.max(moved, Math.hypot(now!.x - then!.x, now!.y - then!.y));
    const [far, near] = [a, b].map(({ pose, subject }) => distance(pose.position, subject.tool));
    nearer = Math.max(nearer, Math.abs(Math.log(near! / far!)));
    const old = axesOf(a.pose);
    turned = Math.max(turned, ...axesOf(b.pose).map((axis, k) => axis.angleTo(old[k]!)));
  }
  return { moved, nearer, turned };
}

describe.each(DRIVE_NAMES)('changing the camera with %s', (name) => {
  const drive = DRIVES[name]!;

  it.each(WAYS)('is a calm walk: %s to %s', (from, to) => {
    const { moved, nearer, turned } = largestStep(film(from, drive, changeTo(to)));
    expect(moved).toBeLessThan(0.1);
    expect(nearer).toBeLessThan(0.1);
    // At 60 pictures a second.
    expect(turned).toBeLessThan(0.16);
  });

  it.each(WAYS)('shows the claw all the way: %s to %s', (from, to) => {
    for (const { pose, subject } of film(from, drive, changeTo(to))) {
      const { x, y } = project(pose, ASPECT, subject.tool);
      expect(Math.max(Math.abs(x), Math.abs(y))).toBeLessThan(1);
      expect(touchesWall(pose.position)).toBe(false);
    }
  });

  it.each(WAYS)('ends at the chosen camera: %s to %s', (from, to) => {
    const shots = film(from, drive, changeTo(to));
    const rig = createRig(to);
    let goal: CameraPose | null = null;
    shots.forEach(({ subject }, i) => {
      if (i >= CHANGE) goal = rig.update(subject, DT);
    });
    expect(shots.at(-1)!.pose).toEqual(goal);
  });
});

it.each(DRIVE_NAMES)('never stops dead when the key is pressed again on the way: %s', (name) => {
  for (const [first, second, third] of [
    ['chase', 'top', 'claw'],
    ['top', 'claw', 'driver'],
    ['claw', 'driver', 'chase'],
    ['driver', 'chase', 'top'],
  ] as const) {
    const press = (man: Cameraman, i: number): void => {
      if (i === CHANGE) man.choose(second);
      // In the middle of the way, where the camera is fastest.
      if (i === CHANGE + 24) man.choose(third);
      if (i === CHANGE + 40) man.choose(first);
    };
    const shots = film(first, DRIVES[name]!, press);
    const steps = shots
      .slice(1)
      .map(({ pose }, i) => pose.position.map((value, k) => value - shots[i]!.pose.position[k]!));
    const fastest = Math.max(...steps.map((step) => Math.hypot(...step)));
    for (let i = 1; i < steps.length; i++) {
      expect(distance(steps[i]!, steps[i - 1]!)).toBeLessThan(0.25 * fastest);
    }
    expect(largestStep(shots).moved).toBeLessThan(0.12);
  }
});

it('takes its time for the way, and more for a long one', () => {
  const secondsOf = (from: CameraMode, to: CameraMode): number => {
    const shots = film(from, DRIVES['a robot that stands']!, changeTo(to));
    const last = shots.at(-1)!.pose.position;
    return (shots.findIndex(({ pose }) => distance(pose.position, last) < 1e-3) - CHANGE) * DT;
  };
  for (const [from, to] of WAYS) {
    expect(secondsOf(from, to)).toBeGreaterThan(0.4);
    expect(secondsOf(from, to)).toBeLessThan(1.25);
  }
  expect(secondsOf('top', 'claw')).toBeGreaterThan(secondsOf('chase', 'claw'));
});

it('starts and stops softly', () => {
  const shots = film('top', DRIVES['a robot that stands']!, changeTo('driver'));
  const steps = shots
    .slice(CHANGE)
    .map(({ pose }, i) => distance(pose.position, shots[CHANGE + i - 1]!.pose.position));
  const fastest = Math.max(...steps);
  // Before the change the camera stood still.
  steps.forEach((step, i) => {
    expect(Math.abs(step - (steps[i - 1] ?? 0))).toBeLessThan(0.15 * fastest);
  });
});

it('cuts from one to the next for a player who wants less motion', () => {
  const still = DRIVES['a robot that stands']!;
  const shots = film('driver', still, changeTo('claw'), { isCalm: true });
  expect(shots[CHANGE]!.pose).toEqual(createRig('claw').update(still(0), 0));
});

describe('the camera in the hand', () => {
  /** A drag of a fifth of the picture to the right, in the usual small steps. */
  const drag = (man: Cameraman, i: number): void => {
    if (i >= CHANGE && i < CHANGE + 20) man.turn(0.01, 0);
  };

  it.each(MODES)('goes on from the %s camera, at the same distance', (mode) => {
    for (const name of DRIVE_NAMES) {
      const shots = film(mode, DRIVES[name]!, (man, i) => i === CHANGE && man.turn(0.007, 0));
      const [before, first] = [shots[CHANGE - 1]!, shots[CHANGE]!];
      const own = distance(before.subject.robot, first.subject.robot);
      expect(distance(before.pose.position, first.pose.position)).toBeLessThan(0.05 + 2 * own);
      expect(first.pose.fov).toBe(before.pose.fov);
      // At full speed the claw camera is so near that the robot itself moves this much.
      expect(largestStep(shots).moved).toBeLessThan(0.12);
      const sizes = shots.slice(CHANGE).map(({ pose }) => orbitOf(pose).distance);
      // In the corner the wall lifts the camera a little.
      const isInCorner = name === 'a robot that stands';
      expect(Math.max(...sizes) / Math.min(...sizes)).toBeLessThan(isInCorner ? 1.1 : 1.01);
    }
  });

  /** What the player wants to see from another side. */
  const centreOf = (mode: CameraMode, { robot, tool }: Subject): Vec3 =>
    mode === 'claw' ? tool : [robot[0], 0.16, robot[2]];

  it.each(MODES)('brings what it is about into the middle, coming from the %s camera', (mode) => {
    const { pose, subject } = film(mode, DRIVES['a robot that stands']!, drag).at(-1)!;
    const { x, y } = project(pose, ASPECT, centreOf(mode, subject));
    expect(Math.hypot(x, y)).toBeLessThan(0.02);
  });

  it('turns the way the hand goes', () => {
    const still = (): Subject => subjectAt([0, 0, 0]);
    const seen = (act: typeof drag) => orbitOf(film('chase', still, act).at(-1)!.pose);
    const before = seen(() => {});
    // To the right: the near side of the robot goes right, so the camera goes left.
    expect(wrapAngle(seen(drag).azimuth - before.azimuth)).toBeCloseTo(-0.2 * Math.PI * 1.1, 2);
    const higher = seen((man, i) => i === CHANGE && man.turn(0, 0.1));
    expect(higher.elevation - before.elevation).toBeGreaterThan(0.2);
  });

  it('comes nearer with a factor below 1 and stops at its limits', () => {
    const still = (): Subject => subjectAt([0, 0, 0]);
    const seen = (factor: number, times: number): number => {
      const zoom = (man: Cameraman, i: number): void => {
        if (i >= CHANGE && i < CHANGE + times) man.zoom(factor);
      };
      return orbitOf(film('chase', still, zoom).at(-1)!.pose).distance;
    };
    const before = seen(1, 1);
    expect(seen(0.8, 1) / before).toBeCloseTo(0.8, 2);
    expect(seen(1.25, 1) / before).toBeCloseTo(1.25, 2);
    expect(seen(0.8, 40)).toBeCloseTo(0.45, 2);
    expect(seen(1.25, 40)).toBeCloseTo(4.5, 2);
  });

  it('comes very near to the claw', () => {
    const still = (): Subject => subjectAt([0, 0, 0]);
    const shots = film('claw', still, (man, i) => i === CHANGE && man.zoom(0.1));
    const { pose, subject } = shots.at(-1)!;
    expect(distance(pose.position, subject.tool)).toBeCloseTo(0.2, 2);
  });

  it('goes from the horizon to right above, and no farther', () => {
    const still = (): Subject => subjectAt([0, 0, 0]);
    const seen = (down: number): number => {
      const act = (man: Cameraman, i: number): void => {
        if (i === CHANGE) man.turn(0, down);
      };
      return orbitOf(film('chase', still, act).at(-1)!.pose).elevation;
    };
    expect(seen(3)).toBeCloseTo((88 / 180) * Math.PI, 3);
    expect(seen(-3)).toBeCloseTo((3 / 180) * Math.PI, 3);
  });

  it('takes over from a camera on its way', () => {
    const still = DRIVES['a robot that stands']!;
    const shots = film('top', still, (man, i) => {
      if (i === CHANGE) man.choose('claw');
      if (i === CHANGE + 24) man.turn(0, 0);
    });
    const taken = shots[CHANGE + 24]!.pose;
    expect(distance(taken.position, shots[CHANGE + 23]!.pose.position)).toBeLessThan(0.05);
    // It stays where the player took it, and does not go on to the claw.
    const [then, last] = [orbitOf(taken).distance, orbitOf(shots.at(-1)!.pose).distance];
    expect(last / then).toBeCloseTo(1, 1);
  });

  it('has the robot in the middle at once for a player who wants less motion', () => {
    const still = DRIVES['a robot that stands']!;
    const act = (man: Cameraman, i: number): void => {
      if (i === CHANGE) man.turn(0, 0);
    };
    const { pose, subject } = film('driver', still, act, { isCalm: true })[CHANGE]!;
    const { x, y } = project(pose, ASPECT, centreOf('driver', subject));
    expect(Math.hypot(x, y)).toBeLessThan(1e-6);
  });

  it('answers at once after it was pushed against a limit', () => {
    const still = (): Subject => subjectAt([0, 0, 0]);
    const shots = film('chase', still, (man, i) => {
      if (i === CHANGE) for (let push = 0; push < 40; push++) man.zoom(0.8);
      if (i === 120) man.zoom(1.25);
    });
    expect(orbitOf(shots.at(-1)!.pose).distance).toBeCloseTo(0.45 * 1.25, 2);
  });

  it('never loses a fast robot, also from as near as it goes', () => {
    // Up to full speed at once, across the field and back.
    const race = (t: number): Subject => {
      const lap = (1.3 * t) % 4.8;
      return subjectAt([lap < 2.4 ? lap - 1.2 : 3.6 - lap, 0, lap < 2.4 ? 0 : Math.PI]);
    };
    for (const mode of MODES) {
      const near = (man: Cameraman, i: number): void => {
        if (i >= CHANGE && i < CHANGE + 40) man.zoom(0.9);
      };
      for (const { pose, subject } of film(mode, race, near, { pictures: 500 }).slice(120)) {
        const { x, y } = project(pose, ASPECT, centreOf(mode, subject));
        expect(Math.max(Math.abs(x), Math.abs(y))).toBeLessThan(0.4);
      }
    }
  });

  it('hangs a little behind a robot that starts, and catches up when it stops', () => {
    const start = (t: number): Subject =>
      subjectAt([Math.min(Math.max(t - 1, 0) * 1.2, 1.2) - 0.6, 0, 0]);
    const touch = (man: Cameraman, i: number): void => {
      if (i === CHANGE) man.turn(0.007, 0);
    };
    const aside = film('driver', start, touch).map(({ pose, subject }) =>
      distance([pose.target[0], pose.target[2]], [subject.robot[0], subject.robot[2]]),
    );
    // One second later the drive begins, and it lasts one second.
    expect(aside[115]!).toBeGreaterThan(0.1);
    expect(aside[115]!).toBeLessThan(0.3);
    expect(aside.at(-1)!).toBeLessThan(0.01);
  });

  it('waits for the first picture of a match', () => {
    const man = new Cameraman('chase', () => false);
    man.turn(0.3, 0);
    expect(man.isFree).toBe(false);
  });

  it('goes round along the wall and back without going through it or the mat', () => {
    const places: Place[] = [START, [1.45, -1.45, 0], [0.2, 1.48, 3], [-1.48, 0.1, 1.6]];
    let ways = 0;
    for (const mode of MODES) {
      for (const place of places) {
        for (const factor of [0.5, 1, 1.6]) {
          for (const down of [-0.4, -0.12, 0]) {
            // Part of the way round or all of it, then the chosen camera again.
            const end = CHANGE + 10 + 7 * (ways++ % 14);
            const act = (man: Cameraman, i: number): void => {
              if (i === CHANGE) man.zoom(factor);
              if (i === CHANGE) man.turn(0, down);
              if (i > CHANGE && i < end) man.turn(0.02, 0);
              if (i === end) man.letGo();
            };
            const shots = film(mode, () => subjectAt(place), act, { pictures: 220 });
            expect(shots.filter(({ pose }) => touchesWall(pose.position))).toEqual([]);
            expect(Math.min(...shots.map(({ pose }) => pose.position[1]))).toBeGreaterThan(0.025);
            // A quick hand, but no jump: each step is small beside the distance.
            const steps = shots.slice(1).map(({ pose }, i) => {
              const step = distance(pose.position, shots[i]!.pose.position);
              return step / distance(pose.position, pose.target);
            });
            expect(Math.max(...steps)).toBeLessThan(0.25);
          }
        }
      }
    }
  });

  it.each([
    ['driver', [0.31, 0.29, 4.57], 0.62, -0.44, 24],
    ['chase', [-0.03, -1.1, 3.71], 0.9, -0.21, 60],
  ] as const)('climbs over the wall on its way back to %s', (mode, place, factor, down, turns) => {
    const act = (man: Cameraman, i: number): void => {
      if (i === CHANGE) man.zoom(factor);
      if (i === CHANGE) man.turn(0, down);
      if (i > CHANGE && i < CHANGE + turns) man.turn(0.02, 0);
      if (i === CHANGE + turns + 30) man.letGo();
    };
    const shots = film(mode, () => subjectAt([...place]), act, { pictures: 230 });
    expect(shots.filter(({ pose }) => touchesWall(pose.position))).toEqual([]);
  });

  it('turns with the robot only if the camera before it did', () => {
    const turned = (mode: CameraMode): number => {
      const act = (man: Cameraman, i: number): void => {
        if (i === CHANGE) man.turn(0.007, 0);
      };
      // It turns by 90 degrees after the player has taken the camera.
      const shots = film(
        mode,
        (t) => subjectAt([0, 0, Math.min(Math.max(t - 1, 0) * 2, Math.PI / 2)]),
        act,
        { pictures: 240 },
      );
      const [before, after] = [shots[59]!, shots.at(-1)!].map(({ pose }) => orbitOf(pose).azimuth);
      return wrapAngle(after! - before!);
    };
    expect(turned('chase')).toBeCloseTo(Math.PI / 2, 1);
    expect(turned('claw')).toBeCloseTo(Math.PI / 2, 1);
    expect(turned('driver')).toBeCloseTo(0, 1);
    expect(turned('top')).toBeCloseTo(0, 1);
  });

  it('gives the camera back once, and walks there', () => {
    const answers: boolean[] = [];
    const still = DRIVES['a robot that stands']!;
    const shots = film(
      'driver',
      still,
      (man, i) => {
        drag(man, i);
        if (i === 100) {
          expect(man.isFree).toBe(true);
          answers.push(man.letGo(), man.letGo());
          expect(man.isFree).toBe(false);
        }
      },
      { pictures: 240 },
    );
    expect(answers).toEqual([true, false]);
    expect(largestStep(shots).moved).toBeLessThan(0.1);
    expect(shots.at(-1)!.pose.position).toEqual(shots[CHANGE - 1]!.pose.position);
  });

  it('is put down for the next match', () => {
    const man = new Cameraman('chase', () => false);
    const still = DRIVES['a robot that stands']!;
    man.update(still(0), DT);
    man.turn(0.3, 0.1);
    man.update(still(0), DT);
    man.begin();
    expect(man.isFree).toBe(false);
    expect(man.update(still(0), DT)).toEqual(createRig('chase').update(still(0), DT));
  });
});
