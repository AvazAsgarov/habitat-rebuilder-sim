/** Each penalty as a small drawing, true to scale. What costs the points is red, and a ring is round a touch. */
import { BLOCK, CONE } from '../../spec/pieces';
import { CONTAINER, PLAN, type PlanRect } from '../../spec/field';
import type { PenaltyId } from '../../spec/rules';
import { INCH } from '../../spec/units';
import { svg } from './dom';

/** All drawings have this shape, whatever they show. */
const [WIDE, HIGH] = [3, 2];

const picture = (left: number, top: number, width: number, ...shapes: string[]): string =>
  `<svg class="rule-picture" viewBox="${left} ${top} ${width} ${(width * HIGH) / WIDE}" aria-hidden="true" focusable="false">${shapes.join('')}</svg>`;

const box = (name: string, x: number, y: number, width: number, height: number): string =>
  `<rect class="${name}" x="${x}" y="${y}" width="${width}" height="${height}"/>`;

const path = (name: string, d: string): string => `<path class="${name}" d="${d}"/>`;

const ring = (x: number, y: number, radius: number): string =>
  `<circle class="ring" cx="${x}" cy="${y}" r="${radius}"/>`;

/* From above, in inches of the field plan */

const area = (name: string, { x0, x1, y0, y1 }: PlanRect): string =>
  box(name, x0, y0, x1 - x0, y1 - y0);

const tapes = area('blue-tape', PLAN.blueTape) + area('red-tape', PLAN.redTape);

const [LONG, BROAD] = [15, 11.8];

/** The part that has to stay on its side: the frame with the wheels. */
const drivetrain = (): string =>
  [-5.4, 5.4]
    .flatMap((along) => [-7.3, 7.3].map((aside) => box('dark', along - 1.9, aside - 0.9, 3.8, 1.8)))
    .join('') + box('body', -LONG / 2, -BROAD / 2, LONG, BROAD);

const at = (name: string, x: number, y: number, ...shapes: string[]): string =>
  `<g class="${name}" transform="translate(${x} ${y})">${shapes.join('')}</g>`;

/** It hangs over everything, so where it is costs nothing. */
const ARM = box('arm', -2, -1.4, 13, 2.8) + path('arm', 'M10 -2.6h4v1.2h-2.6v2.8h2.6v1.2h-4z');

/** A robot from above. It looks to the right. */
const robot = (team: 'blue' | 'red', x: number, y: number): string =>
  at(`robot-${team}`, x, y, drivetrain(), ARM);

/** What of a drawing lies to the right of a line. */
const rightOf = (x: number, shapes: string): string =>
  `<svg x="${x}" y="0" width="50" height="141" viewBox="${x} 0 50 141">${shapes}</svg>`;

const pieceFromAbove = (name: string, x: number, y: number): string =>
  `<circle class="${name}" cx="${x}" cy="${y}" r="${BLOCK.radius / INCH}"/>`;

const way = (d: string): string => path('way', d);

/** Four fingers and a thumb that take hold of something on their left. */
const hand = (x: number, y: number, looks: 1 | -1): string => {
  const fingers = [-4.2, -1.4, 1.4, 4.2].map((at) => `M4 ${at}H-3.4`).join('');
  const shape = `${fingers}M5 5.5 1.5 9`;
  return (
    `<g class="hand" transform="translate(${x} ${y}) scale(${looks} 1)">` +
    `${box('sleeve', 11, -5, 14, 10)}<path class="edge" d="${shape}"/>${box('palm', 3, -6, 8, 12)}<path class="skin" d="${shape}M7 -4V4"/></g>`
  );
};

/* From the side, in millimetres above the floor */

const mm = (metres: number): number => metres * 1000;
const [BLOCK_R, BLOCK_H] = [mm(BLOCK.radius), mm(BLOCK.height)];
const [CONE_R, CONE_H] = [mm(CONE.radius), mm(CONE.height)];
const [RIM, FLOOR, DEEP] = [CONTAINER.topLength, CONTAINER.bottomLength, CONTAINER.height].map(
  mm,
) as [number, number, number];

const block = (name: string, x: number, foot = 0): string =>
  box(name, x - BLOCK_R, -foot - BLOCK_H, 2 * BLOCK_R, BLOCK_H);

const cone = (name: string, x: number, foot = 0): string =>
  path(name, `M${x - CONE_R} ${-foot}h${2 * CONE_R}L${x + 5} ${4 - foot - CONE_H}q-5 -8 -10 0z`);

const tree = (name: string, x: number): string =>
  block(name, x) + block(name, x, BLOCK_H) + cone(name, x, 2 * BLOCK_H);

/** Cut open, so that what stands in it can be seen. */
const container = (x = 0): string =>
  path(
    'container',
    `M${x - RIM / 2 - 12} ${-DEEP}h12L${x - FLOOR / 2} 0h${FLOOR}L${x + RIM / 2} ${-DEEP}h12`,
  );

const ground = (left: number, width: number): string => path('ground', `M${left} 2h${width}`);

/** The stack in a hand, with one piece too many, high above the floor. */
function carried(): string {
  const foot = 34;
  const top = foot + 4 * BLOCK_H;
  const finger = (side: 1 | -1): string =>
    path(
      'arm',
      `M${side * BLOCK_R} ${-top - 30}v${top - foot + 22}h${side * 13}v${foot - top - 22}z`,
    );
  const blocks = [1, 2, 3].map((level) => block('piece', 0, foot + level * BLOCK_H));
  return (
    path('arm', `M-14 ${-top - 90}h28v60h-28z`) +
    path('arm', `M-58 ${-top - 44}h116v16h-116z`) +
    finger(1) +
    finger(-1) +
    blocks.join('') +
    block('too-much', 0, foot)
  );
}

/** This close to the end of a container a piece touches the wall. */
const TOUCHING = FLOOR / 2 - BLOCK_R;
const BORDER = PLAN.redTape.x0;
/** The middle of a robot whose front is on the wrong side. */
const CROSSED = BORDER - 1;

const DRAWINGS: Record<PenaltyId, () => string> = {
  'P-CROSS': () =>
    picture(
      ...([47, 21, 42] as const),
      tapes,
      at('robot-blue', CROSSED, 35, drivetrain()),
      rightOf(BORDER, at('robot-blue too-far', CROSSED, 35, drivetrain())),
      at('robot-blue', CROSSED, 35, ARM),
      path('border', `M${BORDER} 20v30`),
      way('M47 35h12'),
    ),
  'P-TOUCH': () => picture(-21, -14, 42, robot('blue', -1, 0), hand(7.5, 0, 1), hand(-9.5, 0, -1)),
  'P-CARRY': () => picture(-172, -218, 344, carried(), ground(-172, 344)),
  'P-HELD': () => picture(-172, -218, 344, carried(), ground(-172, 344)),
  'P-FIELD': () =>
    picture(
      ...([45, 14, 30] as const),
      tapes,
      pieceFromAbove('piece', 49.5, 19),
      pieceFromAbove('piece', 54.5, 28.5),
      pieceFromAbove('piece', 59.5, 18),
      pieceFromAbove('too-much', 63, 27),
    ),
  'P-HIT': () =>
    picture(
      ...([-25, -14, 42] as const),
      robot('red', 9.4, 1.5),
      robot('blue', -13, -1),
      way('M-25 -1h3'),
      path(
        'spark',
        'M1.6 -7.5l1.3 4 3.6-2.4-1.7 4 4 1-4 1.3 1.9 3.8-3.7-2.1-1.4 4.1-1.4-4.1-3.8 2 1.9-3.7-4.1-1.4 4.1-1.2-1.8-3.8 3.6 2.4z',
      ),
    ),
  'P-LOOSE': () =>
    picture(
      ...([-200, -222, 356] as const),
      tree('piece', -90),
      container(-40),
      block('too-much', 105),
      ground(-200, 356),
    ),
  'P-WALL': () =>
    picture(
      ...([-168, -213, 336] as const),
      tree('piece', -TOUCHING),
      container(),
      ground(-168, 336),
      ring(-FLOOR / 2, -BLOCK_H / 2, 24),
    ),
  'P-TREE': () =>
    picture(
      ...([-168, -213, 336] as const),
      tree('piece', -BLOCK_R),
      tree('piece', BLOCK_R),
      container(),
      ground(-168, 336),
      ring(0, -BLOCK_H, 30),
    ),
};

export const rulePicture = (id: PenaltyId): SVGSVGElement => svg(DRAWINGS[id]());
