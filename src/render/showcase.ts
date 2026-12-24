/**
 * The robot behind the menu. It turns slowly on the spot, sets down what it carries and takes it
 * again. No physics runs here, so it only does what the same robot can do in a match: a tall claw
 * takes a whole tree, a tube takes one piece at a time.
 */
import { partTransforms, posePositions, toolPointIn, type JointValues } from '../robots/placing';
import type { PoseName, RobotDefinition, Wheel } from '../robots/types';
import { clamp, IDENTITY, type Transform, type Vec3 } from '../shared/math';
import { apply } from '../shared/transform';
import type { StartPose } from '../spec/field';
import { ROLLER_RADIUS } from '../spec/kit';
import { pieceHeight, pieceRadius, type PieceKind } from '../spec/pieces';
import { gripFor, inField, placeRobot } from './stage';

interface Beat {
  readonly seconds: number;
  readonly does?: 'turn' | 'lower' | 'raise' | 'let go' | 'take';
}

const LOOP: readonly Beat[] = [
  { seconds: 6, does: 'turn' },
  { seconds: 1.8, does: 'lower' },
  { seconds: 0.8, does: 'let go' },
  { seconds: 1.6, does: 'raise' },
  { seconds: 0.5 },
  { seconds: 1.6, does: 'lower' },
  { seconds: 1.3, does: 'take' },
  { seconds: 1.8, does: 'raise' },
];
export const LOOP_SECONDS = LOOP.reduce((sum, { seconds }) => sum + seconds, 0);
/** After four rounds the robot has shown every side. */
const TURN = Math.PI / 2;

interface Moment {
  /** Turned since the start, in radians. */
  readonly turned: number;
  /** 0 down on the floor, 1 up. */
  readonly raised: number;
  /** 0 open, 1 holding. */
  readonly grip: number;
  readonly lettingGo: boolean;
}

const ease = (t: number): number => t * t * (3 - 2 * t);

export function momentAt(seconds: number): Moment {
  const rounds = Math.floor(seconds / LOOP_SECONDS);
  let left = seconds - rounds * LOOP_SECONDS;
  let [turned, raised, grip, lettingGo] = [rounds * TURN, 1, 1, false];
  for (const { seconds: length, does } of LOOP) {
    const t = Math.min(1, left / length);
    if (does === 'turn') turned += TURN * ease(t);
    if (does === 'raise') raised = ease(t);
    if (does === 'lower') raised = 1 - ease(t);
    if (does === 'take') grip = t;
    if (does === 'let go') [grip, lettingGo] = [1 - t, t < 1];
    left -= length;
    if (left < 0) break;
  }
  return { turned, raised, grip, lettingGo };
}

/** The robot's rollers, with the speed they turn at when they pull a piece in. */
const rollsOf = (robot: RobotDefinition): Readonly<Record<string, number>> =>
  robot.poses['pickup-block'].rolls ?? {};
const hasRollers = (robot: RobotDefinition): boolean => Object.keys(rollsOf(robot)).length > 0;

/** What it carries in the menu, from the lowest piece up. */
export const loadOf = (robot: RobotDefinition): readonly PieceKind[] =>
  robot.capacity > 1 && !hasRollers(robot) ? ['block', 'block', 'cone'] : ['cone'];

/** From 0 to 1 while `t` goes from `from` to `to`. */
const part = (t: number, from: number, to: number): number => clamp((t - from) / (to - from), 0, 1);

interface Grasp {
  readonly opening: number;
  /** How far the load has risen in the hand. */
  readonly rise: number;
  /** Angle of the rollers. */
  readonly spin: number;
}

function graspAt(robot: RobotDefinition, down: PoseName, { grip, lettingGo }: Moment): Grasp {
  const { open } = robot.poses[down];
  const [lowest] = loadOf(robot);
  const between = (a: number, b: number, t: number): number => a + (b - a) * t;
  if (!hasRollers(robot)) {
    const held = gripFor(lowest!, toolPointIn(robot, down)[1]);
    return { opening: between(open, held, ease(grip)), rise: 0, spin: 0 };
  }
  // On closed rollers a piece rests one roller higher than their middle.
  const top = 2 * ROLLER_RADIUS;
  const { closed } = robot.gripper;
  if (lettingGo) {
    const fallen = part(1 - grip, 0.5, 0.62);
    return {
      opening: between(closed, open, ease(part(1 - grip, 0, 0.6))),
      rise: top * (1 - fallen * fallen),
      spin: 0,
    };
  }
  const touching = Math.min(open, pieceRadius(lowest!));
  const pressed = between(open, touching, ease(part(grip, 0, 0.25)));
  const pulled = part(grip, 0.2, 0.8);
  return {
    opening: between(pressed, closed, ease(part(grip, 0.7, 0.95))),
    rise: top * ease(pulled),
    // Whole turns, so that the next round starts where this one ends.
    spin: 2 * Math.PI * pulled,
  };
}

interface Shown {
  /** Parts and wheels, as in SceneFrame. */
  readonly robot: Float32Array;
  /** Places of the pieces of `loadOf`. */
  readonly load: readonly Transform[];
}

export function showcase(robot: RobotDefinition, spot: StartPose, moment: Moment): Shown {
  const [lowest] = loadOf(robot);
  const down: PoseName = lowest === 'cone' ? 'pickup-cone' : 'pickup-block';
  const { opening, rise, spin } = graspAt(robot, down, moment);
  const low = posePositions(robot, down, opening);
  const high = posePositions(robot, 'carry', opening);
  const joints: JointValues = {
    ...Object.fromEntries(
      Object.entries(low).map(([id, from]) => [id, from + (high[id]! - from) * moment.raised]),
    ),
    ...Object.fromEntries(Object.entries(rollsOf(robot)).map(([id, share]) => [id, share * spin])),
  };
  const at: StartPose = { ...spot, heading: spot.heading + moment.turned };
  // On a turn on the spot the wheels of the two sides roll against each other.
  const roll = (wheel: Wheel): number => (moment.turned * wheel.at[2]) / wheel.radius;

  const landed = toolPointIn(robot, down);
  const { part: hand, toolPoint } = robot.gripper;
  const tool: Vec3 =
    moment.grip > 0 ? apply(partTransforms(robot, joints).get(hand)!, toolPoint) : landed;
  let y = tool[1] - landed[1] + rise;
  const load = loadOf(robot).map((kind): Transform => {
    y += pieceHeight(kind);
    return inField(at, {
      position: [tool[0], y - pieceHeight(kind) / 2, tool[2]],
      rotation: IDENTITY,
    });
  });
  return { robot: placeRobot(robot, at, joints, roll), load };
}
