/**
 * The trailer, shot after shot. A new version of the simulator gets its own shot: film a take in
 * stage/scenes.ts and put one entry between two others. Everything after it moves by itself.
 */
import type { Shot } from '../../page';

export const shots: readonly Shot[] = [
  {
    take: 'robots',
    seconds: 3.3,
    words: [
      { text: 'Pick your robot', from: 0.1, to: 3.28, look: 'label' },
      { text: 'Class Bot Plus', from: 0.1, to: 1.12 },
      { text: 'Tree Lifter', from: 1.24, to: 2.22 },
      { text: 'Roller Tube', from: 2.34, to: 3.28 },
    ],
  },
  {
    take: 'start',
    seconds: 2.1,
    words: [{ text: 'Three minutes against a bot', from: 0.15, to: 2.05, look: 'title-low' }],
  },
  // These words stay over the cut into the tube.
  { take: 'cone', seconds: 2.1, words: [{ text: 'First the cone', from: 0.3, to: 2.9 }] },
  { take: 'cone-inside', seconds: 1.2 },
  {
    take: 'block-one',
    seconds: 1.1,
    words: [{ text: 'Two blocks go under it', from: 0.1, to: 2.3 }],
  },
  { take: 'block-two', seconds: 1.3 },
  { take: 'bumper', seconds: 2.2, words: [{ text: 'Nothing is glued', from: 0.2, to: 2.1 }] },
  { take: 'tree', seconds: 2.2, words: [{ text: 'One tree', from: 0.55, to: 2.1 }] },
  {
    take: 'penalty',
    seconds: 2.4,
    words: [{ text: 'Every penalty tells you why', from: 0.4, to: 2.3 }],
  },
  {
    take: 'drill',
    seconds: 2.4,
    words: [{ text: 'Train one skill at a time', from: 0.2, to: 2.3 }],
  },
  // A shot for the replay of 0.5 belongs here.
  { take: 'match', seconds: 1.9 },
  { take: 'finish', seconds: 2.5 },
  { take: 'result', seconds: 2.6 },
  {
    take: 'closing',
    seconds: 2.7,
    ending: {
      name: 'Habitat Rebuilder Simulator',
      address: 'Play it in your browser: avazasgarov.github.io/habitat-rebuilder-sim',
      note: 'Unofficial practice tool',
    },
  },
];
