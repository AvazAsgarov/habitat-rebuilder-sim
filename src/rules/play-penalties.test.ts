/** Penalties during play: P-CROSS, P-TOUCH, P-CARRY, P-FIELD, P-HIT. */
import { describe, expect, test } from 'vitest';
import type { Vec3 } from '../shared/math';
import { inches } from '../spec/units';
import { Referee } from './index';
import { play, rulesOf } from './testing/play';
import { ROBOT_HALF, scene } from './testing/scene';

const referee = () => new Referee({ treeValue: 140 });
const HALF_IN = ROBOT_HALF[0] / inches(1);

describe('P-CROSS', () => {
  /** The right edge of the robot, in inches past the line between the two tapes. */
  const past = (gap: number) => scene().robot('blue', 70.5 - HALF_IN + gap, 50);

  test('any part of the drivetrain past the middle line costs 50', () => {
    const events = play(referee(), [0.1, past(-5)], [0.5, past(0.1)]);
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({ rule: 'P-CROSS', team: 'blue', points: -50 });
    expect(events[0]!.time).toBeCloseTo(13 / 120, 6);
  });

  test('covering the own tape up to the middle line is allowed', () => {
    expect(play(referee(), [1, past(-0.1)], [1, past(0.03)])).toEqual([]);
  });

  test('it counts again only after the whole drivetrain has left', () => {
    const across = past(4);
    const halfBack = past(0.5);
    const back = past(-1);
    expect(play(referee(), [1, across], [1, halfBack], [1, across])).toHaveLength(1);
    expect(play(referee(), [1, across], [0.1, back], [1, across])).toHaveLength(2);
  });

  test('trembling on the line counts once, also when it is just left for a moment', () => {
    const trembling = (back: number) =>
      play(referee(), [0.1, past(0.05)], [0.1, past(back)], [0.1, past(0.05)]);
    expect(trembling(0.03)).toHaveLength(1);
    // 0.7 in are 18 mm, 0.9 in are 23 mm.
    expect(trembling(-0.7)).toHaveLength(1);
    expect(trembling(-0.9)).toHaveLength(2);
  });

  test("the nursery is shared, the opponent's side lane is not", () => {
    const at = (x: number) => scene().robot('blue', x, 110);
    expect(play(referee(), [1, at(70)], [1, at(100.5 - HALF_IN - 0.1)])).toEqual([]);
    expect(play(referee(), [1, at(100.5 - HALF_IN + 0.1)])).toHaveLength(1);
  });

  test('a turned robot is judged by its real outline', () => {
    // Standing diagonally before the corner of the red side, where a bounding box would cross.
    const before = (gap: number) => scene().robot('blue', 70.5 - gap, 81 + gap, { heading: 45 });
    expect(play(referee(), [0.1, before(6)])).toEqual([]);
    expect(rulesOf(play(referee(), [0.1, before(5)]))).toEqual(['P-CROSS']);
  });

  test('red is charged for entering the blue side', () => {
    const red = scene().robot('red', 60, 50);
    expect(play(referee(), [0.1, red])).toMatchObject([{ team: 'red', rule: 'P-CROSS' }]);
  });

  describe('a robot that the other one moves across', () => {
    /** Red stands left of blue and drives right. Blue is `gap` inches past the line. */
    const blueAt = (
      gap: number,
      { touching = true, speed = 0.3, forward = 0, lane = false, red = 1 } = {},
    ) => {
      const x = (lane ? 100.5 : 70.5) - HALF_IN + gap;
      const y = lane ? 110 : 50;
      const built = scene()
        .robot('blue', x, y, { heading: 0, velocity: [speed, 0, 0], drive: { forward } })
        .robot('red', x - 2 * HALF_IN, y, { heading: 0, drive: { forward: red } });
      return touching ? built.touch('robot:red:drivetrain', 'robot:blue:drivetrain') : built;
    };
    const crossings = (...parts: Parameters<typeof play>[1][]) =>
      play(referee(), ...parts).filter((event) => event.team === 'blue');
    const alone = { touching: false };
    const parked = { touching: false, speed: 0 };

    test('is not charged while it is moved, neither parked nor against its drive', () => {
      for (const lane of [false, true]) {
        for (const forward of [0, -1]) {
          const push = { lane, forward };
          expect(crossings([0.1, blueAt(-1, push)], [9, blueAt(3, push)])).toEqual([]);
        }
      }
    });

    test('is not charged while the two are hooked into each other afterwards', () => {
      const hooked = blueAt(2, { speed: 0, red: 0 });
      expect(crossings([0.1, blueAt(-1)], [9, hooked])).toEqual([]);
    });

    test('may roll over the line a moment later, but not long after', () => {
      const push = [0.1, blueAt(-1)] as const;
      expect(crossings(push, [0.45, blueAt(-0.1, alone)], [1, blueAt(1, parked)])).toEqual([]);
      const late = crossings(push, [0.55, blueAt(-0.1, alone)], [1, blueAt(1, parked)]);
      expect(late).toHaveLength(1);
    });

    test('has two seconds to drive back', () => {
      const push = [0.1, blueAt(3)] as const;
      const back = { touching: false, speed: -0.3, forward: -1 };
      const out = crossings(push, [1.9, blueAt(1, back)], [1, blueAt(-1, back)]);
      expect(out).toEqual([]);
      const stays = crossings(push, [2.2, blueAt(3, parked)], [9, blueAt(3, parked)]);
      expect(stays).toHaveLength(1);
      expect(stays[0]!.time).toBeCloseTo(2.1, 1);
    });

    test('is charged at once when it drives on instead', () => {
      const on = { touching: false, forward: 1 };
      const events = crossings([0.1, blueAt(1)], [0.1, blueAt(2, on)], [1, blueAt(4, on)]);
      expect(events).toHaveLength(1);
      expect(events[0]!.time).toBeCloseTo(0.2, 1);
      // Also when the other robot still touches it: its own drive moves it now.
      const touched = { forward: 1 };
      const driving = [
        [0.1, blueAt(2, touched)],
        [1, blueAt(4.5, touched)],
      ] as const;
      expect(crossings([0.1, blueAt(1)], ...driving)).toHaveLength(1);
      // A second crossing after the excused one is a crossing like any other.
      const again = crossings([0.1, blueAt(1)], [1, blueAt(-3, alone)], [1, blueAt(1, on)]);
      expect(again).toHaveLength(1);
    });

    test('may turn on the spot to get home, which swings its middle deeper', () => {
      // The front axle stays where it is; the middle of the robot goes round it, 14 cm away.
      const turning = (heading: number, driveOn = 0) => {
        const angle = (heading * Math.PI) / 180;
        const x = 70.5 - 5 - (Math.cos(angle) * 0.1365 - driveOn) / inches(1);
        return scene().robot('blue', x, 50, { heading, drive: { turn: 1 } });
      };
      const shoved = turning(80)
        .robot('blue', 70.5 - 5 - (Math.cos(1.4) * 0.1365) / inches(1), 50, {
          heading: 80,
          velocity: [0.3, 0, 0],
        })
        .robot('red', 45, 50, { heading: 0, drive: { forward: 1 } })
        .touch('robot:red:drivetrain', 'robot:blue:drivetrain');
      const turn = (driveOn: number) =>
        crossings(
          [0.1, shoved],
          ...[110, 140, 170, 180].map((heading) => [0.2, turning(heading, driveOn)] as const),
        );
      expect(turn(0)).toEqual([]);
      expect(turn(0.03)).toEqual([]);
      expect(turn(0.09)).toHaveLength(1);
    });

    test('the same holds for red, whose way across goes to the left', () => {
      const redAt = (gap: number, touching: boolean, forward: number) => {
        const x = 70.5 + HALF_IN - gap;
        const built = scene()
          .robot('red', x, 50, { heading: 180, velocity: [-0.3, 0, 0], drive: { forward } })
          .robot('blue', x + 2 * HALF_IN, 50, { heading: 180, drive: { forward: 1 } });
        return touching ? built.touch('robot:red:drivetrain', 'robot:blue:drivetrain') : built;
      };
      const push = [0.1, redAt(1, true, 0)] as const;
      const after = (gap: number, forward: number) =>
        play(
          referee(),
          push,
          [0.1, redAt(1 + Math.sign(forward) * 0.4, false, forward)],
          [0.5, redAt(gap, false, forward)],
        ).filter((event) => event.team === 'red');
      expect(after(4, 1)).toHaveLength(1);
      expect(after(0.5, -1)).toEqual([]);
    });

    test('pays like anyone else when it drives across itself', () => {
      for (const touching of [true, false]) {
        const own = { touching, forward: 1 };
        expect(crossings([0.1, blueAt(-1, own)], [1, blueAt(1, own)])).toHaveLength(1);
      }
      // A robot that touches it but does not drive moves nobody.
      const beside = { red: 0, forward: 0 };
      expect(crossings([0.1, blueAt(-1, beside)], [1, blueAt(1, beside)])).toHaveLength(1);
    });
  });

  test('being carried by hand is not driving across', () => {
    const lifted = scene().robot('blue', 71, 50, { rescueIn: 4 });
    expect(rulesOf(play(referee(), [1, lifted]))).toEqual(['P-TOUCH']);
  });
});

describe('P-TOUCH', () => {
  const driving = scene().robot('blue', 30, 76);
  const rescued = scene().robot('blue', 30, 76, { rescueIn: 5 });

  test('each rescue costs 50 once', () => {
    expect(rulesOf(play(referee(), [1, driving], [5, rescued], [1, driving]))).toEqual(['P-TOUCH']);
    const twice = play(referee(), [1, driving], [5, rescued], [0.1, driving], [5, rescued]);
    expect(rulesOf(twice)).toEqual(['P-TOUCH', 'P-TOUCH']);
  });

  test('inside the own Starting Plot touching is free', () => {
    const home = scene().robot('blue', 12, 129, { rescueIn: 5 });
    expect(play(referee(), [1, home])).toEqual([]);
  });

  test('pressed into the perimeter by a hair is still inside the plot', () => {
    const cornered = scene().robot('blue', HALF_IN - 0.05, 141 - HALF_IN + 0.05, { rescueIn: 5 });
    expect(play(referee(), [1, cornered])).toEqual([]);
  });

  test('one wheel outside the plot is outside', () => {
    const nearly = scene().robot('blue', 24 - HALF_IN + 0.2, 129, { rescueIn: 5 });
    expect(rulesOf(play(referee(), [1, nearly]))).toEqual(['P-TOUCH']);
  });

  test("the opponent's plot is not free", () => {
    const visitor = scene().robot('blue', 129, 129, { rescueIn: 5 });
    expect(rulesOf(play(referee(), [1, visitor]))).toEqual(['P-TOUCH']);
  });
});

describe('P-CARRY', () => {
  /** A stack in the claw: the first block touches the claw, the others rest on it. */
  const carrying = (count: number) => {
    const built = scene().robot('blue', 70, 100).block(0).inClaw('blue', 70, 90);
    for (let id = 1; id < count; id++) built.block(id).on(id - 1);
    return built;
  };

  test('four pieces for a quarter of a second cost 300', () => {
    const events = play(referee(), [1, carrying(4)]);
    expect(events).toMatchObject([{ rule: 'P-CARRY', points: -300, pieces: [0, 1, 2, 3] }]);
    expect(events[0]!.time).toBeCloseTo(0.25, 1);
  });

  test('three pieces, or four for a moment, cost nothing', () => {
    expect(play(referee(), [2, carrying(3)])).toEqual([]);
    expect(play(referee(), [0.2, carrying(4)], [1, carrying(3)])).toEqual([]);
    const twice = [0.2, carrying(4)] as const;
    expect(play(referee(), twice, [0.1, carrying(3)], twice)).toEqual([]);
  });

  test('it counts again after the number has dropped to three', () => {
    expect(play(referee(), [1, carrying(5)], [1, carrying(4)])).toHaveLength(1);
    expect(play(referee(), [1, carrying(4)], [0.5, carrying(3)], [1, carrying(4)])).toHaveLength(2);
  });

  test('a rattling piece does not count again and again', () => {
    const flicker = play(referee(), [1, carrying(4)], [0.02, carrying(3)], [1, carrying(4)]);
    expect(flicker).toHaveLength(1);
  });

  test('scraping over something does not make it a new occurrence, letting go does', () => {
    const scraping = carrying(4).touch('piece:0', 'bumper');
    const wall = carrying(4).touch('piece:0', 'container:blue:1:wall');
    expect(play(referee(), [1, carrying(4)], [1, scraping], [1, carrying(4)])).toHaveLength(1);
    expect(play(referee(), [1, carrying(4)], [1, wall], [1, carrying(4)])).toHaveLength(1);
    const setDown = scene().robot('blue', 70, 100).block(0).onMat(70, 90);
    for (let id = 1; id < 4; id++) setDown.block(id).on(id - 1);
    expect(play(referee(), [1, carrying(4)], [1, setDown], [1, carrying(4)])).toHaveLength(2);
  });

  test('pieces that ride on the deck count like those in the claw', () => {
    const tray = carrying(3).block(8).onDeck('blue', 70, 101);
    expect(rulesOf(play(referee(), [1, carrying(2).block(8).onDeck('blue', 70, 101)]))).toEqual([]);
    expect(rulesOf(play(referee(), [1, tray]))).toEqual(['P-CARRY']);
  });
});

describe('P-FIELD', () => {
  const strewn = (count: number) => {
    const built = scene().robot('blue', 70, 100);
    for (let id = 0; id < count; id++) built.block(id).onMat(10 + 6 * id, 50);
    return built;
  };

  test('the fourth loose piece costs 300 after a quarter of a second', () => {
    const events = play(referee(), [1, strewn(3)], [1, strewn(4)]);
    expect(events).toMatchObject([{ rule: 'P-FIELD', points: -300, pieces: [0, 1, 2, 3] }]);
    expect(events[0]!.time).toBeCloseTo(1.25, 1);
  });

  test('it points at the piece that was one too many', () => {
    const three = scene().robot('blue', 70, 100);
    for (const id of [0, 1, 3]) three.block(id).onMat(10 + 6 * id, 50);
    expect(play(referee(), [1, three], [1, strewn(4)])[0]!.at).toEqual(strewn(4).piece(2).position);
  });

  test('three loose pieces, or a fourth for a moment, cost nothing', () => {
    expect(play(referee(), [3, strewn(3)])).toEqual([]);
    expect(play(referee(), [1, strewn(3)], [0.2, strewn(4)], [1, strewn(3)])).toEqual([]);
  });

  test('it counts again after the number has dropped to three', () => {
    expect(play(referee(), [1, strewn(4)], [1, strewn(6)])).toHaveLength(1);
    expect(play(referee(), [1, strewn(4)], [0.5, strewn(3)], [1, strewn(4)])).toHaveLength(2);
  });

  test('pieces in the nursery and on the other side do not count', () => {
    const elsewhere = strewn(3).block(8).onMat(60, 100).block(9).onMat(90, 50);
    expect(play(referee(), [1, elsewhere])).toEqual([]);
    expect(referee().loosePieces(elsewhere.state(), 'blue')).toEqual([0, 1, 2]);
    expect(referee().loosePieces(elsewhere.state(), 'red')).toEqual([9]);
  });

  test('a team without a robot is not charged', () => {
    const pushed = scene().robot('blue', 60, 100);
    for (let id = 0; id < 5; id++) pushed.block(id).onMat(90 + 6 * id, 50);
    expect(play(referee(), [1, pushed])).toEqual([]);
  });
});

describe('P-HIT', () => {
  /** A robot orders what it does, unless the test says otherwise. */
  const driving = (speed: number, forward = Math.sign(speed)) => ({ forward });
  /** Blue on the left, red on the right, driving towards each other with these speeds. */
  const meeting = (
    blue: number,
    red: number,
    touching = false,
    orders: { blue?: number; red?: number } = {},
  ) => {
    const right = (speed: number): Vec3 => [speed, 0, 0];
    const built = scene()
      .robot('blue', 60, 110, {
        heading: 0,
        velocity: right(blue),
        drive: driving(blue, orders.blue),
      })
      .robot('red', 80, 110, {
        heading: 180,
        velocity: right(-red),
        drive: driving(red, orders.red),
      });
    return touching ? built.touch('robot:blue:drivetrain', 'robot:red:mechanism') : built;
  };
  const hit = (blue: number, red: number) =>
    play(referee(), [0.1, meeting(blue, red)], [0.1, meeting(0, 0, true)]);

  test('the robot that brings the speed is charged', () => {
    expect(hit(0.5, 0)).toMatchObject([{ rule: 'P-HIT', team: 'blue', points: -100 }]);
    expect(hit(0.1, 0.6)).toMatchObject([{ team: 'red' }]);
    expect(hit(0.6, -0.2)).toMatchObject([{ team: 'blue' }]);
  });

  test('both are charged when they bring about the same', () => {
    expect(hit(0.4, 0.4).map((event) => event.team)).toEqual(['blue', 'red']);
    expect(hit(0.4, 0.35).map((event) => event.team)).toEqual(['blue', 'red']);
    expect(hit(0.4, 0.3).map((event) => event.team)).toEqual(['blue']);
  });

  test('a gentle touch and a near miss cost nothing', () => {
    expect(hit(0.14, 0)).toEqual([]);
    expect(hit(0.08, 0.08)).toHaveLength(2);
    expect(play(referee(), [1, meeting(1, 1)])).toEqual([]);
  });

  test('the speed just before the touch counts: the crash brakes both before it shows', () => {
    const slowed = play(
      referee(),
      [0.2, meeting(0.5, 0)],
      [0.05, meeting(0.05, 0)],
      [0.1, meeting(0, 0, true)],
    );
    expect(rulesOf(slowed)).toEqual(['P-HIT']);
    const braked = play(
      referee(),
      [0.2, meeting(0.5, 0)],
      [0.15, meeting(0.05, 0)],
      [0.1, meeting(0, 0, true)],
    );
    expect(braked).toEqual([]);
  });

  describe('pushing', () => {
    /** Blue moves red to the right for some seconds, at 0.1 m/s. Red orders `red`. */
    const push = (seconds: number, red = 0) =>
      [seconds, meeting(0.1, -0.1, true, { red })] as const;
    const apart = (seconds: number) => [seconds, meeting(0, 0)] as const;
    const teams = (...parts: Parameters<typeof play>[1][]) =>
      play(referee(), ...parts).map((event) => event.team);

    test('moving a parked robot, or one that drives against it, by 5 cm is a hit', () => {
      for (const red of [0, 1]) {
        expect(teams(push(0.4, red))).toEqual([]);
        expect(teams(push(0.6, red))).toEqual(['blue']);
      }
    });

    test('pulling it along is the same', () => {
      const pull = meeting(-0.1, 0.1, true, { red: 0 });
      expect(teams([0.4, pull])).toEqual([]);
      expect(teams([0.6, pull])).toEqual(['blue']);
    });

    test('one long push counts once, the next one after a clear pause', () => {
      expect(teams(push(20))).toEqual(['blue']);
      expect(teams(push(1), apart(0.8), push(1))).toEqual(['blue']);
      expect(teams(push(1), apart(1.1), push(1))).toEqual(['blue', 'blue']);
    });

    test('small shoves add up only within one encounter', () => {
      expect(teams(push(0.3), apart(0.5), push(0.3))).toEqual(['blue']);
      expect(teams(push(0.3), apart(1.1), push(0.3))).toEqual([]);
    });

    test('two robots that drive along together cost nothing', () => {
      const along = meeting(0.5, -0.5, true);
      expect(teams([5, along])).toEqual([]);
      // Side by side and turned a little towards each other, they press sideways all the time.
      const abreast = scene();
      for (const [team, x, heading] of [
        ['blue', 50, 86],
        ['red', 66, 94],
      ] as const) {
        abreast.robot(team, x, 110, { heading, velocity: [0, 0, -0.5], drive: { forward: 0.4 } });
      }
      abreast.touch('robot:blue:drivetrain', 'robot:red:drivetrain');
      expect(teams([5, abreast])).toEqual([]);
    });

    test('a robot that rolls on, brakes or turns by itself is not pushed', () => {
      const drives = [0.1, meeting(0.5, -0.5, true)] as const;
      const rolls = meeting(0.5, -0.5, true, { red: 0 });
      expect(teams(drives, [0.45, rolls])).toEqual([]);
      expect(teams(drives, [0.7, rolls])).toEqual(['blue']);
      const turns = (yawRate: number, turn: number) =>
        meeting(0.5, 0, true).robot('red', 80, 110, {
          heading: 90,
          velocity: [0.3, 0, 0],
          yawRate,
          drive: { turn },
        });
      expect(teams([1, turns(2, 1)])).toEqual([]);
      expect(teams([1, turns(-2, -1)])).toEqual([]);
      // Too slow a turn for that much movement, or a turn that it did not order.
      expect(teams([1, turns(0.7, 1)])).toEqual(['blue']);
      expect(teams([1, turns(2, 0)])).toEqual(['blue']);
      expect(teams([1, turns(2, -1)])).toEqual(['blue']);
    });

    test('tapping the key does not make a push the fault of the pushed robot', () => {
      /** Red is moved to the right, the way it looks. It taps its key for one step in 40. */
      const shoved = (speed: number, forward: number) =>
        meeting(speed, -speed, true, { red: 0 }).robot('red', 80, 110, {
          heading: 0,
          velocity: [speed, 0, 0],
          drive: { forward },
        });
      const tapping = (forward: number, speed: number) =>
        Array.from({ length: 4 }, () => [
          [1 / 120, shoved(speed, forward)] as const,
          [39 / 120, shoved(speed, 0)] as const,
        ]).flat();
      for (const forward of [0.05, 1, -0.05]) {
        expect(teams(...tapping(forward, 0.5))).toEqual(['blue']);
      }
      // A robot that drives as fast as its key asks for is not pushed, one that is made faster is.
      expect(teams([2, shoved(0.42, 0.3)])).toEqual([]);
      expect(teams([2, shoved(1.2, 0.3)])).toEqual(['blue']);
    });

    test('tapping the key does not hide the push either', () => {
      const tapping = (steps: number) =>
        Array.from({ length: Math.ceil(120 / steps) }, () => [
          [1 / 120, meeting(0.1, -0.1, true, { blue: 1, red: 0 })] as const,
          [(steps - 1) / 120, meeting(0.1, -0.1, true, { blue: 0, red: 0 })] as const,
        ]).flat();
      expect(teams(...tapping(8))).toEqual(['blue']);
      expect(teams(...tapping(40))).toEqual(['blue']);
      // Long after the last key press nobody does any work.
      const once = [1 / 120, meeting(0, 0, true, { blue: 1 })] as const;
      const idle = [0.55, meeting(0, 0, true)] as const;
      expect(teams(once, idle, [2, meeting(0.1, -0.1, true, { blue: 0, red: 0 })])).toEqual([]);
    });

    test('driving against a robot that does not move, or only trembles, is not pushing', () => {
      expect(teams([9, meeting(0, 0, true, { blue: 1 })])).toEqual([]);
      const tremble = [push(0.1), [0.1, meeting(-0.1, 0.1, true, { blue: 1, red: 0 })]] as const;
      expect(teams(...Array.from({ length: 40 }, () => tremble).flat())).toEqual([]);
    });

    test('a robot whose drive does nothing never pays', () => {
      const still = { blue: 0, red: 0 };
      expect(teams([5, meeting(0.3, -0.3, true, still)])).toEqual([]);
      // It is shoved against the other one: that is not its hit.
      const shoved = [0.1, meeting(0.1, 0.5, false, { red: 0 })] as const;
      expect(teams(shoved, [0.1, meeting(0, 0, true)])).toEqual([]);
    });

    test('whoever is hit first can still be charged for pushing back', () => {
      const back = meeting(-0.2, 0.2, true, { blue: 0 });
      expect(teams([0.1, meeting(0.5, 0)], [0.1, meeting(0, 0, true)], [1, back])).toEqual([
        'blue',
        'red',
      ]);
    });
  });

  test('a rebound is not a second crash', () => {
    const events = play(
      referee(),
      [0.1, meeting(0.6, 0.3)],
      [0.05, meeting(0, 0, true)],
      [0.1, meeting(0.2, 0.3)],
      [0.1, meeting(0, 0, true)],
    );
    expect(events.map((event) => event.team)).toEqual(['blue']);
  });

  test('a claw that swings into the other robot hits it, though its middle stands still', () => {
    // Blue looks at the drivers and turns left, so that its claw comes round towards red.
    const spinning = (yawRate: number, touching: boolean) => {
      const built = scene()
        .robot('blue', 60, 110, { heading: -90, yawRate, drive: { turn: Math.sign(yawRate) } })
        .robot('red', 78, 98, { heading: 0 });
      return touching ? built.touch('robot:blue:mechanism', 'robot:red:drivetrain') : built;
    };
    const swing = (yawRate: number) =>
      play(referee(), [0.1, spinning(yawRate, false)], [0.1, spinning(0, true)]);
    expect(swing(2)).toMatchObject([{ rule: 'P-HIT', team: 'blue' }]);
    expect(swing(0.2)).toEqual([]);
    expect(swing(-2)).toEqual([]);
  });

  test('driving the same way is not closing in', () => {
    expect(hit(0.5, -0.4)).toEqual([]);
  });

  test('it counts again after one second without contact', () => {
    const bumped = meeting(0.5, 0, true);
    const apart = meeting(0.5, 0);
    expect(play(referee(), [0.1, apart], [3, bumped])).toHaveLength(1);
    const soon = play(referee(), [0.1, apart], [0.1, bumped], [0.9, apart], [0.1, bumped]);
    expect(soon).toHaveLength(1);
    const later = play(referee(), [0.1, apart], [0.1, bumped], [1.1, apart], [0.1, bumped]);
    expect(later).toHaveLength(2);
  });

  test('asking for a rescue while still rolling does not help', () => {
    const rescued = (speed: number, touching: boolean, rescueIn: number | null = 3) => {
      const drive = { forward: rescueIn === null ? 1 : 0 };
      const built = scene()
        .robot('blue', 60, 110, { heading: 0, velocity: [speed, 0, 0], rescueIn, drive })
        .robot('red', 80, 110, { heading: 180 });
      return touching ? built.touch('robot:red:drivetrain', 'robot:blue:drivetrain') : built;
    };
    const rolling = play(
      referee(),
      [0.1, rescued(1, false, null)],
      [0.1, rescued(1, false)],
      [0.1, rescued(0, true)],
    );
    expect(rulesOf(rolling)).toEqual(['P-TOUCH', 'P-HIT']);
    // Hands put a robot down gently, also right beside the other one.
    const putDown = play(referee(), [0.1, rescued(0, false)], [0.1, rescued(0, true)]);
    expect(rulesOf(putDown)).toEqual(['P-TOUCH']);
  });
});
