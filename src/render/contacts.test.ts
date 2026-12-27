import { describe, expect, it } from 'vitest';
import { fromAxisAngle, fromHeading, multiply, rotate, type Vec3 } from '../shared/math';
import { BLOCK, CONE, pieceHeight, pieceRadius, type PieceKind } from '../spec/pieces';
import { pieceSpot } from './contacts';
import type { Spot } from './decals';

const FLOOR = (): number => 0;
const DEGREE = Math.PI / 180;
/** How far a cone leans over when it lies on its side: its base is wider than its tip. */
const RESTS = 90 + Math.asin((CONE.radius - CONE.tipRadius) / CONE.height) / DEGREE;

/** A piece that leans over by so many degrees, its head towards this heading, just above the mat. */
function leaning(kind: PieceKind, degrees: number, heading = 0, rise = 0): Spot {
  const rotation = multiply(fromHeading(heading), fromAxisAngle([0, 0, 1], -degrees * DEGREE));
  const [half, foot] = [pieceHeight(kind) / 2, pieceRadius(kind)];
  const head = kind === 'cone' ? CONE.tipRadius : foot;
  const [up, side] = [Math.cos(degrees * DEGREE), Math.abs(Math.sin(degrees * DEGREE))];
  const y = Math.max(half * up + foot * side, head * side - half * up) + rise;
  return pieceSpot(kind, { position: [0.3, y, 0.8], rotation }, FLOOR);
}

/** The place on the mat so far along the line of a spot. */
function along({ x, y, z, heading }: Spot, far: number): Vec3 {
  const [dx, , dz] = rotate(fromHeading(heading), [1, 0, 0]);
  return [x + dx * far, y, z + dz * far];
}

describe('the dark spot below a piece', () => {
  it.each(['block', 'cone'] as const)('is round below a standing %s', (kind) => {
    const spot = leaning(kind, 0);
    for (const [beside, least, most] of [
      [-0.003, 0.5, 0.55],
      [0.004, 0.1, 0.4],
      [0.013, 0, 0.001],
    ] as const) {
      const around = Array.from({ length: 24 }, (_, i) => {
        const [x, , z] = rotate(fromHeading(i * 15 * DEGREE), [pieceRadius(kind) + beside, 0, 0]);
        return darkness(spot, 0.3 + x, 0.8 + z);
      });
      expect(Math.max(...around) - Math.min(...around)).toBeLessThan(1e-9);
      expect(around[0]).toBeGreaterThanOrEqual(least);
      expect(around[0]).toBeLessThanOrEqual(most + 1e-9);
    }
  });

  it('is long below a lying cone, from its base to its tip', () => {
    for (const heading of [0, 1, -2]) {
      const spot = leaning('cone', RESTS, heading);
      const ends = [along(spot, 0), along(spot, spot.length)].map(
        ([x, , z]) => (x - 0.3) * Math.cos(heading) - (z - 0.8) * Math.sin(heading),
      );
      expect(Math.min(...ends)).toBeCloseTo(-CONE.height / 2, 2);
      expect(Math.max(...ends)).toBeCloseTo(CONE.height / 2, 2);
      expect(spot.disc).toBeLessThan(0.002);
      // It touches at both ends, and it is wide at the base and narrow at the tip.
      expect(spot.strength[1]).toBeCloseTo(spot.strength[0], 2);
      const [tip, base] = [Math.min(spot.reach[2], spot.reach[3]), Math.max(...spot.reach)];
      expect(base).toBeGreaterThan(2 * tip);
    }
  });

  it('is a short line below a block on its edge, and ends soon behind its flat sides', () => {
    const spot = leaning('block', 90);
    expect(spot.length).toBeCloseTo(BLOCK.height, 2);
    const [behind, ahead, ...beside] = spot.reach;
    expect(Math.max(behind, ahead)).toBeLessThan(0.02);
    expect(Math.min(...beside)).toBeGreaterThan(BLOCK.radius);
  });

  it('is darkest at the end that touches the ground', () => {
    const [foot, head] = leaning('cone', 60).strength;
    expect(foot).toBeCloseTo(leaning('cone', 0).strength[0], 3);
    expect(head).toBeLessThan(0.7 * foot);
  });

  it.each([0, 45, 90, 180])('gets paler and wider as a piece is lifted, at %i degrees', (tilt) => {
    const spots = [0, 0.03, 0.06, 0.2].map((rise) => leaning('cone', tilt, 0, rise));
    spots.slice(1).forEach((spot, i) => {
      expect(spot.strength[0]).toBeLessThan(spots[i]!.strength[0]);
      expect(spot.reach[2]).toBeGreaterThan(spots[i]!.reach[2]);
    });
    expect(spots[3]!.strength).toEqual([0, 0]);
  });

  it.each(['block', 'cone'] as const)('changes without a jump while a %s falls over', (kind) => {
    // What only changes fast changes less in a smaller step. A jump does not.
    const STEP = 0.05;
    /** How dark it is at places round the piece, worked out as the graphics card does it. */
    const seen = (tilt: number): number[] => {
      const spot = leaning(kind, tilt);
      return Array.from({ length: 41 * 5 }, (_, i) =>
        darkness(spot, 0.2 + (i % 41) * 0.005, 0.76 + Math.floor(i / 41) * 0.02),
      );
    };
    let now = seen(0);
    let most = 0;
    for (let tilt = STEP; tilt < 180; tilt += STEP) {
      const next = seen(tilt);
      most = Math.max(most, ...now.map((value, i) => Math.abs(value - next[i]!)));
      now = next;
    }
    expect(most).toBeLessThan(0.02);
  });
});

/** The same sum as in the shader of ContactShadows. */
function darkness(spot: Spot, x: number, z: number): number {
  const [c, s] = [Math.cos(spot.heading), Math.sin(spot.heading)];
  const [ahead, side] = [(x - spot.x) * c - (z - spot.z) * s, (x - spot.x) * s + (z - spot.z) * c];
  const fade = (a: number, b: number): number => {
    const t = Math.max(0, 1 - Math.hypot(a, b));
    return t * t * (0.35 + 0.65 * t);
  };
  const [behind, front, first, last] = spot.reach;
  const off = Math.max(1 - spot.disc / Math.max(Math.hypot(ahead, side), 1e-5), 0);
  const disc = spot.strength[0] * fade((ahead * off) / behind, (side * off) / first);
  const t = Math.min(1, Math.max(0, ahead / Math.max(spot.length, 1e-5)));
  const over = ahead - t * spot.length;
  const strength = spot.strength[0] + (spot.strength[1] - spot.strength[0]) * t;
  const beside = Math.max(Math.abs(side) - spot.halfWidth, 0) / (first + (last - first) * t);
  return Math.max(disc, strength * fade(over / (over < 0 ? behind : front), beside));
}
