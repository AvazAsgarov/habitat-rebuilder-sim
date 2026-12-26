/** Every plan has a colour and a shape of its own, for whoever cannot tell the colours apart. */
import type { BuildingPlan } from '../../control/bot';
import { svg } from './dom';

/** Outlines around 0 0 that look equally large. The radius is 1. */
const SHAPES: Record<BuildingPlan, readonly (readonly [number, number])[] | 'round'> = {
  'tree-by-tree': [
    [0, -1.25],
    [1.2, 0.85],
    [-1.2, 0.85],
  ],
  'blocks-first': [
    [-0.95, -0.95],
    [0.95, -0.95],
    [0.95, 0.95],
    [-0.95, 0.95],
  ],
  'nearest-first': 'round',
};

export function planShape(plan: BuildingPlan, x: number, y: number, radius: number): string {
  const shape = SHAPES[plan];
  const put = (n: number): string => n.toFixed(1);
  if (shape === 'round') {
    const r = put(1.05 * radius);
    return `M${put(x - 1.05 * radius)} ${put(y)}a${r} ${r} 0 1 0 ${put(2.1 * radius)} 0a${r} ${r} 0 1 0 ${put(-2.1 * radius)} 0Z`;
  }
  const corners = shape.map(
    ([right, down]) => `${put(x + right * radius)} ${put(y + down * radius)}`,
  );
  return `M${corners.join('L')}Z`;
}

export const planMark = (plan: BuildingPlan): SVGSVGElement =>
  svg(
    `<svg class="plan-mark" viewBox="-8 -8 16 16" data-plan="${plan}" aria-hidden="true" focusable="false"><path d="${planShape(plan, 0, 0, 5.5)}"/></svg>`,
  );
