/** Penalties during play: P-CROSS, P-TOUCH, P-CARRY, P-FIELD, P-HIT. */
import { describe, expect, test } from 'vitest';
import { getRobot } from '../robots';
import { turnsAbout } from '../robots/placing';
import type { Vec3 } from '../shared/math';
import { PLAN } from '../spec/field';
import { inches } from '../spec/units';
import { mightDisqualify, Referee } from './index';
import { FREE_TO_LEAVE, HIT_PAUSE, HIT_ROOM } from './limits';
import { play, rulesOf } from './testing/play';
import { DRIVES, ROBOT_HALF, scene } from './testing/scene';

const referee = () => new Referee({ treeValue: 140 });
const HALF_IN = ROBOT_HALF[0] / inches(1);

describe('P-CROSS', () => {
  /** Where red's side begins for blue: behind red's tape. */
  const BORDER = PLAN.redTape.x1;
  /** The right edge of the robot, in inches past that border. */
  const past = (gap: number) => scene().robot('blue', BORDER - HALF_IN + gap, 50, DRIVES);

  test('any part of the drivetrain on the mat behind both tapes costs 50', () => {
    const events = play(referee(), [0.1, past(-5)], [0.5, past(0.1)]);
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({ rule: 'P-CROSS', team: 'blue', points: -50 });
    expect(events[0]!.time).toBeCloseTo(13 / 120, 6);
  });

  test('covering both tapes is allowed, up to the far edge of the second one', () => {
    const onRed = PLAN.redTape.x0 - BORDER;
    expect(play(referee(), [1, past(onRed + 0.1)], [1, past(-0.1)], [1, past(0.03)])).toEqual([]);
  });

  test('it counts again only after the whole drivetrain has left', () => {
    const across = past(9);
    const halfBack = past(0.5);
    const back = past(-0.1);
    const drivesIn = [0.1, past(0.05)] as const;
    expect(play(referee(), drivesIn, [1, across], [1, halfBack], [1, across])).toHaveLength(1);
    expect(play(referee(), drivesIn, [1, across], [0.1, back], [1, across])).toHaveLength(2);
  });

  test('trembling on the line counts once, until the robot goes back by a hand', () => {
    const trembling = (back: number) =>
      play(referee(), [0.1, past(0.05)], [0.1, past(back)], [0.1, past(0.05)]);
    expect(trembling(0.03)).toHaveLength(1);
    // 10 cm are 3.94 in.
    expect(trembling(-3.8)).toHaveLength(1);
    expect(trembling(-3.95)).toHaveLength(2);
  });

  test("the nursery is shared, the opponent's side lane is not", () => {
    const at = (x: number) => scene().robot('blue', x, 110, DRIVES);
    expect(play(referee(), [1, at(70)], [1, at(100.5 - HALF_IN - 0.1)])).toEqual([]);
    expect(play(referee(), [1, at(100.5 - HALF_IN + 0.1)])).toHaveLength(1);
  });

  test('a turned robot is judged by its real outline', () => {
    // At this distance it crosses only with a corner, not when it looks straight at the containers.
    const at = (heading: number) => scene().robot('blue', 63, 50, { heading, ...DRIVES });
    expect(play(referee(), [0.1, at(90)])).toEqual([]);
    expect(rulesOf(play(referee(), [0.1, at(45)]))).toEqual(['P-CROSS']);
  });

  test('red is charged for entering the blue side, but not for touching the blue tape', () => {
    const red = (gap: number) => scene().robot('red', PLAN.blueTape.x0 + HALF_IN - gap, 50, DRIVES);
    expect(play(referee(), [1, red(-0.1)])).toEqual([]);
    expect(play(referee(), [0.1, red(0.1)])).toMatchObject([{ team: 'red', rule: 'P-CROSS' }]);
  });

  test('beside the nursery the green tape is the border, and the crossing says so', () => {
    const at = (gap: number, y: number) =>
      scene().robot('blue', (y > 81 ? PLAN.nursery.x1 : BORDER) - HALF_IN + gap, y, DRIVES);
    expect(play(referee(), [1, at(-0.1, 110)])).toEqual([]);
    expect(play(referee(), [1, at(0.1, 110)])).toMatchObject([{ rule: 'P-CROSS', inLane: true }]);
    expect(play(referee(), [1, at(0.1, 50)])[0]).not.toHaveProperty('inLane');
    const red = scene().robot('red', PLAN.nursery.x0 + HALF_IN - 0.1, 110, DRIVES);
    expect(play(referee(), [1, red])).toMatchObject([{ team: 'red', inLane: true }]);
  });

  describe('a robot that the other one moves across', () => {
    /** Red stands left of blue and drives right. Blue is `gap` inches past the line. */
    const blueAt = (
      gap: number,
      { touching = true, speed = 0.3, forward = 0, lane = false, red = 1 } = {},
    ) => {
      const x = (lane ? PLAN.nursery.x1 : BORDER) - HALF_IN + gap;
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

    test('is not charged for pressing the same way as the one who shoves it', () => {
      const shove = [0.3, blueAt(-2)] as const;
      const across = (red: number) =>
        crossings(
          shove,
          [0.6, blueAt(1, { forward: 1, red })],
          [0.5, blueAt(5, { forward: 1, red })],
        );
      expect(across(1)).toEqual([]);
      // It pays as soon as the other one has let its keys go.
      expect(across(0)).toHaveLength(1);
    });

    test('is not charged while the two are hooked into each other afterwards', () => {
      const hooked = blueAt(2, { speed: 0, red: 0 });
      expect(crossings([0.1, blueAt(-1)], [9, hooked])).toEqual([]);
    });

    test('is not charged for a shove by whoever began, though it came back and rammed too', () => {
      /** Blue is `gap` past the line and red `room` inches behind it, both with a speed. */
      const pair = (gap: number, room: number, blue: number, red: number) => {
        const x = BORDER - HALF_IN + gap;
        const built = scene()
          .robot('blue', x, 50, {
            heading: 0,
            velocity: [blue, 0, 0],
            drive: { forward: Math.sign(blue) },
          })
          .robot('red', x - 2 * HALF_IN - room, 50, {
            heading: 0,
            velocity: [red, 0, 0],
            drive: { forward: Math.sign(red) },
          });
        return room ? built : built.touch('robot:red:drivetrain', 'robot:blue:drivetrain');
      };
      const meets = (away: number) =>
        crossings(
          [0.1, pair(-12, 2, 0, 0.5)],
          [0.1, pair(-12, 0, 0, 0)],
          [away, pair(-8, 4, -0.5, 0)],
          [0.1, pair(-12, 0, 0, 0)],
          [0.3, pair(-6, 0, 0.3, 0.3)],
          [0.3, pair(1, 0, 0.3, 0.3)],
          [0.3, pair(6, 0, 0.3, 0.3)],
        );
      expect(rulesOf(meets(FREE_TO_LEAVE - 0.1))).toEqual([]);
      expect(rulesOf(meets(FREE_TO_LEAVE + 0.1))).toEqual(['P-HIT']);
      // After the whole pause the first ram is over, and blue has begun this meeting itself.
      expect(rulesOf(meets(HIT_PAUSE + 0.1))).toEqual(['P-HIT', 'P-CROSS']);
    });

    test('may roll over the line a moment later, but not drive over it', () => {
      const push = [0.1, blueAt(-1)] as const;
      const on = { touching: false, forward: 1 };
      expect(crossings(push, [0.6, blueAt(-0.1, alone)], [1, blueAt(1, parked)])).toEqual([]);
      expect(crossings(push, [0.6, blueAt(-0.1, alone)], [1, blueAt(1, on)])).toHaveLength(1);
    });

    test('has two seconds to drive back, from the moment when it can', () => {
      const push = [0.1, blueAt(3)] as const;
      const back = { touching: false, speed: -0.3, forward: -1 };
      const waits = [5, blueAt(3, parked)] as const;
      const home = [
        [1.9, blueAt(1, back)],
        [1, blueAt(-1, back)],
      ] as const;
      expect(crossings(push, waits, ...home)).toEqual([]);
      const stays = crossings(push, waits, [9, blueAt(3, { ...back, speed: 0 })]);
      expect(stays).toHaveLength(1);
      expect(stays[0]!.time).toBeCloseTo(7.1, 1);
    });

    test('is not charged while it waits for a rescue, however long that takes', () => {
      const x = BORDER - HALF_IN + 3;
      const waiting = scene().robot('blue', x, 50, { heading: 0, rescueIn: 4 });
      const events = crossings([0.1, blueAt(3)], [5, waiting]);
      expect(rulesOf(events)).toEqual(['P-TOUCH']);
    });

    test('is charged at once when it drives on instead', () => {
      const on = { touching: false, forward: 1 };
      const events = crossings([0.1, blueAt(1)], [0.2, blueAt(2, on)], [1, blueAt(4.5, on)]);
      expect(events).toHaveLength(1);
      expect(events[0]!.time).toBeCloseTo(0.3, 1);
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
      expect(again[0]!.time).toBeCloseTo(1.1, 1);
    });

    test('may turn on the spot to get home, which swings its middle deeper', () => {
      // The front axle stays where it is; the middle of the robot goes round it, 14 cm away.
      const turning = (heading: number, driveOn = 0) => {
        const angle = (heading * Math.PI) / 180;
        const x = BORDER - 5 - (Math.cos(angle) * 0.1365 - driveOn) / inches(1);
        return scene().robot('blue', x, 50, { heading, drive: { turn: 1 } });
      };
      const shoved = turning(80)
        .robot('blue', BORDER - 5 - (Math.cos(1.4) * 0.1365) / inches(1), 50, {
          heading: 80,
          velocity: [0.3, 0, 0],
        })
        .robot('red', 45, 50, { heading: 0, drive: { forward: 1 } })
        .touch('robot:red:drivetrain', 'robot:blue:drivetrain');
      const round = [110, 140, 170, 180].map((heading) => [0.2, turning(heading)] as const);
      expect(crossings([0.1, shoved], ...round)).toEqual([]);
      // Then it goes the wrong way, by 3 and by 9 cm.
      const wrong = (driveOn: number) => [0.3, turning(180, driveOn)] as const;
      expect(crossings([0.1, shoved], ...round, wrong(0.03))).toEqual([]);
      expect(crossings([0.1, shoved], ...round, wrong(0.09))).toHaveLength(1);
    });

    test('the same holds for red, whose way across goes to the left', () => {
      const redAt = (gap: number, touching: boolean, forward: number) => {
        const x = PLAN.blueTape.x0 + HALF_IN - gap;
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
        const drive = [
          [0.1, blueAt(-1, own)],
          [0.2, blueAt(1, own)],
          [0.2, blueAt(4, own)],
        ] as const;
        expect(crossings(...drive)).toHaveLength(1);
      }
    });

    test('pays nothing while its own wheels do nothing, whatever moves it', () => {
      const beside = { red: 0, forward: 0 };
      expect(crossings([0.1, blueAt(-1, beside)], [5, blueAt(5, beside)])).toEqual([]);
      const alone = { touching: false, forward: 0 };
      expect(crossings([0.1, blueAt(-1, alone)], [5, blueAt(5, alone)])).toEqual([]);
    });
  });

  test('being carried by hand is not driving across', () => {
    const lifted = scene().robot('blue', BORDER, 50, { rescueIn: 4 });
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
  const stack = (first: number, ...others: number[]) => {
    const built = scene().robot('blue', 70, 100).block(first).inClaw('blue', 70, 90);
    others.forEach((id, i) => built.block(id).on([first, ...others][i]!));
    return built;
  };
  const carrying = (count: number) => stack(0, ...[1, 2, 3, 4].slice(0, count - 1));

  test('four pieces for a quarter of a second cost 300', () => {
    const events = play(referee(), [1, carrying(4)]);
    expect(events).toMatchObject([{ rule: 'P-CARRY', points: -300, pieces: [0, 1, 2, 3] }]);
    expect(events[0]!.time).toBeCloseTo(0.25, 1);
  });

  test('the pieces are named in the order in which they came, the one too many last', () => {
    const one = [0.5, stack(7)] as const;
    const two = [0.5, stack(7, 2)] as const;
    const three = [0.5, stack(7, 2, 5)] as const;
    // Its place in the hand says nothing: Roller Tube takes a new piece in from below.
    const four = [0.5, stack(1, 7, 2, 5)] as const;
    expect(play(referee(), one, two, three, four)[0]!.pieces).toEqual([7, 2, 5, 1]);
    const rattles = [0.02, stack(2, 5)] as const;
    expect(play(referee(), one, two, three, rattles, four)[0]!.pieces).toEqual([7, 2, 5, 1]);
    const lost = [0.5, stack(2, 5)] as const;
    expect(play(referee(), one, two, three, lost, four)[0]!.pieces).toEqual([2, 5, 1, 7]);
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
    const built = scene().robot('blue', 70, 100, DRIVES);
    for (let id = 0; id < count; id++) built.block(id).onMat(10 + 6 * id, 50);
    return built;
  };

  test('the fourth loose piece costs 300 after a whole second', () => {
    const events = play(referee(), [1, strewn(3)], [1.5, strewn(4)]);
    expect(events).toMatchObject([{ rule: 'P-FIELD', points: -300, pieces: [0, 1, 2, 3] }]);
    expect(events[0]!.time).toBeCloseTo(2, 1);
  });

  test('it points at the piece that was one too many', () => {
    const three = scene().robot('blue', 70, 100, DRIVES);
    for (const id of [0, 1, 3]) three.block(id).onMat(10 + 6 * id, 50);
    const [event] = play(referee(), [1, three], [1.5, strewn(4)]);
    expect(event!.at).toEqual(strewn(4).piece(2).position);
    expect(event!.pieces).toEqual([0, 1, 3, 2]);
  });

  test('three loose pieces, or a fourth for a moment, cost nothing', () => {
    expect(play(referee(), [3, strewn(3)])).toEqual([]);
    expect(play(referee(), [1, strewn(3)], [0.9, strewn(4)], [1, strewn(3)])).toEqual([]);
    // A cone at the edge of the nursery, pushed over the line and back again and again.
    const nudge = [[0.9, strewn(4)] as const, [0.1, strewn(3)] as const];
    expect(play(referee(), [1, strewn(3)], ...nudge, ...nudge, ...nudge)).toEqual([]);
  });

  test('it counts again after the number has dropped to three', () => {
    const many = [1.5, strewn(4)] as const;
    expect(play(referee(), many, [1.5, strewn(6)])).toHaveLength(1);
    expect(play(referee(), many, [1.5, strewn(3)], many)).toHaveLength(2);
    expect(play(referee(), many, [0.9, strewn(3)], many)).toHaveLength(1);
  });

  test('what lay there before the referee came has been paid for, until it happens again', () => {
    const judge = referee();
    judge.joinAt(strewn(4).state());
    expect(judge.score(strewn(4).state(), 'blue').playPenalties).toBe(-300);
    expect(play(judge, [1.5, strewn(4)], [1.5, strewn(3)])).toEqual([]);
    expect(rulesOf(play(judge, [1.5, strewn(4)]))).toEqual(['P-FIELD']);
  });

  test('three loose pieces from before have cost nothing', () => {
    const judge = referee();
    judge.joinAt(strewn(3).state());
    expect(judge.score(strewn(3).state(), 'blue').playPenalties).toBe(0);
    expect(play(judge, [1.5, strewn(3)])).toEqual([]);
  });

  test('pieces in the nursery and on the other side do not count', () => {
    const elsewhere = strewn(3).block(8).onMat(60, 100).block(9).onMat(90, 50);
    expect(play(referee(), [1.5, elsewhere])).toEqual([]);
    expect(referee().loosePieces(elsewhere.state(), 'blue')).toEqual([0, 1, 2]);
    expect(referee().loosePieces(elsewhere.state(), 'red')).toEqual([9]);
  });

  describe('pieces that others bring', () => {
    /** Blue stands still. Pieces come to its side, one after the other, from the nursery. */
    const standing = (count: number, options = {}) => {
      const built = scene().robot('blue', 70, 100, options).robot('red', 60, 116, DRIVES);
      for (let id = 0; id < 6; id++) built.block(id).onMat(id < count ? 10 + 6 * id : 60, 50 + id);
      for (let id = count; id < 6; id++) built.block(id).onMat(60 + 4 * (id - count), 100);
      return built;
    };
    /** A robot has all those pieces before it that still lie in the nursery. */
    const swept = (count: number, team: 'blue' | 'red' = 'red', options = {}) => {
      const built = standing(count, options);
      for (let id = count; id < 6; id++) built.touch(`robot:${team}:drivetrain`, `piece:${id}`);
      return built;
    };
    const judge = (...parts: Parameters<typeof play>[1][]) => {
      const watching = referee();
      const events = rulesOf(play(watching, ...parts));
      const end = watching.score(parts.at(-1)![1].state(99), 'blue').endPenalties;
      return { events, end };
    };

    test('cost nothing while its wheels stand still, neither now nor at the end', () => {
      const brings = [0, 2, 4, 6].map((count) => [1.5, swept(count)] as const);
      expect(judge(...brings)).toEqual({ events: [], end: 0 });
      // Driving off later does not make them its own.
      expect(judge(...brings, [1.5, standing(6, DRIVES)])).toEqual({ events: [], end: 0 });
    });

    test('cost like all others when the own arm knocks them over, or when nobody did', () => {
      for (const sweeps of [(count: number) => swept(count, 'blue'), standing]) {
        const comes = [0, 2, 4, 6].map((count) => [1.5, sweeps(count)] as const);
        expect(judge(...comes)).toEqual({ events: ['P-FIELD'], end: -300 });
      }
    });

    test('belong to whoever touched them last', () => {
      const [other, own] = [[0.1, swept(0)] as const, [0.1, swept(0, 'blue')] as const];
      const there = [1, standing(1)] as const;
      expect(judge(own, other, there).end).toBe(0);
      expect(judge(other, own, there).end).toBe(-50);
      // Both at once: nobody can say who it was, and the piece lies on this team's side.
      const both = swept(0).touch('robot:blue:mechanism', 'piece:0');
      expect(judge([0.1, both], there).end).toBe(-50);
    });

    test('cost nothing either when the other robot shoves them through other pieces', () => {
      /** Only the last piece of the row crosses the line. The robot touches the first one. */
      const row = (team: 'blue' | 'red', crossed: boolean) => {
        const built = standing(crossed ? 1 : 0).touch(`robot:${team}:drivetrain`, 'piece:2');
        return built.touch('piece:2', 'piece:1').touch('piece:1', 'piece:0');
      };
      const brings = (team: 'blue' | 'red') =>
        judge([0.1, row(team, false)], [1, row(team, true)]).end;
      expect(brings('red')).toBe(0);
      expect(brings('blue')).toBe(-50);
    });

    test('a piece that rolls against another one hands the touch on', () => {
      const rolls = (team: 'blue' | 'red') => {
        const alone = standing(0).touch('piece:1', 'piece:0');
        return judge([0.1, swept(1, team)], [0.1, standing(0)], [0.1, alone], [1, standing(1)]).end;
      };
      expect(rolls('red')).toBe(0);
      expect(rolls('blue')).toBe(-50);
    });

    test('cost nothing when the other robot shoves the parked one through them', () => {
      const shoved = (speed: number, count: number, touching = true) => {
        const built = swept(count, 'blue', { velocity: [speed, 0, 0] });
        return touching ? built.touch('robot:red:drivetrain', 'robot:blue:drivetrain') : built;
      };
      const all = (speed: number, touching?: boolean) =>
        judge(...[0, 2, 4, 6].map((count) => [1.5, shoved(speed, count, touching)] as const));
      // Red pays for the shove itself, and blue pays nothing.
      expect(all(0.3)).toEqual({ events: ['P-HIT'], end: 0 });
      // The other one only leans on it: then it was its own arm.
      expect(all(0)).toEqual({ events: ['P-FIELD'], end: -300 });
      // Nobody is near.
      expect(all(0.3, false)).toEqual({ events: ['P-FIELD'], end: -300 });
    });

    test('that lie there from the start are its own', () => {
      expect(judge([1.5, standing(5)])).toEqual({ events: ['P-FIELD'], end: -250 });
    });

    test('count like all others when it drives', () => {
      const brings = [0, 2, 4, 6].map((count) => [1, swept(count, 'red', DRIVES)] as const);
      expect(judge(...brings)).toEqual({ events: ['P-FIELD'], end: -300 });
    });

    test('are its own once it has taken them, or when its own arm drops them', () => {
      const none = [1, swept(0)] as const;
      const gift = [1, standing(1)] as const;
      const taken = [0.1, standing(1).grip('blue', 0).part('mat', 'piece:0')] as const;
      expect(judge(none, gift).end).toBe(0);
      expect(judge(none, gift, taken, gift).end).toBe(-50);
      const brought = [0.1, standing(1).touch('robot:blue:mechanism', 'piece:0')] as const;
      expect(judge(none, brought, gift).end).toBe(-50);
    });
  });

  test('a team without a robot is not charged', () => {
    const pushed = scene().robot('blue', 60, 100);
    for (let id = 0; id < 5; id++) pushed.block(id).onMat(90 + 6 * id, 50);
    expect(play(referee(), [1.5, pushed])).toEqual([]);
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

  test('braking too late is still a crash', () => {
    const late = play(
      referee(),
      [1, meeting(0.5, 0)],
      [0.45, meeting(0.4, 0, false, { blue: -1 })],
      [0.1, meeting(0, 0, true)],
    );
    expect(rulesOf(late)).toEqual(['P-HIT']);
  });

  test('a gentle touch and a near miss cost nothing', () => {
    expect(hit(0.14, 0)).toEqual([]);
    expect(hit(0.07, 0.07)).toEqual([]);
    expect(play(referee(), [1, meeting(1, 1)])).toEqual([]);
  });

  test('two slow robots that meet head-on may be a crash together', () => {
    expect(hit(0.08, 0.08)).toHaveLength(2);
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

    test('says that it was no crash, because the official text does not name it', () => {
      expect(play(referee(), push(0.6))).toMatchObject([{ rule: 'P-HIT', byPush: true }]);
      const crash = [meeting(0.5, 0), meeting(0, 0, true)].map((part) => [0.1, part] as const);
      expect(play(referee(), ...crash)[0]).not.toHaveProperty('byPush');
      // Whoever shoves on after a crash has paid for the crash.
      expect(play(referee(), ...crash, push(2)).map(({ byPush }) => byPush)).toEqual([undefined]);
    });

    test('a referee who comes in the middle of a match sees the same push', () => {
      const late = (seconds: number) => {
        const judge = referee();
        const pushed = push(0)[1];
        return Array.from({ length: seconds * 120 }, (_, i) =>
          judge.update(pushed.state(100 + i / 120)),
        ).flat();
      };
      expect(late(0.4)).toEqual([]);
      expect(late(0.6)).toHaveLength(1);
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
      const drives = [0.5, meeting(0.5, -0.5, true)] as const;
      const rolls = meeting(0.5, -0.5, true, { red: 0 });
      expect(teams(drives, [0.45, rolls])).toEqual([]);
      expect(teams(drives, [0.7, rolls])).toEqual(['blue']);
      const turns = (yawRate: number, turn: number, speed = 0.3) =>
        meeting(0.5, 0, true).robot('red', 80, 110, {
          heading: 90,
          velocity: [speed, 0, 0],
          yawRate,
          drive: { turn },
        });
      expect(teams([1, turns(2, 1)])).toEqual([]);
      expect(teams([1, turns(-2, -1, -0.3)])).toEqual([]);
      // Too slow a turn for that much movement, or a turn that it did not order.
      expect(teams([1, turns(0.7, 1)])).toEqual(['blue']);
      expect(teams([1, turns(2, 0)])).toEqual(['blue']);
      expect(teams([1, turns(2, -1)])).toEqual(['blue']);
      expect(teams([1, turns(2, 1, -0.3)])).toEqual(['blue']);
    });

    test('tapping the key does not make a push the fault of the pushed robot', () => {
      /** Red is moved to the right, the way it looks. It taps its key for one step in `steps`. */
      const shoved = (speed: number, forward: number) =>
        meeting(speed, -speed, true, { red: 0 }).robot('red', 80, 110, {
          heading: 0,
          velocity: [speed, 0, 0],
          drive: { forward },
        });
      const tapping = (forward: number, speed: number, steps = 40) =>
        Array.from({ length: 160 / steps }, () => [
          [1 / 120, shoved(speed, forward)] as const,
          [(steps - 1) / 120, shoved(speed, 0)] as const,
        ]).flat();
      for (const forward of [0.05, 1, -0.05]) {
        expect(teams(...tapping(forward, 0.5))).toEqual(['blue']);
      }
      // A full order explains no more than the little way that came of it.
      expect(teams(...tapping(1, 0.2, 5))).toEqual(['blue']);
      // A robot that drives as fast as its key asks for is not pushed, one that is made faster is.
      expect(teams([2, shoved(0.42, 0.3)])).toEqual([]);
      expect(teams([2, shoved(1.2, 0.3)])).toEqual(['blue']);
      // Nor is a driver who has just turned his key round still driving along.
      expect(teams([4, shoved(0.42, 0.3)], [0.35, shoved(0.42, -1)])).toEqual(['blue']);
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

    describe('by the one who did not start it', () => {
      const bump = [
        [0.1, meeting(0.1, 0)],
        [0.1, meeting(0, 0, true)],
      ] as const;
      /** Red pushes blue to the left. Blue is parked, or holds against it. */
      const back = (seconds: number, blue = 0) =>
        [seconds, meeting(-0.3, 0.3, true, { blue })] as const;

      test('costs nothing: it may push itself free, however far', () => {
        expect(teams(...bump, back(5))).toEqual([]);
        expect(teams(...bump, back(5, 1))).toEqual([]);
        // Losing the touch for a moment changes nothing.
        expect(teams(...bump, back(1), apart(0.4), back(1))).toEqual([]);
      });

      test('costs like any other push once it was free to leave for half a second', () => {
        expect(teams(...bump, back(1), apart(0.6), back(0.1))).toEqual([]);
        expect(teams(...bump, back(1), apart(0.6), back(1))).toEqual(['red']);
      });

      test('nobody started it when they were put down side by side: the first to push did', () => {
        const pushes = [0.5, meeting(0.3, -0.3, true, { red: 0 })] as const;
        expect(teams([1, meeting(0, 0, true, { blue: 0, red: 0 })], pushes, back(3))).toEqual([
          'blue',
        ]);
      });

      test('a claw that closes on the other robot has started it', () => {
        /** Blue holds on to red, which stands with its back to it. */
        const hold = (gripClosed: boolean, speed = 0) =>
          scene()
            .robot('blue', 60, 110, { heading: 0, gripClosed, velocity: [speed, 0, 0] })
            .robot('red', 80, 110, {
              heading: 0,
              velocity: [speed, 0, 0],
              drive: { forward: speed && 1 },
            })
            .touch('robot:blue:mechanism', 'robot:red:drivetrain');
        const caught = [
          [1, hold(false)],
          [1, hold(true)],
        ] as const;
        expect(teams(...caught, [2, hold(true, 0.3)])).toEqual([]);
        // The fingers need a moment until they are there.
        const near = (gripClosed: boolean) =>
          hold(gripClosed).part('robot:blue:mechanism', 'robot:red:drivetrain');
        const closing = [
          [1, near(false)],
          [0.3, near(true)],
        ] as const;
        expect(teams(...closing, [1, hold(true)], [2, hold(true, 0.3)])).toEqual([]);
        // A claw that closed long ago, around a piece perhaps, does not make a push free.
        const closed = near(true);
        expect(teams([1, closed], [2, hold(true, 0.3)])).toEqual(['red']);
      });
    });

    describe('through pieces', () => {
      /** Blue moves red at 0.1 m/s through so many blocks in a row. */
      const through = (seconds: number, blocks = 1, hasGap = false) => {
        const built = meeting(0.1, -0.1, false, { red: 0 });
        for (let id = 1; id <= blocks; id++) {
          built.block(id).onMat(62 + 4 * id, 110);
          if (id > 1 && !hasGap) built.touch(`piece:${id - 1}`, `piece:${id}`);
        }
        built.touch('robot:blue:drivetrain', 'piece:1');
        return [seconds, built.touch(`piece:${blocks}`, 'robot:red:drivetrain')] as const;
      };
      /** Blue has backed off by `room` metres. */
      const off = (room: number) => {
        const backwards = { velocity: [-0.5, 0, 0], drive: { forward: -1 } } as const;
        const x = 60 - room / inches(1);
        return [0.3, meeting(0, 0).robot('blue', x, 110, { heading: 0, ...backwards })] as const;
      };

      test('is the same, also when several lie in a row', () => {
        for (const blocks of [1, 2, 4]) {
          expect(teams(through(0.4, blocks))).toEqual([]);
          expect(teams(through(0.6, blocks))).toEqual(['blue']);
        }
      });

      test('is no push while the pieces do not touch each other', () => {
        expect(teams(through(2, 2, true))).toEqual([]);
      });

      test('costs again after backing off, however soon', () => {
        const [clear, near] = [HIT_ROOM + 0.001, HIT_ROOM - 0.001];
        expect(teams(through(0.6), off(clear), through(0.6))).toEqual(['blue', 'blue']);
        expect(teams(through(0.6), off(near), through(0.6))).toEqual(['blue']);
        // Coming back is not yet a push.
        expect(teams(through(0.6), off(clear), through(0.4))).toEqual(['blue']);
        expect(teams(push(0.6), off(clear), push(0.6))).toEqual(['blue', 'blue']);
      });

      test('driving off with the other one caught in the arm is no second push', () => {
        const pull = [1, meeting(-0.1, 0.1, true, { red: 0 })] as const;
        expect(teams(push(0.6), off(0.1), pull)).toEqual(['blue']);
      });

      test('turning on the spot is no backing off, though the middle of the robot swings back', () => {
        const axle = turnsAbout(getRobot('class-bot-plus')) / inches(1);
        /** Blue has its axle in the same place, and looks away from red or at it. */
        const facing = (heading: 0 | 180, touching: boolean) => {
          const x = 60 + (heading === 0 ? -axle : axle);
          const drive = { forward: heading === 0 ? 0.1 : -0.1 };
          return meeting(0.1, -0.1, touching, { red: 0 }).robot('blue', x, 110, {
            ...{ heading, velocity: [0.1, 0, 0], drive },
          });
        };
        const turned = [
          [0.6, facing(180, true)],
          [0.3, facing(0, false)],
          [0.6, facing(0, true)],
        ] as const;
        expect(teams(...turned)).toEqual(['blue']);
      });

      test('a robot that is rammed and rolls ahead is still in the same push', () => {
        const x = 80 + 0.1 / inches(1);
        const ahead = meeting(0.1, 0).robot('red', x, 110, { heading: 180 });
        expect(teams(push(0.6), [0.3, ahead], push(0.6))).toEqual(['blue']);
      });

      test('short shoves add up, also when it backs off in between', () => {
        expect(teams(through(0.3), off(0.1), through(0.3))).toEqual(['blue']);
      });

      test('a crash after it counts, and shoving on after the crash does not', () => {
        const crash = [
          [0.1, meeting(0.5, 0, false, { red: 0 })],
          [0.1, meeting(0, 0, true, { red: 0 })],
        ] as const;
        const events = play(referee(), through(0.6), off(0.1), ...crash, push(2));
        expect(events.map(({ team, byPush }) => [team, byPush])).toEqual([
          ['blue', true],
          ['blue', undefined],
        ]);
      });
    });

    test('a piece that is thrown or pushed against the other robot is not a crash', () => {
      const cone = (touching: boolean) => {
        const built = meeting(0.8, 0)
          .cone(1)
          .onMat(70, 110)
          .touch('robot:blue:mechanism', 'piece:1');
        return touching ? built.touch('piece:1', 'robot:red:drivetrain') : built;
      };
      expect(teams([0.2, cone(false)], [1, cone(true)])).toEqual([]);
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
    const spinning = (yawRate: number, touching: boolean, turn = Math.sign(yawRate)) => {
      const built = scene()
        .robot('blue', 60, 110, { heading: -90, yawRate, drive: { turn } })
        .robot('red', 78, 98, { heading: 0 });
      return touching ? built.touch('robot:blue:mechanism', 'robot:red:drivetrain') : built;
    };
    const swing = (yawRate: number, turn?: number) =>
      play(referee(), [0.1, spinning(yawRate, false, turn)], [0.1, spinning(0, true)]);
    expect(swing(2)).toMatchObject([{ rule: 'P-HIT', team: 'blue' }]);
    expect(swing(0.2)).toEqual([]);
    expect(swing(-2)).toEqual([]);
    // Something else has turned it round.
    expect(swing(2, 0)).toEqual([]);
  });

  test('driving the same way is not closing in', () => {
    expect(hit(0.5, -0.4)).toEqual([]);
  });

  test('it counts again after one second without contact', () => {
    const bumped = meeting(0.5, 0, true);
    const apart = meeting(0.5, 0);
    expect(play(referee(), [0.1, apart], [3, bumped])).toHaveLength(1);
    // As close as they were when they touched: a contact that was lost for a moment.
    const soon = play(referee(), [0.1, apart], [0.1, bumped], [0.9, apart], [0.1, bumped]);
    expect(soon).toHaveLength(1);
    const later = play(referee(), [0.1, apart], [0.1, bumped], [1.1, apart], [0.1, bumped]);
    expect(later).toHaveLength(2);
  });

  describe('ramming again and again', () => {
    /** The two touch, or blue has backed off by `room` metres. Then it comes back at `speed`. */
    const touching = meeting(0, 0, true, { blue: 0, red: 0 });
    const away = (room: number, speed: number, red = 0) => {
      const x = 60 - room / inches(1);
      return meeting(speed, red).robot('blue', x, 110, {
        heading: 0,
        velocity: [speed, 0, 0],
        drive: { forward: Math.sign(speed) },
      });
    };
    const start = [
      [0.1, meeting(0.5, 0)],
      [0.1, touching],
    ] as const;
    const teams = (...parts: Parameters<typeof play>[1][]) =>
      play(referee(), ...start, ...parts).map((event) => event.team);
    const again = (room: number, speed = 0.5) =>
      [
        [0.1, away(room, -0.5)],
        [0.2, away(room, speed)],
        [0.1, touching],
      ] as const;

    test('costs 100 each time when the robots were clearly apart, however soon', () => {
      expect(teams(...again(HIT_ROOM + 0.001))).toEqual(['blue', 'blue']);
      const four = Array.from({ length: 4 }, () => again(0.1)).flat();
      expect(teams(...four)).toEqual(Array(5).fill('blue'));
    });

    test('closer than that it is still the same crash', () => {
      expect(teams(...again(HIT_ROOM - 0.001))).toEqual(['blue']);
      const four = Array.from({ length: 4 }, () => again(HIT_ROOM - 0.001)).flat();
      expect(teams(...four)).toEqual(['blue']);
    });

    test('coming back gently costs nothing more', () => {
      expect(teams(...again(0.1, 0.1))).toEqual(['blue']);
    });

    test('costs whoever brings the speed now, but not the victim within half a second', () => {
      const back = (seconds: number) =>
        teams([seconds, away(0.1, 0, 0.5)], [0.1, touching], [0.1, away(0.1, 0)]);
      expect(back(FREE_TO_LEAVE + 0.1)).toEqual(['blue', 'red']);
      expect(back(FREE_TO_LEAVE - 0.1)).toEqual(['blue']);
    });

    test('is a crash, also after a push', () => {
      const pushed = [0.6, meeting(0.1, -0.1, true, { red: 0 })] as const;
      const events = play(referee(), pushed, ...again(0.1));
      expect(events.map(({ byPush }) => byPush)).toEqual([true, undefined]);
    });

    test('speaks of a disqualification from the second time on', () => {
      const count = teams(...again(0.1)).length;
      expect(mightDisqualify({ rule: 'P-HIT', count })).toBe(true);
      expect(mightDisqualify({ rule: 'P-HIT', count: teams().length })).toBe(false);
    });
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
