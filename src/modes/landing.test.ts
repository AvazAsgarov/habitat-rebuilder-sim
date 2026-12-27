import { describe, expect, test } from 'vitest';
import { fromAxisAngle, IDENTITY } from '../shared/math';
import { BLOCK, CONE, type PieceKind } from '../spec/pieces';
import { GRAVITY } from '../spec/units';
import { landedBy, type Recorded } from './landing';

const LET_GO = 10;

interface Falling {
  readonly kind: PieceKind;
  /** Of its middle, where it comes to lie and how far above that it begins. */
  readonly ground: number;
  readonly drop: number;
  readonly from?: number;
  /** So many seconds after the decision a hand takes it up again. */
  readonly lifted?: number;
}

/** Pieces that fall one after the other, as the recording shows them. */
const recorded = (pieces: readonly Falling[], end = 60): Recorded => ({
  kinds: pieces.map(({ kind }) => kind),
  end,
  sceneAt(time) {
    const poses = pieces.flatMap(({ ground, drop, from = LET_GO, lifted = Infinity }) => {
      const fallen = (GRAVITY / 2) * Math.max(0, time - from) ** 2;
      const height = time > LET_GO + lifted ? 0.25 : Math.max(0, drop - fallen);
      return [0, ground + height, 0, ...IDENTITY];
    });
    return { pieces: new Float32Array(poses), robots: [] };
  },
});
const flat: Falling = { kind: 'block', ground: BLOCK.height / 2, drop: 0 };
const secondsFor = (drop: number): number => Math.sqrt((2 * drop) / GRAVITY);

describe('a loose piece', () => {
  test('that lies already is seen at once', () => {
    expect(landedBy([0], LET_GO, recorded([flat]))).toBe(LET_GO);
  });

  test('that the hand lets go of is seen when it has landed', () => {
    const fall = secondsFor(0.3);
    const landed = landedBy([0], LET_GO, recorded([{ ...flat, drop: 0.3 }])) - LET_GO;
    expect(landed).toBeGreaterThan(fall - 0.02);
    expect(landed).toBeLessThan(fall + 0.02);
  });

  test('that falls from very high is not waited for longer than a second', () => {
    expect(landedBy([0], LET_GO, recorded([{ ...flat, drop: 10 }]))).toBeCloseTo(LET_GO + 1);
  });

  test('that lies on something else has landed as well', () => {
    expect(landedBy([0], LET_GO, recorded([{ ...flat, ground: 0.12 }]))).toBe(LET_GO);
  });

  test('that is lifted again is seen on the floor, and not in the hand', () => {
    const landed = landedBy([0], LET_GO, recorded([{ ...flat, drop: 0.2, lifted: 0.7 }])) - LET_GO;
    expect(landed).toBeGreaterThan(secondsFor(0.2) - 0.02);
    expect(landed).toBeLessThan(secondsFor(0.2) + 0.02);
  });

  test('that a robot presses into the floor later on lay there before', () => {
    const { sceneAt, ...rest } = recorded([flat]);
    const pressed: Recorded = {
      ...rest,
      sceneAt(time) {
        const scene = sceneAt(time);
        if (time > LET_GO + 0.5) scene.pieces[1]! -= 0.006;
        return scene;
      },
    };
    expect(landedBy([0], LET_GO, pressed)).toBe(LET_GO);
  });

  test('is not looked for after the end of the recording', () => {
    const high = recorded([{ ...flat, drop: 5 }], LET_GO + 0.1);
    expect(landedBy([0], LET_GO, high)).toBeCloseTo(LET_GO + 0.1);
    expect(landedBy([0], LET_GO, recorded([flat], LET_GO))).toBe(LET_GO);
  });
});

test('of several pieces the last one has to land', () => {
  const all = recorded([flat, { ...flat, drop: 0.1 }, { ...flat, drop: 0.3, from: LET_GO + 0.1 }]);
  const landed = landedBy([0, 1, 2], LET_GO, all) - LET_GO;
  expect(landed).toBeGreaterThan(0.1 + secondsFor(0.3) - 0.02);
  // The others are none of its business.
  expect(landedBy([0], LET_GO, all)).toBe(LET_GO);
});

test('when the first piece is lifted again before the last one lies, the last one counts', () => {
  const all = recorded([
    { ...flat, drop: 0.1, lifted: 0.3 },
    { ...flat, drop: 0.1, from: LET_GO + 0.4 },
  ]);
  const landed = landedBy([0, 1], LET_GO, all) - LET_GO;
  expect(landed).toBeGreaterThan(0.4 + secondsFor(0.1) - 0.02);
  expect(landed).toBeLessThan(0.4 + secondsFor(0.1) + 0.02);
});

test('a cone that tips over on the floor has landed, although its middle still sinks', () => {
  // On its side it lies on the edge of its base and on its rounded tip.
  const lying = Math.PI / 2 + Math.asin((CONE.radius - CONE.tipRadius) / CONE.height);
  const poses = {
    before: [0, CONE.height / 2, 0, ...IDENTITY],
    after: [0, CONE.radius / 2 + CONE.tipRadius / 2, 0, ...fromAxisAngle([1, 0, 0], lying)],
  };
  const cone: Recorded = {
    ...{ kinds: ['cone'], end: 60 },
    sceneAt: (time) => ({
      pieces: new Float32Array(poses[time < LET_GO + 0.2 ? 'before' : 'after']),
      robots: [],
    }),
  };
  expect(landedBy([0], LET_GO, cone)).toBe(LET_GO);
});
