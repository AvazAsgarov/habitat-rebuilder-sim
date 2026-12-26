/** What the small drawings of the rules are made of, true to scale. A ring is round every mistake. */
import { CONTAINER, PLAN, type PlanRect } from '../../spec/field';
import { BLOCK, CONE } from '../../spec/pieces';
import { INCH } from '../../spec/units';

/** All drawings have this shape, whatever they show. */
const [WIDE, HIGH] = [3, 2];

export const picture = (left: number, top: number, width: number, ...shapes: string[]): string =>
  `<svg class="rule-picture" viewBox="${left} ${top} ${width} ${(width * HIGH) / WIDE}" aria-hidden="true" focusable="false">${shapes.join('')}</svg>`;

export const box = (name: string, x: number, y: number, width: number, height: number): string =>
  `<rect class="${name}" x="${x}" y="${y}" width="${width}" height="${height}"/>`;

export const path = (name: string, d: string): string => `<path class="${name}" d="${d}"/>`;

export const ring = (x: number, y: number, radius: number): string =>
  `<circle class="ring" cx="${x}" cy="${y}" r="${radius}"/>`;

/** `size` is the height of the letters, in the unit of the drawing. */
export const words = (x: number, y: number, size: number, text: string): string =>
  `<text x="${x}" y="${y}" font-size="${size}">${text}</text>`;

/* From above, in inches of the field plan */

export const area = (name: string, { x0, x1, y0, y1 }: PlanRect): string =>
  box(name, x0, y0, x1 - x0, y1 - y0);

export const tapes = area('blue-tape', PLAN.blueTape) + area('red-tape', PLAN.redTape);

const [LONG, BROAD] = [15, 11.8];
/** From the middle of a robot to its front, to its axles and to its wheels at the side. */
export const [FRONT, AXLE, TRACK] = [LONG / 2, 5.4, 7.3];

/** The part that has to stay on its side: the frame with the wheels. */
export const drivetrain = (): string =>
  [-AXLE, AXLE]
    .flatMap((along) =>
      [-TRACK, TRACK].map((aside) => box('dark', along - 1.9, aside - 0.9, 3.8, 1.8)),
    )
    .join('') + box('body', -LONG / 2, -BROAD / 2, LONG, BROAD);

export const at = (name: string, x: number, y: number, ...shapes: string[]): string =>
  `<g class="${name}" transform="translate(${x} ${y})">${shapes.join('')}</g>`;

/** It hangs over everything, so where it is costs nothing. */
export const ARM =
  box('arm', -2, -1.4, 13, 2.8) + path('arm', 'M10 -2.6h4v1.2h-2.6v2.8h2.6v1.2h-4z');

/** A robot from above. It looks to the right, or to the left with `looks` -1. */
export const robot = (team: 'blue' | 'red', x: number, y: number, looks: 1 | -1 = 1): string =>
  `<g class="robot-${team}" transform="translate(${x} ${y}) scale(${looks} 1)">${drivetrain()}${ARM}</g>`;

export const pieceFromAbove = (name: string, x: number, y: number): string =>
  `<circle class="${name}" cx="${x}" cy="${y}" r="${BLOCK.radius / INCH}"/>`;

export const way = (d: string): string => path('way', d);

/** The point of an arrow. It looks to the right, or to the left with `looks` -1. */
export const arrow = (x: number, y: number, looks: 1 | -1, size = 2): string =>
  path('arrow', `M${x} ${y}l${-looks * size} ${-size * 0.6}v${size * 1.2}z`);

/* From the side, in millimetres above the floor */

const mm = (metres: number): number => metres * 1000;
export const [BLOCK_R, BLOCK_H] = [mm(BLOCK.radius), mm(BLOCK.height)];
export const [CONE_R, CONE_H] = [mm(CONE.radius), mm(CONE.height)];
export const [RIM, FLOOR, DEEP] = [
  CONTAINER.topLength,
  CONTAINER.bottomLength,
  CONTAINER.height,
].map(mm) as [number, number, number];

export const block = (name: string, x: number, foot = 0): string =>
  box(name, x - BLOCK_R, -foot - BLOCK_H, 2 * BLOCK_R, BLOCK_H);

export const cone = (name: string, x: number, foot = 0): string =>
  path(name, `M${x - CONE_R} ${-foot}h${2 * CONE_R}L${x + 5} ${4 - foot - CONE_H}q-5 -8 -10 0z`);

export const tree = (name: string, x: number, foot = 0): string =>
  block(name, x, foot) + block(name, x, foot + BLOCK_H) + cone(name, x, foot + 2 * BLOCK_H);

/** Cut open, so that what stands in it can be seen. */
export const container = (x = 0, team: 'blue' | 'red' = 'blue'): string =>
  path(
    `container ${team}`,
    `M${x - RIM / 2 - 12} ${-DEEP}h12L${x - FLOOR / 2} 0h${FLOOR}L${x + RIM / 2} ${-DEEP}h12`,
  );

export const ground = (left: number, width: number): string =>
  path('ground', `M${left} 2h${width}`);

/** A hand from the side that holds what lies between the heights `foot` and `top`. */
export function gripper(foot: number, top: number, x = 0): string {
  const finger = (side: 1 | -1): string =>
    path(
      'arm',
      `M${x + side * BLOCK_R} ${-top - 30}v${top - foot + 22}h${side * 13}v${foot - top - 22}z`,
    );
  return (
    path('arm', `M${x - 14} ${-top - 90}h28v60h-28z`) +
    path('arm', `M${x - 58} ${-top - 44}h116v16h-116z`) +
    finger(1) +
    finger(-1)
  );
}

/** The clock of the match when time is up. */
export const clock = (x: number, y: number): string =>
  box('plate', x - 46, y - 24, 92, 48) + words(x, y + 13, 36, '0:00');
