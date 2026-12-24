/** How to find the right spot and the right height in every step of a tree. */
import type { AssistLevel } from '../../control/types';
import { landingPoint, toolPointIn } from '../../robots/placing';
import type { PoseName, RobotDefinition, TreeStep } from '../../robots/types';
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
  return {
    intro: [
      'You chose Hard: there is no ring, and you find every height yourself.',
      short > 0 && 'The hand swings forward on its way down, so stop a little early.',
      `Hold a key until it looks right, and ${keyFor('slow')} with it for the last bit. Do not press on the floor.`,
      'Going up, stop when your load is higher than the wall of a container.',
    ]
      .filter((sentence) => sentence !== false)
      .join(' '),
    steps: robot.recipe.map(({ over, press }) => ({
      place:
        short > 0
          ? `Stop with the hand about ${short} cm short of ${PLACES[over].name}`
          : `Stop with the hand right above ${PLACES[over].name}`,
      height: `Go ${press
        .flatMap((name) => (name === 'grip' || name === 'carry' ? [] : lookFor(robot, name)))
        .join(', later ')}`,
    })),
  };
}

/** How far the raised hand is behind the spot where it lands, in whole centimetres. */
const swing = (robot: RobotDefinition): number =>
  Math.round((landingPoint(robot)[0] - toolPointIn(robot, 'carry')[0]) * 100);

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
