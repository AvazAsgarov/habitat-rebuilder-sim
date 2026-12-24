import { describe, expect, it } from 'vitest';
import { SUN } from '../shade/palette';
import { BARS, BEAM, HALL, RISE, WINDOWS } from './windows';

/** The shader text as a function, so that the test checks what the graphics card gets. */
const beam = new Function(
  'p',
  `const { abs, floor, min } = Math;
  const clamp = (x, low, high) => Math.min(Math.max(x, low), high);
  const smoothstep = (low, high, x) => {
    const t = clamp((x - low) / (high - low), 0, 1);
    return t * t * (3 - 2 * t);
  };
  ${BEAM.replace(/\bfloat (?=\w+\()/g, 'function ')
    .replace(/\bfloat (?=\w+ =)/g, 'let ')
    .replace(/\b(float|vec2) /g, '')}
  return beam(p);`,
) as (p: { x: number; y: number }) => number;

/**
 * Follows the light back from the floor to the left wall, towards the sun that casts the shadows.
 * Returns the metres to the nearest edge of the glass, or a negative number beside every window.
 */
function insideGlass(x: number, z: number): number {
  const away = x - HALL.minX;
  const height = away * RISE;
  const side = z + (away * SUN[2]) / -SUN[0];
  const panes = WINDOWS.filter(({ corner, normal }) => corner[0] === HALL.minX && normal[0] === 1);
  return Math.max(
    ...panes.map(({ corner, width, height: tall }) =>
      Math.min(
        corner[2] - side,
        side - corner[2] + width,
        height - corner[1],
        corner[1] + tall - height,
      ),
    ),
  );
}

const floor: [number, number][] = [];
for (let x = HALL.minX + 0.1; x < HALL.maxX; x += 0.23) {
  for (let z = HALL.minZ + 0.1; z < HALL.maxZ; z += 0.23) floor.push([x, z]);
}

describe('sunlight on the floor of the hall', () => {
  it('comes from the side of the sun that casts the shadows of the robots', () => {
    expect(SUN[0]).toBeLessThan(0);
  });

  it('lies only where the light reaches the floor through a window', () => {
    const dark = floor.filter(([x, z]) => insideGlass(x, z) < -0.15);
    expect(dark.length).toBeGreaterThan(1000);
    for (const [x, z] of dark) expect(beam({ x, y: z }), `${x}, ${z}`).toBeCloseTo(0, 9);
  });

  it('fills every window, a little darker behind the bars', () => {
    const lit = floor.filter(([x, z]) => insideGlass(x, z) > 0.15);
    const light = lit.map(([x, z]) => beam({ x, y: z }));
    expect(lit.length).toBeGreaterThan(1000);
    expect(Math.min(...light)).toBeGreaterThanOrEqual(0);
    expect(light.filter((value) => value === 1).length / lit.length).toBeGreaterThan(0.7);
    expect(light.some((value) => value < 1 - BARS.width)).toBe(true);
  });
});
