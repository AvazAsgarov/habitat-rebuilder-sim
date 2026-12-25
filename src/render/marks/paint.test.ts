import { describe, expect, it } from 'vitest';
import { courseOf, type Line } from '../../modes/ramp-run/course';
import type { Vec2 } from '../../shared/math';
import { BLOCK } from '../../spec/pieces';
import { BUMPER, PLAN, rectToWorld, TEAMS } from '../../spec/field';
import {
  cornersOf,
  directionsFor,
  readableFrom,
  tapeOf,
  wordOf,
  type LineMark,
  type Patch,
} from './paint';

/** Width of a word with capitals of one metre, a little more than the widest one has. */
const WIDE = 3.4;

const mark = (line: Line, label: LineMark['label']): LineMark => ({ kind: 'line', label, ...line });

const MARKS = TEAMS.flatMap((team) => {
  const { start, turn } = courseOf(team);
  return [mark(start, 'start'), mark(turn, 'turn'), mark(start, 'finish')];
});

const boundsOf = ({ middle, right, up }: Patch) => {
  const half = [0, 1].map((i) => Math.abs(right[i]!) + Math.abs(up[i]!)) as [number, number];
  return {
    minX: middle[0] - half[0],
    maxX: middle[0] + half[0],
    minZ: middle[1] - half[1],
    maxZ: middle[1] + half[1],
  };
};
const together = (patches: readonly Patch[]) => {
  const all = patches.map(boundsOf);
  return {
    minX: Math.min(...all.map(({ minX }) => minX)),
    maxX: Math.max(...all.map(({ maxX }) => maxX)),
    minZ: Math.min(...all.map(({ minZ }) => minZ)),
    maxZ: Math.max(...all.map(({ maxZ }) => maxZ)),
  };
};
const areaOf = ({ right, up }: Patch): number => 4 * Math.hypot(...right) * Math.hypot(...up);

describe.each(MARKS)('the tape of the $label line from $from', (line) => {
  const { from, to, label } = line;
  const patches = tapeOf(line);

  it('begins and ends where the line does, with its middle on it', () => {
    const { minX, maxX, minZ, maxZ } = together(patches);
    const [a, b] = [from[0], to[0]].sort((x, y) => x - y);
    expect([minX, maxX]).toEqual([expect.closeTo(a!, 5), expect.closeTo(b!, 5)]);
    expect((minZ + maxZ) / 2).toBeCloseTo(from[1], 5);
  });

  it('shows the exact place in black', () => {
    const black = patches.filter(({ look }) => look === 'black');
    if (label !== 'finish') {
      expect(black).toHaveLength(1);
      expect(Math.hypot(...black[0]!.up)).toBeLessThan(0.002);
      return;
    }
    // Every square touches the line with one edge, and half of them lie on each side.
    const beside = black.map(({ middle }) => middle[1] - from[1]);
    for (const [i, { up }] of black.entries()) {
      expect(Math.abs(beside[i]!)).toBeCloseTo(Math.hypot(...up), 5);
    }
    expect(black.reduce((sum, patch) => sum + areaOf(patch), 0)).toBeCloseTo(
      areaOf(patches[0]!) / 2,
      5,
    );
    expect(beside.some((way) => way > 0) && beside.some((way) => way < 0)).toBe(true);
  });

  it('has its word between itself and the bumper, on no other thing of the field', () => {
    const nursery = rectToWorld(PLAN.nursery);
    const half = BUMPER.width / 2;
    for (const reading of directionsFor(line)) {
      const word = boundsOf(wordOf(line, reading, WIDE));
      const tape = together(patches);
      if (label === 'turn') {
        // Whoever drives out reads it before the line, and stops early rather than late.
        expect(word.minZ).toBeGreaterThan(tape.maxZ);
        expect(word.maxZ).toBeLessThan(BUMPER.centerZ - half);
      } else {
        expect(word.maxZ).toBeLessThan(tape.minZ);
        expect(word.minZ).toBeGreaterThan(BUMPER.centerZ + half);
      }
      if (from[0] < 0) expect(word.maxX).toBeLessThan(nursery.minX);
      else expect(word.minX).toBeGreaterThan(nursery.maxX);
    }
  });

  it('shows its printed side', () => {
    const words = directionsFor(line).map((reading) => wordOf(line, reading, WIDE));
    for (const { right, up } of [...patches, ...words]) {
      // Seen from above, up is a quarter turn against the clock from right.
      expect(right[1] * up[0] - right[0] * up[1]).toBeGreaterThan(0);
      expect(right[0] * up[0] + right[1] * up[1]).toBeCloseTo(0, 9);
    }
  });
});

describe('the way a word lies', () => {
  const ways = directionsFor(MARKS[0]!);
  const rightAt = (degrees: number): Vec2 => {
    const angle = (degrees * Math.PI) / 180;
    return [Math.cos(angle), Math.sin(angle)];
  };
  const cosine = (a: Vec2, b: Vec2): number => a[0] * b[0] + a[1] * b[1];

  it('is never more than half a quarter turn away from the reader', () => {
    for (let degrees = 0; degrees < 360; degrees += 7) {
      const right = rightAt(degrees);
      const way = ways[readableFrom(right, ways, null)]!;
      expect(cosine(way, right)).toBeGreaterThan(Math.cos(Math.PI / 4) - 1e-9);
    }
  });

  it('changes only when another one is clearly better', () => {
    let now = readableFrom(rightAt(0), ways, null);
    let turns = 0;
    // Somebody whose view trembles around the angle between two ways.
    for (let i = 0; i < 40; i++) {
      const next = readableFrom(rightAt(45 + (i % 2 === 0 ? 4 : -4)), ways, now);
      if (next !== now) turns++;
      now = next;
    }
    expect(turns).toBe(0);
    expect(readableFrom(rightAt(80), ways, now)).not.toBe(now);
  });
});

describe('the tape around a goal', () => {
  const half = 2 * BLOCK.radius;
  const area = { minX: -0.9 - half, maxX: -0.9 + half, minZ: -1.7 - half, maxZ: -1.7 + half };
  const patches = cornersOf(area);

  it('leaves the goal itself free and touches its edges', () => {
    expect(patches).toHaveLength(8);
    for (const patch of patches) {
      const { minX, maxX, minZ, maxZ } = boundsOf(patch);
      const beside = Math.max(
        area.minX - maxX,
        minX - area.maxX,
        area.minZ - maxZ,
        minZ - area.maxZ,
      );
      expect(beside).toBeCloseTo(0, 9);
    }
  });

  it('lies inside of a large area, for there are walls and other tapes around it', () => {
    const planting = rectToWorld(PLAN.bluePlanting);
    const all = together(cornersOf(planting));
    for (const edge of ['minX', 'maxX', 'minZ', 'maxZ'] as const) {
      expect(all[edge]).toBeCloseTo(planting[edge], 9);
    }
  });

  it.each([
    ['a small', area],
    ['a large', rectToWorld(PLAN.redPlanting)],
  ])('never puts one piece of tape on another around %s goal', (_, goal) => {
    const all = cornersOf(goal);
    all.forEach((a, i) => {
      for (const b of all.slice(i + 1)) {
        const [p, q] = [boundsOf(a), boundsOf(b)];
        const x = Math.min(p.maxX, q.maxX) - Math.max(p.minX, q.minX);
        const z = Math.min(p.maxZ, q.maxZ) - Math.max(p.minZ, q.minZ);
        expect(Math.min(x, z)).toBeLessThan(1e-9);
      }
    });
  });
});
