/** The questions that the official rules leave open, each as a small drawing. */
import { PLAN } from '../../spec/field';
import type { ReadingId } from '../../spec/readings';
import { svg } from './dom';
import {
  area,
  arrow,
  at,
  AXLE,
  box,
  drivetrain,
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
  words,
} from './drawing-kit';
import { heldPiece } from './rule-pictures';

const { bumper, nursery, redTape } = PLAN;

/** Drives from the nursery to the containers, which is up in all drawings from above. */
const turned = (shapes: string): string => `<g transform="rotate(-90)">${shapes}</g>`;

/** With its right wheels it stands behind the line of the tapes. */
const [ASKEW_X, ASKEW_Y] = [redTape.x1 - 3.5, bumper.y1 - 0.5];

const DRAWINGS: Record<ReadingId, () => string> = {
  tree: () =>
    picture(
      ...([-160, -214, 336] as const),
      tree('piece', -84),
      ground(-160, 336),
      words(70, -116, 78, '140?'),
      words(70, -28, 78, '90?'),
    ),
  stacking: () =>
    picture(
      ...([-172, -218, 344] as const),
      box('nursery-tape', -172, 0, 344, 12),
      gripper(-14, 62),
      tree('piece', 0),
    ),
  held: () => heldPiece(),
  shoved: () =>
    picture(
      ...([50, 21, 42] as const),
      tapes,
      robot('red', redTape.x1 + FRONT + 1, 34, -1),
      pieceFromAbove('piece', 58, 31.5),
      pieceFromAbove('piece', 63.5, 36.5),
      way('M66 43.5H56'),
      arrow(54, 43.5, -1),
    ),
  nursery: () =>
    picture(
      ...([34, 69, 36] as const),
      area('bumper', bumper),
      area('nursery', nursery),
      ...(
        [
          [46, 85.5],
          [52, 89.5],
          [57, 84.5],
          [63, 88.5],
          [67.5, 84.5],
        ] as const
      ).map(([x, y]) => pieceFromAbove('piece', x, y)),
    ),
  push: () =>
    picture(
      ...([-21, -16, 42] as const),
      at('robot-red', FRONT, 1, drivetrain()),
      at('robot-blue', -FRONT, 1, drivetrain()),
      way('M-9 -11.5H7'),
      arrow(10, -11.5, 1),
    ),
  bumper: () =>
    picture(
      ...([44, 54, 51] as const),
      area('bumper', bumper),
      tapes,
      at('robot-blue', ASKEW_X, ASKEW_Y, turned(drivetrain())),
      path('border', `M${redTape.x1} 54V88`),
      ring(ASKEW_X + TRACK, ASKEW_Y - AXLE, 3.6),
    ),
  total: () =>
    picture(
      ...([0, 0, 60] as const),
      ...[13, 20, 8, 16, 23].map((height, i) => box('piece', 5 + 8 * i, 34 - height, 6, height)),
      path('ground', 'M3 34H46'),
      words(53, 30, 18, '?'),
    ),
};

export const readingPicture = (id: ReadingId): SVGSVGElement => svg(DRAWINGS[id]());
