/** Pieces that have fallen over: no stack needs them, but a hand can carry them off the own side. */
import type { RobotDefinition } from '../../robots/types';
import { isUpright } from '../../rules/support';
import { containerAt } from '../../rules/zones';
import { rotate, type Vec2 } from '../../shared/math';
import type { PieceState } from '../../sim/types';
import { CONE } from '../../spec/pieces';
import { degrees } from '../../spec/units';

/** A piece whose middle is lower than this lies on the mat. */
const LIES = 0.05;
/** From the middle of a cone to where it is heaviest, towards its base. */
const HEAVY = CONE.height / 2 - CONE.centerOfMass;
/** Rollers hold a cone from here, a little closer to its base, up to 1 cm beside it. */
const HEAVY_FOR_ROLLERS = HEAVY + 0.004;
/** So far from the best direction the hand still gets hold of a piece. */
const PLAY = degrees(40);
const PLAY_OF_ROLLERS = { block: PLAY, cone: degrees(12) } as const;

export const isFallen = (piece: PieceState): boolean =>
  !isUpright(piece) &&
  piece.position[1] < LIES &&
  containerAt(piece.position[0], piece.position[2]) < 0;

/** A hand that holds a piece like this cannot build with it: it leans too far. */
const LEANS = Math.cos(degrees(45));
export function isSkewed({ kind, rotation }: PieceState): boolean {
  const up = rotate(rotation, [0, 1, 0])[1];
  return (kind === 'block' ? Math.abs(up) : up) < LEANS;
}

const hasRollers = ({ poses }: RobotDefinition): boolean =>
  Object.values(poses).some(({ rolls }) => rolls);

/** The robot has to look into one of these directions, with some play to both sides. */
export interface Looks {
  readonly at: readonly number[];
  readonly play: number;
}

export interface Grab {
  /** Where the hand comes down. */
  readonly spot: Vec2;
  /** Set when it works only from some directions. */
  readonly looks?: Looks;
}

/**
 * How to take a fallen piece, tried out with every robot: a claw closes on a cone from one of its
 * ends, and on a block from everywhere. Rollers have to pull across the piece.
 */
export function grabOf(robot: RobotDefinition, { kind, position, rotation }: PieceState): Grab {
  const [x, , z] = rotate(rotation, [0, 1, 0]);
  const flat = Math.hypot(x, z) || 1;
  const isRolled = hasRollers(robot);
  const back = kind === 'cone' ? (isRolled ? HEAVY_FOR_ROLLERS : HEAVY) / flat : 0;
  const spot: Vec2 = [position[0] - back * x, position[2] - back * z];
  const along = Math.atan2(-z, x);
  if (kind === 'block' && !isRolled) return { spot };
  const best = isRolled ? along + Math.PI / 2 : along;
  const play = isRolled ? PLAY_OF_ROLLERS[kind] : PLAY;
  return { spot, looks: { at: [best, best + Math.PI], play } };
}
