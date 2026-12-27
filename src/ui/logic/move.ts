/** The next move of a match in one short line, and where the hand has to be for it. */
import type { AssistLevel } from '../../control/types';
import type { RobotStatus } from '../../modes/types';
import type { TreeStep } from '../../robots/types';
import type { Vec3 } from '../../shared/math';
import { CONTAINER, CONTAINER_SPOTS, isBeyondBumper, type Team } from '../../spec/field';
import { pieceHeight, type PieceKind } from '../../spec/pieces';
import { RULES } from '../../spec/rules';
import { keyFor } from './key-names';

export interface GoalLine {
  readonly text: string;
  /** To press one after the other. */
  readonly keys: readonly string[];
}

export interface Move extends GoalLine {
  /** Around such a piece the hand closes in this move. */
  readonly takes?: PieceKind;
  /** Whoever drives off first knocks something over, so not even the goal of a step comes before it. */
  readonly isUrgent?: true;
}

type Press = TreeStep['press'];

/** One piece alone, with every robot. Whoever builds whole trees follows the recipe of the robot. */
export const TAKE_BLOCK: Press = ['pickup-block', 'grip', 'carry'];
export const TAKE_CONE: Press = ['pickup-cone', 'grip', 'carry'];
export const SET_BLOCK: Press = ['place-1', 'grip', 'carry'];
export const DROP_BLOCK: Press = ['pickup-block', 'grip'];
export const DROP_CONE: Press = ['pickup-cone', 'grip'];

export const say = (text: string, keys: readonly string[] = []): GoalLine => ({ text, keys });

/** On the hard level the arm moves by hand and there are no ready positions. */
export const by = (text: string, press: Press, level: AssistLevel): GoalLine =>
  level === 'hard'
    ? say(`${text}.`)
    : say(
        `${text}:`,
        press.map((key) => keyFor(key === 'grip' ? key : `pose:${key}`)),
      );

/** The hand is in front. Once it is well past the bumper, the robot is on its way down. */
export const isAcross = ({ toolPoint }: Pick<RobotStatus, 'toolPoint'>): boolean =>
  isBeyondBumper(toolPoint[2]);

/**
 * With a load it goes over the bumper or into a container, and for both the hand has to be up first.
 * Some hands hold a piece as soon as they close, so the driver may not be sent off right then.
 */
export const driveWith = (move: Move, robot: RobotStatus, level: AssistLevel): Move =>
  robot.toolPoint[1] < CONTAINER.height && !isInContainer(robot.toolPoint, robot.team)
    ? liftHand(level)
    : move;

export const CROSS = say('Drive straight over the yellow bumper.');

/** To take one piece, from wherever the robot is. */
export function fetch(
  what: string,
  takes: PieceKind,
  robot: RobotStatus,
  level: AssistLevel,
): Move {
  const text = isAcross(robot) ? `Go back for ${what}` : `Drive to ${what} and take it`;
  return { ...by(text, takes === 'block' ? TAKE_BLOCK : TAKE_CONE, level), takes };
}

/** Down among the pieces, where it pushes them away as soon as the robot moves. */
export const isLow = ({ toolPoint }: RobotStatus): boolean => toolPoint[1] < pieceHeight('cone');

/** A closed hand takes nothing. */
export function openAgain(robot: RobotStatus, takes: PieceKind, level: AssistLevel): Move {
  const line = isLow(robot)
    ? by('Open the hand, lift it and try again', ['grip', 'carry'], level)
    : by('Open the hand and try again', ['grip'], level);
  return { ...line, takes };
}

/**
 * Nobody carries a piece that stands on the floor of a container, but the hand can still be round it.
 * And the piece can still lean on an open hand: then it counts as soon as the hand is gone.
 */
export function leaveContainer(robot: RobotStatus, level: AssistLevel): Move | null {
  if (!isInContainer(robot.toolPoint, robot.team)) return null;
  const line = robot.gripClosed
    ? by('Let go', ['grip'], level)
    : robot.isHandOpening
      ? say('Wait. The hand opens.')
      : liftHand(level);
  return { ...line, isUrgent: true };
}

export const liftHand = (level: AssistLevel): GoalLine => by('Lift the hand', ['carry'], level);

const isInContainer = ([x, y, z]: Vec3, team: Team): boolean =>
  y < CONTAINER.height &&
  CONTAINER_SPOTS.some(
    (spot) =>
      spot.team === team &&
      Math.abs(x - spot.position[0]) < CONTAINER.topLength / 2 &&
      Math.abs(z - spot.position[2]) < CONTAINER.topWidth / 2,
  );

const LOOSE = -RULES['P-LOOSE'].points;

/**
 * What an empty hand does with a loose piece at the containers. One that fits is as good as a new one.
 * Any other goes back over the bumper, and that is where the robot has to go next anyway.
 */
export function takeStray(
  robot: RobotStatus,
  fits: (kind: PieceKind) => boolean,
  level: AssistLevel,
): Move | null {
  const { strays } = robot.building;
  if (!isAcross(robot)) return null;
  const useful = strays.find(({ kind, isUpright }) => isUpright && fits(kind));
  const stray = useful ?? strays[0];
  if (!stray) return null;
  const { kind, isUpright } = stray;
  // The hand goes down to the floor for whatever has fallen over.
  const press = kind === 'cone' && isUpright ? TAKE_CONE : TAKE_BLOCK;
  const text = useful
    ? `Take the loose ${kind} on your side`
    : `A loose ${kind} costs ${LOOSE}. Take it back with you`;
  return { ...by(text, press, level), takes: kind };
}
