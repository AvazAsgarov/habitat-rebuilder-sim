/** Each penalty as a small drawing. What costs the points is red and has a ring round it. */
import { PLAN } from '../../spec/field';
import { MAX_CARRIED, type PenaltyId } from '../../spec/rules';
import { svg } from './dom';
import {
  ARM,
  at,
  AXLE,
  block,
  BLOCK_H,
  BLOCK_R,
  box,
  clock,
  container,
  drivetrain,
  FLOOR,
  FRONT,
  gripper,
  ground,
  path,
  picture,
  pieceFromAbove,
  ring,
  robot,
  tapes,
  TRACK,
  tree,
  way,
} from './drawing-kit';

/** Four fingers and a thumb that take hold of something on their left. */
const hand = (x: number, y: number, looks: 1 | -1): string => {
  const fingers = [-4.2, -1.4, 1.4, 4.2].map((at) => `M4 ${at}H-3.4`).join('');
  const shape = `${fingers}M5 5.5 1.5 9`;
  return (
    `<g class="hand" transform="translate(${x} ${y}) scale(${looks} 1)">` +
    `${box('sleeve', 11, -5, 14, 10)}<path class="edge" d="${shape}"/>${box('palm', 3, -6, 8, 12)}<path class="skin" d="${shape}M7 -4V4"/></g>`
  );
};

/** What of a drawing lies to the right of a line. */
const rightOf = (x: number, shapes: string): string =>
  `<svg x="${x}" y="0" width="50" height="141" viewBox="${x} 0 50 141">${shapes}</svg>`;

/** The stack in a hand, with one piece too many, high above the floor. */
function carried(): string {
  const foot = 34;
  const levels = Array.from({ length: MAX_CARRIED }, (_, level) => level + 1);
  return (
    gripper(foot, foot + (MAX_CARRIED + 1) * BLOCK_H) +
    levels.map((level) => block('piece', 0, foot + level * BLOCK_H)).join('') +
    block('too-much', 0, foot) +
    ring(0, -foot - BLOCK_H / 2, 50)
  );
}

/** Time is up, and a hand still holds a piece. */
export const heldPiece = (): string =>
  picture(
    ...([-140, -200, 344] as const),
    gripper(66, 66 + BLOCK_H),
    block('too-much', 0, 66),
    ground(-140, 344),
    ring(0, -66 - BLOCK_H / 2, 50),
    clock(130, -150),
  );

/** This close to the end of a container a piece touches the wall. */
const TOUCHING = FLOOR / 2 - BLOCK_R;
/** Both tapes are free. Only behind the second one begins the other side. */
const BORDER = PLAN.redTape.x1;
/** The middle of a robot whose front wheels are on the wrong side. */
const CROSSED = BORDER - FRONT + 5;

const DRAWINGS: Record<PenaltyId, () => string> = {
  'P-CROSS': () =>
    picture(
      ...([52, 21, 42] as const),
      tapes,
      at('robot-blue', CROSSED, 35, drivetrain()),
      rightOf(BORDER, at('robot-blue too-far', CROSSED, 35, drivetrain())),
      at('robot-blue', CROSSED, 35, ARM),
      ring(CROSSED + AXLE, 35 - TRACK, 3.6) + ring(CROSSED + AXLE, 35 + TRACK, 3.6),
      way('M52 35h10'),
    ),
  'P-TOUCH': () => picture(-21, -14, 42, robot('blue', -1, 0), hand(7.5, 0, 1), hand(-9.5, 0, -1)),
  'P-CARRY': () => picture(-172, -218, 344, carried(), ground(-172, 344)),
  'P-FIELD': () =>
    picture(
      ...([41, 14, 36] as const),
      tapes,
      pieceFromAbove('piece', 47, 20),
      pieceFromAbove('piece', 50.5, 31),
      pieceFromAbove('piece', 57, 20.5),
      pieceFromAbove('too-much', 61.5, 29.5),
      ring(61.5, 29.5, 3.2),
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
      ...([-206, -207, 366] as const),
      tree('piece', -90),
      container(-40),
      block('too-much', 107),
      ground(-206, 366),
      ring(107, -BLOCK_H / 2, 44),
    ),
  'P-HELD': () => heldPiece(),
  'P-WALL': () =>
    picture(
      ...([-174, -207, 348] as const),
      tree('piece', -TOUCHING),
      container(),
      ground(-174, 348),
      ring(-FLOOR / 2, -BLOCK_H / 2, 24),
    ),
  'P-TREE': () =>
    picture(
      ...([-174, -207, 348] as const),
      tree('piece', -BLOCK_R),
      tree('piece', BLOCK_R),
      container(0, 'red'),
      ground(-174, 348),
      ring(0, -BLOCK_H, 30),
    ),
};

export const rulePicture = (id: PenaltyId): SVGSVGElement => svg(DRAWINGS[id]());
