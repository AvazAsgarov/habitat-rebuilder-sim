import { Matrix4, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { OcclusionBake, type Solid } from './occlusion';

const box = (x: number): Solid => ({
  toPart: new Matrix4().makeTranslation(x, 0.05, 0),
  toLocal: new Matrix4().makeTranslation(-x, -0.05, 0),
  half: new Vector3(0.02, 0.05, 0.05),
});

/** Points on a floor between and beside two walls, all looking up. */
const positions = Array.from({ length: 60 }, (_, i) => [i * 0.004, 0, 0]).flat();
const normals = Array.from({ length: 60 }, () => [0, 1, 0]).flat();
const bake = (): OcclusionBake => new OcclusionBake(positions, normals, [box(0), box(0.1)]);

describe('soft shade', () => {
  it('is dark between two walls and light far from them', () => {
    const shade = bake();
    expect(shade.work(Infinity)).toBe(true);
    expect(shade.light[12]).toBeLessThan(0.7);
    expect(shade.light[59]).toBeGreaterThan(0.95);
  });

  it('comes out the same in small portions, and no portion does all the preparing', () => {
    const [once, slowly] = [bake(), bake()];
    once.work(Infinity);
    let portions = 1;
    while (!slowly.work(1)) portions++;
    expect(slowly.light).toEqual(once.light);
    // One for each of the two walls, and one for each point.
    expect(portions).toBe(2 + 60);
  });
});
