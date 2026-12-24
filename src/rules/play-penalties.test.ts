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

  test('trembling on the line counts once', () => {
    const events = play(referee(), [0.1, past(0.05)], [0.1, past(0.03)], [0.1, past(0.05)]);
    expect(events).toHaveLength(1);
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

  test('a robot that the other one pushes across the line is not charged', () => {
    /** Red stands left of blue. Blue is `gap` inches past the line, both move right. */
    const pushed = (gap: number, blue: number, touching = true) => {
      const built = past(gap)
        .robot('blue', 70.5 - HALF_IN + gap, 50, { heading: 0, velocity: [blue, 0, 0] })
        .robot('red', 70.5 - 3 * HALF_IN + gap, 50, { heading: 0, velocity: [0.3, 0, 0] });
      return touching ? built.touch('robot:red:drivetrain', 'robot:blue:drivetrain') : built;
    };
    const crossings = (...parts: Parameters<typeof play>[1][]) =>
      play(referee(), ...parts).filter((event) => event.team === 'blue');
    expect(crossings([0.1, pushed(-1, 0.3)], [1, pushed(1, 0.3)])).toEqual([]);
    // It may roll a moment longer than the push lasts.
    expect(crossings([0.1, pushed(-1, 0.3)], [0.2, pushed(1, 0.3, false)])).toEqual([]);
    // Still hooked into each other after the push, both creep on.
    const creeping = pushed(1, 0.3)
      .robot('red', 45, 50)
      .robot('blue', 71.5 - HALF_IN, 50);
    expect(crossings([0.1, pushed(-1, 0.3)], [1, creeping])).toEqual([]);
    // Driving across alone, or away from a robot that does not touch, is its own mistake.
    expect(crossings([0.1, pushed(-1, 0.3, false)], [1, pushed(1, 0.3, false)])).toHaveLength(1);
    const later = [0.6, pushed(-1, 0.3, false)] as const;
    expect(crossings([0.1, pushed(-1, 0.3)], later, [1, pushed(1, 0.3, false)])).toHaveLength(1);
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
  /** Blue on the left, red on the right, driving towards each other with these speeds. */
  const meeting = (blue: number, red: number, touching = false) => {
    const right = (speed: number): Vec3 => [speed, 0, 0];
    const built = scene()
      .robot('blue', 60, 110, { heading: 0, velocity: right(blue) })
      .robot('red', 80, 110, { heading: 180, velocity: right(-red) });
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

  test('pushing the other robot away after a gentle touch is a hit', () => {
    const pushing = (seconds: number) =>
      play(referee(), [0.1, meeting(0.1, 0)], [seconds, meeting(0.2, -0.2, true)]);
    expect(pushing(1)).toMatchObject([{ rule: 'P-HIT', team: 'blue' }]);
    expect(pushing(0.2)).toEqual([]);
    // One long push is one mistake, a second one after a clear pause is another.
    expect(pushing(20)).toHaveLength(1);
    const twice = play(
      referee(),
      [1, meeting(0.2, -0.2, true)],
      [1.1, meeting(-0.1, 0)],
      [1, meeting(0.1, -0.1, true)],
    );
    expect(twice).toHaveLength(2);
  });

  test('driving against a robot that does not move is not pushing it', () => {
    expect(play(referee(), [0.1, meeting(0.1, 0)], [9, meeting(0.5, 0, true)])).toEqual([]);
    expect(play(referee(), [30, meeting(0.01, -0.01, true)])).toEqual([]);
  });

  test('whoever is hit first can still be charged for pushing back', () => {
    const events = play(
      referee(),
      [0.1, meeting(0.5, 0)],
      [0.1, meeting(0, 0, true)],
      [1, meeting(-0.2, 0.2, true)],
    );
    expect(events.map((event) => event.team)).toEqual(['blue', 'red']);
  });

  test('a claw that swings into the other robot hits it, though its middle stands still', () => {
    // Blue looks at the drivers and turns left, so that its claw comes round towards red.
    const spinning = (yawRate: number, touching: boolean) => {
      const built = scene()
        .robot('blue', 60, 110, { heading: -90, yawRate })
        .robot('red', 78, 98, { heading: 0 });
      return touching ? built.touch('robot:blue:mechanism', 'robot:red:drivetrain') : built;
    };
    const swing = (yawRate: number) =>
      play(referee(), [0.1, spinning(yawRate, false)], [0.1, spinning(0, true)]);
    expect(swing(3)).toMatchObject([{ rule: 'P-HIT', team: 'blue' }]);
    expect(swing(0.2)).toEqual([]);
    expect(swing(-3)).toEqual([]);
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
    const rescued = (speed: number, touching: boolean) => {
      const built = scene()
        .robot('blue', 60, 110, { heading: 0, velocity: [speed, 0, 0], rescueIn: 3 })
        .robot('red', 80, 110, { heading: 180 });
      return touching ? built.touch('robot:red:drivetrain', 'robot:blue:drivetrain') : built;
    };
    const rolling = play(referee(), [0.1, rescued(1, false)], [0.1, rescued(0, true)]);
    expect(rulesOf(rolling)).toEqual(['P-TOUCH', 'P-HIT']);
    // Hands put a robot down gently, also right beside the other one.
    const putDown = play(referee(), [0.1, rescued(0, false)], [0.1, rescued(0, true)]);
    expect(rulesOf(putDown)).toEqual(['P-TOUCH']);
  });
});
