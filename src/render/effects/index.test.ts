import { PerspectiveCamera, Vector3 } from 'three';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Moment } from '../../modes/types';
import type { Vec3 } from '../../shared/math';
import { CONTAINER_SPOTS } from '../../spec/field';
import { PLATE } from './counting';
import { Effects, type Counted, type Standing } from './index';
import { overlap } from './layout';
import { LASTS } from './stories';
import { moment, Recorder, type Drawn } from './testing';

const [WIDTH, HEIGHT] = [1280, 720];
/** The boards of the match display at 1280x720. */
const BOARD = 93;
const STEP = 1 / 60;

const container = (index: number, y = 0.1): Vec3 => {
  const [x, , z] = CONTAINER_SPOTS[index]!.position;
  return [x, y, z];
};
const blues = CONTAINER_SPOTS.flatMap(({ team }, i) => (team === 'blue' ? [i] : []));
const reds = CONTAINER_SPOTS.flatMap(({ team }, i) => (team === 'red' ? [i] : []));

/** Eyes of the blue driver, and a camera high above the middle. */
function cameraAt(from: Vec3, to: Vec3, fov: number): PerspectiveCamera {
  const camera = new PerspectiveCamera(fov, WIDTH / HEIGHT, 0.05, 45);
  camera.position.set(...from);
  camera.lookAt(...to);
  return camera;
}
const driver = cameraAt([-1.4, 1.5, 2.3], [-0.3, 0.1, -1], 40);
const top = cameraAt([0, 5.2, 0.01], [0, 0, 0], 45);

const robots: Standing[] = [
  { team: 'blue', at: [-1, 0, 0] },
  { team: 'red', at: [1, 0, 0] },
];

let painter: Recorder;
let effects: Effects;
let calm = false;

const draw = (seconds = STEP, camera = driver, standing = robots): readonly Drawn[] => {
  effects.update(seconds, camera, WIDTH, HEIGHT, standing);
  return painter.drawn;
};
const after = (seconds: number, camera = driver): readonly Drawn[] => {
  for (let t = 0; t < seconds; t += STEP) draw(STEP, camera);
  return painter.drawn;
};
const show = (...moments: Partial<Moment>[]): void => effects.show(moments.map(moment));
const leaves = (): number =>
  effects.group.children.filter((child) => child !== painter.mesh && child.visible).length;

beforeEach(() => {
  calm = false;
  painter = new Recorder();
  effects = new Effects(() => calm, painter);
  effects.reset('blue');
  after(0.1);
});

describe('what is at stake', () => {
  const at = (index: number): Vec3 => container(blues[index]!);
  const drawn = (places: { at: Vec3; points: number }[], camera = driver) => {
    const stakes = places.map((place) => ({ kind: 'stake' as const, ...place }));
    effects.update(STEP, camera, WIDTH, HEIGHT, robots, { rooms: [], keepClear: [], stakes });
    return painter.stakes.map((stake) => ({
      ...stake,
      ...painter.stakeExtent(stake.points, stake.height),
    }));
  };

  it('stands over its place, the nearest first', () => {
    const [far, near] = [at(1), [-1, 0, 0.4] as Vec3];
    const signs = drawn([
      { at: far, points: 30 },
      { at: near, points: -50 },
    ]);
    expect(signs.map(({ points }) => points)).toEqual([-50, 30]);
    for (const [i, place] of [near, far].entries()) {
      const { x, y } = new Vector3(...place).project(driver);
      expect(signs[i]!.x).toBeCloseTo(((x + 1) / 2) * WIDTH, 0);
      expect(signs[i]!.y + signs[i]!.halfHeight).toBeLessThan(((1 - y) / 2) * HEIGHT);
    }
  });

  it('no sign covers another one, also where two stacks share a container', () => {
    const [x, y, z] = at(1);
    const places = [x - 0.055, x + 0.055, x].map((beside): Vec3 => [beside, y, z]);
    for (const camera of [driver, top]) {
      const signs = drawn(
        places.map((place) => ({ at: place, points: -20 })),
        camera,
      );
      expect(signs).toHaveLength(3);
      for (const [i, sign] of signs.entries()) {
        for (const other of signs.slice(i + 1)) expect(overlap(sign, other)).toBe(false);
      }
    }
  });

  it('is as large as the text of the page when somebody needs that large', () => {
    const [usual] = drawn([{ at: at(0), points: 30 }]);
    effects.resize(28);
    const [large] = drawn([{ at: at(0), points: 30 }]);
    expect(usual!.height).toBeLessThan(28);
    expect(large!.height).toBeGreaterThan(28);
  });

  it('is gone when nothing is at stake any more', () => {
    drawn([{ at: at(0), points: -50 }]);
    expect(drawn([])).toEqual([]);
  });
});

describe('effects', () => {
  it('nothing is drawn while nothing happens, except the mark over the opponent', () => {
    expect(after(0.1)).toEqual([]);
    expect(leaves()).toBe(0);
    expect(painter.marks).toHaveLength(1);
    draw(STEP, driver, [robots[0]!]);
    expect(painter.marks).toHaveLength(0);
  });

  it.each([
    ['driver', driver],
    ['top', top],
  ])('every text is whole and free of the boards, in the %s camera', (_, camera) => {
    for (const index of [...blues, ...reds]) {
      const team = CONTAINER_SPOTS[index]!.team;
      effects.reset('blue');
      show({ team, points: 140, rule: 'S-TREE', at: container(index) });
      for (let t = 0; t < 0.9; t += STEP) {
        const [text] = draw(STEP, camera);
        expect(text!.text).toBe('+140');
        expect(text!.team).toBe(team);
        expect(text!.x - text!.halfWidth).toBeGreaterThanOrEqual(0);
        expect(text!.x + text!.halfWidth).toBeLessThanOrEqual(WIDTH);
        expect(text!.y - text!.halfHeight).toBeGreaterThanOrEqual(BOARD - 6);
      }
    }
  });

  it('with very large text the boards are higher, and every text is still free of them', () => {
    // In this window 1 rem has 28 pixels then, and the boards end at 4.5 rem.
    effects.resize(28);
    for (const index of blues) {
      effects.reset('blue');
      show({ points: 140, rule: 'S-TREE', at: container(index) });
      for (let t = 0; t < 0.9; t += STEP) {
        const [text] = draw(STEP, top);
        expect(text!.y - text!.halfHeight).toBeGreaterThanOrEqual(4.5 * 28);
      }
    }
  });

  it('a text keeps clear of the banner that tells who leads', () => {
    const gain = { points: 30, at: container(blues[3]!) };
    const topOfText = (): number => {
      const [text] = draw(STEP, top);
      return text!.y - text!.halfHeight;
    };
    show(gain);
    expect(topOfText()).toBeLessThan(BOARD + 20);
    after(3);
    show(gain, { kind: 'lead', points: 0, at: null });
    expect(topOfText()).toBeGreaterThanOrEqual(BOARD + 32);
    after(4);
    show(gain);
    expect(topOfText()).toBeLessThan(BOARD + 20);
  });

  it('a text points at the place it speaks of', () => {
    show({ at: [0, 0, 0] });
    const [text] = draw(STEP, top);
    expect(text!.target!.x).toBeCloseTo(WIDTH / 2, 0);
    expect(text!.target!.y).toBeCloseTo(HEIGHT / 2, 0);
  });

  it('a text stands on the side with more room, and stays there', () => {
    const camera = cameraAt([0, 3, 3], [0, 0, 0], 60);
    show({ at: [-1.5, 0.1, 0] }, { at: [1.5, 0.1, 0], team: 'red' });
    const sides = () => after(0.2, camera).map(({ x }) => x - WIDTH / 2);
    const [left, right] = sides() as [number, number];
    const place = 1.5 * (HEIGHT / 2 / Math.tan(Math.PI / 6) / Math.hypot(3, 2.9));
    expect(left).toBeGreaterThan(-place + 20);
    expect(right).toBeLessThan(place - 20);
    expect(sides()[0]).toBeCloseTo(left, 0);
  });

  it('a text does not jump to the other side when the camera turns', () => {
    show({ at: [0, 0, 0] });
    const beside = (x: number): number => {
      const [text] = after(0.1, cameraAt([x, 3, 3], [x, 0, 0], 60));
      return Math.sign(text!.x - text!.target!.x);
    };
    // The place moves from the left half of the picture to the right half.
    expect([beside(0.3), beside(-0.3)]).toEqual([1, 1]);
  });

  it('texts never cover each other, not even in neighbouring containers from above', () => {
    for (const camera of [driver, top]) {
      effects.reset('blue');
      show(
        { points: 140, rule: 'S-TREE', at: container(blues[1]!) },
        { points: 30, at: container(blues[2]!) },
        { points: -50, kind: 'loss', rule: 'P-LOOSE', at: container(blues[3]!) },
        { points: 140, rule: 'S-TREE', team: 'red', at: container(reds[0]!) },
      );
      for (let t = 0; t < 0.8; t += STEP) {
        const texts = draw(STEP, camera);
        expect(texts).toHaveLength(4);
        // While they pop up they are a little larger than they stay.
        if (t < 0.2) continue;
        texts.forEach((one, i) => {
          for (const other of texts.slice(i + 1)) expect(overlap(one, other)).toBe(false);
        });
      }
    }
  });

  it('a tree that falls ends the plus and its leaves', () => {
    show({ points: 140, rule: 'S-TREE', at: container(blues[1]!) });
    expect(after(0.5).map(({ text }) => text)).toEqual(['+140']);
    expect(leaves()).toBe(1);
    show({ points: -100, kind: 'loss', rule: 'S-TREE', at: container(blues[1]!) });
    expect(draw().map(({ text, kind }) => [text, kind])).toEqual([['\u2212100', 'loss']]);
    expect(leaves()).toBe(0);
  });

  it('two trees at once both get their leaves', () => {
    for (const index of [blues[0]!, blues[2]!]) {
      show({ points: 140, rule: 'S-TREE', at: container(index) });
    }
    after(0.2);
    expect(leaves()).toBe(2);
  });

  it.each([
    ['blue', 'YOU', -1],
    ['red', 'BOT', 1],
  ] as const)(
    'the penalty of the %s robot names who pays and keeps off the robot that was hit',
    (team, word, side) => {
      // On both sides of the middle, so that the way inwards is wrong once for each robot.
      for (const x of [-0.8, 0, 0.8]) {
        const standing: Standing[] = [
          { team: 'blue', at: [x - 0.27, 0, 0.75] },
          { team: 'red', at: [x + 0.27, 0, 0.75] },
        ];
        // The referee reports a hit at the middle of the robot that pays.
        const { at } = standing.find((robot) => robot.team === team)!;
        effects.reset('blue');
        show({ kind: 'penalty', team, points: -100, rule: 'P-HIT', at });
        const [card] = draw(STEP, top, standing);
        expect(card).toMatchObject({ kind: 'penalty', team, word, text: '\u2212100' });
        expect(Math.sign(card!.x - card!.target!.x), `at ${x}`).toBe(side);
      }
    },
  );

  it("news behind the camera shows at the edge, but the opponent's does not", () => {
    const loss = { kind: 'loss', points: -50, rule: 'P-LOOSE', at: [-1.4, 0, 3] } as const;
    show({ ...loss, team: 'red' });
    expect(draw()).toEqual([]);
    show(loss);
    const [text] = draw();
    expect(text!.x - text!.halfWidth).toBeGreaterThanOrEqual(0);
    expect(text!.y + text!.halfHeight).toBeLessThanOrEqual(HEIGHT);
  });

  it('own news below the picture stays at the lower edge while the robot drives', () => {
    const loss = { kind: 'loss', points: -50, rule: 'P-LOOSE' } as const;
    show({ ...loss, at: [0, 0, 0.6] }, { ...loss, at: [0.3, 0, 0.6] });
    for (let z = 0; z < 0.8; z += 0.02) {
      const signs = draw(STEP, cameraAt([0, 0.6, z], [0, 0, z - 1.2], 45));
      expect(signs).toHaveLength(2);
      for (const { y, target } of signs) {
        if (target!.y > HEIGHT) expect(y).toBeGreaterThan(HEIGHT * 0.6);
      }
    }
  });

  it('news that waited at the edge goes to its place when another camera shows it', () => {
    const loss = { kind: 'loss', points: -50, rule: 'P-LOOSE' } as const;
    show({ ...loss, at: [0, 0, 0.6] }, { ...loss, at: [0.3, 0, 0.6] });
    after(0.4, cameraAt([0, 0.6, 0], [0, 0, -1.2], 45));
    const signs = draw(STEP, cameraAt([0, 2, 2.6], [0, 0, 0.6], 45));
    for (const { y, target } of signs) expect(Math.abs(y - target!.y)).toBeLessThan(100);
  });

  it('stands still during a pause and goes on after it', () => {
    show({ at: container(blues[0]!) });
    const before = after(0.3)[0]!;
    effects.pause(true);
    expect(after(5)).toEqual([before]);
    effects.pause(false);
    expect(after(LASTS.gain - 0.35)).toHaveLength(1);
    expect(after(0.1)).toEqual([]);
  });

  it('old news is gone after a hidden tab, also when the match was paused', () => {
    for (const paused of [false, true]) {
      effects.reset('blue');
      show({ at: container(blues[0]!) });
      effects.pause(paused);
      expect(draw(60)).toEqual([]);
      effects.pause(false);
      expect(after(0.1)).toEqual([]);
    }
  });

  it('a new match begins without the news of the old one, and is not paused', () => {
    show({ at: container(blues[0]!) });
    effects.pause(true);
    effects.reset('red');
    expect(draw()).toEqual([]);
    show({ at: container(blues[0]!) });
    expect(after(0.1)[0]).toMatchObject({ word: 'BOT' });
    expect(after(1)).toEqual([]);
  });

  it('only fades for players who asked for less motion', () => {
    calm = true;
    show({ at: container(blues[0]!) });
    const course = Array.from({ length: 50 }, () => draw()[0]!);
    expect(new Set(course.map(({ y, height }) => `${y} ${height}`)).size).toBe(1);
  });

  it('numbers of pieces keep clear of everything that a replay lays over the picture', () => {
    const edges = {
      ...{ top: 0, bottom: 0.17, left: 0, right: 0.3 },
      corners: {
        topLeft: { width: 0.4, height: 0.1 },
        bottomLeft: { width: 0.32, height: 0.13 },
        bottomRight: { width: 0.2, height: 0.1 },
      },
    };
    // From above, over all of the field: pieces lie under the list and under the card as well.
    const pieces = [-1.6, -0.8, 0, 0.8, 1.6].flatMap((x) =>
      [-1.5, 0, 1.5].map((z): Counted => {
        const at: Vec3 = [x, 0.02, z];
        return { at, rims: [-0.04, 0.04].map((side): Vec3 => [x + side, 0.02, z + side]) };
      }),
    );
    effects.count(pieces, null, edges, top, WIDTH, HEIGHT, 1);
    expect(painter.counts).toHaveLength(pieces.length);
    for (const { x, y, height } of painter.counts) {
      const half = PLATE * height;
      expect(x + half).toBeLessThan(0.7 * WIDTH);
      expect(y + half).toBeLessThan(0.83 * HEIGHT);
      expect(x - half > 0.32 * WIDTH || y + half < 0.7 * HEIGHT).toBe(true);
      expect(x - half > 0.4 * WIDTH || y - half > 0.1 * HEIGHT).toBe(true);
      expect(x + half < 0.5 * WIDTH || y + half < 0.73 * HEIGHT).toBe(true);
    }
  });
});
