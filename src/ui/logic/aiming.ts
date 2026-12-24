/** How to find the right spot and the right height in every step of a tree. */
import type { AssistLevel } from '../../control/types';
import { landingPoint, toolPointIn } from '../../robots/placing';
import type { PoseName, RobotDefinition, TreeStep } from '../../robots/types';
import type { Vec3 } from '../../shared/math';
import { CONE } from '../../spec/pieces';
import { keyFor } from './key-names';

export interface Aiming {
  /** Holds for every step. */
  readonly intro: string;
  /** In the order of the recipe. */
  readonly steps: readonly {
    /** Where to stop. */
    readonly place: string;
    /** How far to go down; null where a key finds the height. */
    readonly height: string | null;
  }[];
}

const PLACES: Record<TreeStep['over'], { readonly ring: string; readonly name: string }> = {
  block: { ring: 'Drive until the ring lies on a block', name: 'a block' },
  cone: { ring: 'Drive until the ring lies on a cone', name: 'a cone' },
  container: {
    ring: 'Drive until the ring lies in a container',
    name: 'the middle of a container',
  },
};

export function aiming(robot: RobotDefinition, level: AssistLevel): Aiming {
  if (level !== 'hard') {
    return {
      intro:
        'The ring on the floor shows where the hand comes down. Press the keys one after the other. Wait each time until the robot has finished moving.',
      steps: robot.recipe.map(({ over }) => ({ place: PLACES[over].ring, height: null })),
    };
  }
  const short = swing(robot);
  const start = `the hand ${ABOVE_CONE} cm higher than a cone`;
  return {
    intro: [
      'You chose Hard: there is no ring, and you find every height yourself.',
      `A match begins with the arm too high, and from up there the hand lands too far ahead. So hold ${keyFor('arm-down')} first, until you see ${start}. Go back to this height before every step.`,
      `Hold ${keyFor('slow')} too for the last bit of each way, and do not press on the floor.`,
    ].join(' '),
    steps: robot.recipe.map(({ over, press }) => {
      const spot = short > 0 ? `about ${short} cm short of` : 'right above';
      const downs = press.filter((name) => name !== 'grip' && name !== 'carry');
      const ways = downs.map((name) => lookFor(robot, name as PoseName));
      if (over === 'container') ways.push('up until it is clear of your pieces');
      return {
        place: `With ${start}, stop ${spot} ${PLACES[over].name}`,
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
