/** Each penalty as a small drawing. What costs the points is red and has a ring round it. */
import { otherTeam, PLAN, type Team } from '../../spec/field';
import { MAX_CARRIED, type PenaltyId } from '../../spec/rules';
import { svg } from './dom';
import {
  area,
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

/** The front wheels are behind this line, and on the wrong side. */
function crossing(border: number, y: number, field: string): string {
  const x = border - FRONT + 5;
  const left = border - 21.5;
  return picture(
    ...([left, y - 14, 42] as const),
    field,
    at('robot-blue', x, y, drivetrain()),
    rightOf(border, at('robot-blue too-far', x, y, drivetrain())),
    at('robot-blue', x, y, ARM),
    ring(x + AXLE, y - TRACK, 3.6) + ring(x + AXLE, y + TRACK, 3.6),
    way(`M${left} ${y}h10`),
  );
}

/** A crossing beside the nursery has a drawing of its own. */
export type RuleScene = PenaltyId | 'lane';

/** In all of them it is Blue who pays. */
const DRAWINGS: Record<RuleScene, () => string> = {
  // Both tapes are free. Only behind the second one begins the other side.
  'P-CROSS': () => crossing(PLAN.redTape.x1, 35, tapes),
  lane: () =>
    crossing(PLAN.nursery.x1, 110, area('nursery', PLAN.nursery) + area('red-plot', PLAN.redPlot)),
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
      container(),
      ground(-174, 348),
      ring(0, -BLOCK_H, 30),
    ),
};

/** On the field red is on the right, so these also turn round when it was Red. */
const FROM_ABOVE: readonly RuleScene[] = ['P-CROSS', 'lane', 'P-FIELD', 'P-HIT'];

const swapTeams = (drawing: string): string =>
  drawing.replace(/\b(blue|red)\b/g, (team) => otherTeam(team as Team));

/** `team`: who breaks the rule in the drawing. */
export function rulePicture(scene: RuleScene, team: Team = 'blue'): SVGSVGElement {
  const drawing = DRAWINGS[scene]();
  if (team === 'blue') return svg(drawing);
  const turned = svg(swapTeams(drawing));
  turned.classList.toggle('is-turned', FROM_ABOVE.includes(scene));
  return turned;
}

/** The same drawing on a button, now with the colours of this team. */
export const repaint = (button: HTMLElement, scene: RuleScene, team: Team): void =>
  button.querySelector('.rule-picture')!.replaceWith(rulePicture(scene, team));
