/** How to find the right spot and the right height in every step of a tree. */
import type { Action, AssistLevel } from '../../control/types';
import { landingPoint, toolPointIn } from '../../robots/placing';
import type { PoseName, RobotDefinition, TreeStep } from '../../robots/types';
import type { Vec3 } from '../../shared/math';
import { CONE } from '../../spec/pieces';
import { ALONE, inWords, type KeySigns } from './key-names';
import { recipeKeys } from './recipe-keys';

export interface Aiming {
  /** Holds for every step. */
  readonly intro: string;
  /** In the order of the recipe. Empty where the ring and the ready positions are enough. */
  readonly steps: readonly {
    /** Where to stop. */
    readonly place: string;
    /** How far to go down. */
    readonly height: string;
  }[];
}

const PLACES: Record<TreeStep['over'], string> = {
  block: 'a block',
  cone: 'a cone',
  container: 'the middle of one half of a container',
};

export function aiming(
  robot: RobotDefinition,
  level: AssistLevel,
  signs: KeySigns = ALONE,
): Aiming {
  if (level !== 'hard') {
    return {
      intro: 'Put the ring over the piece. Then press the keys, and let each move finish.',
      steps: [],
    };
  }
  const short = swing(robot);
  const key = (action: Action): string => inWords(signs.of(action));
  const isRolling = recipeKeys(robot, level, signs).flat(2).includes(signs.of('tool-up'));
  return {
    intro: [
      `No ring on Hard. Hold ${key('arm-down')} first, until the hand is ${ABOVE_CONE} cm higher than a cone. Start every step at this height.`,
      `Hold ${key('slow')} for the last bit, and do not press on the floor.`,
      ...(isRolling ? [`Hold ${key('tool-up')} until the piece is inside.`] : []),
    ].join(' '),
    steps: robot.recipe.map(({ over, press }) => {
      const spot = short > 0 ? `about ${short} cm short of` : 'right above';
      const downs = press.filter((name) => name !== 'grip' && name !== 'carry');
      const ways = downs.map((name) => lookFor(robot, name as PoseName));
      if (over === 'container') ways.push('up until it is clear of your pieces');
      return {
        place: `Stop ${spot} ${PLACES[over]}`,
        height: `Go ${ways.join(', later ')}`,
      };
    }),
  };
}

/** Centimetres between the tip of a cone and the hand. High enough to pass over a container's wall. */
const ABOVE_CONE = 3;

/** How much further ahead than now the hand lands from the height where every step starts. */
function swing(robot: RobotDefinition): number {
  const goal = CONE.height + ABOVE_CONE / 100;
  const joint = robot.keys.hand[0].joints[0]!;
  const { start } = robot.poses;
  const handAt = (position: number): Vec3 => {
    const pose = { ...start, joints: { ...start.joints, [joint]: position } };
    return toolPointIn({ ...robot, poses: { ...robot.poses, start: pose } }, 'start');
  };
  let [low, high] = [robot.poses['pickup-block'].joints[joint]!, start.joints[joint]!];
  for (let i = 0; i < 20; i++) {
    const middle = (low + high) / 2;
    if (handAt(middle)[1] < goal) low = middle;
    else high = middle;
  }
  return Math.round((landingPoint(robot)[0] - handAt(low)[0]) * 100);
}

/** What a driver sees at the right height. */
function lookFor(robot: RobotDefinition, pose: PoseName): string {
  if (pose === 'place-1') return 'down until the hand almost touches the bottom';
  if (pose === 'place-2') return 'down until the hand almost touches the block below';
  if (pose === 'place-cone') return 'down until the cone almost touches the block below';
  const height = Math.round(toolPointIn(robot, pose)[1] * 100);
  return height < 1
    ? 'down until the hand almost touches the floor'
    : `down until the hand is ${height} cm above the floor`;
}
