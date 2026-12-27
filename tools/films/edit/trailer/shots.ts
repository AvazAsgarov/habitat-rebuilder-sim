/**
 * The trailer, shot after shot. It tells one story: a match is lost through one mistake, the player
 * finds out why and trains, and the last match is won. A new version of the simulator gets its own
 * shot: film a take in stage/takes/trailer.ts and put one entry between two others. Everything after
 * it moves by itself.
 */
import type { Shot } from '../../page';

export const shots: readonly Shot[] = [
  { take: 'start', seconds: 6, words: [{ text: 'Three minutes', from: 0.7, to: 3.4 }] },
  // The claw closes below on the right, so the words lie where nothing happens.
  {
    take: 'cone',
    seconds: 2,
    words: [{ text: 'A cone', from: 0.2, to: 1.9, place: 'top-left' }],
  },
  // These words stay over the cut to the second block.
  {
    take: 'block-one',
    seconds: 1.1,
    words: [{ text: 'Two blocks', from: 0.1, to: 2.2, place: 'top-left' }],
  },
  { take: 'block-two', seconds: 1.3 },
  { take: 'bumper', seconds: 2.2 },
  { take: 'tree', seconds: 2.2, words: [{ text: 'One tree', from: 0.55, to: 2.1 }] },
  { take: 'penalty', seconds: 3.1 },
  { take: 'lost', seconds: 2.6, words: [{ text: 'Lost', from: 0.5, to: 2.5 }] },
  {
    take: 'replay-penalty',
    seconds: 4.8,
    words: [{ text: 'See why', from: 0.3, to: 2.2, place: 'top-right' }],
  },
  // The words are gone when the robot comes to the finish.
  { take: 'drill', seconds: 3.2, words: [{ text: 'Beat your best run', from: 0.2, to: 2.1 }] },
  // Its own screen says it already: "Be the referee".
  { take: 'referee', seconds: 2 },
  // The replay of a call begins before its robot is in the picture. A film need not wait for it.
  { take: 'referee', skip: 3.08, seconds: 2.5 },
  {
    take: 'lab',
    seconds: 4,
    words: [{ text: 'Compare plans', from: 0.2, to: 2.2, place: 'right' }],
  },
  {
    take: 'robots',
    seconds: 3.4,
    words: [{ text: 'Try another robot', from: 0.2, to: 2.2, place: 'top-left' }],
  },
  {
    take: 'friends',
    skip: 1.6,
    seconds: 3.6,
    words: [{ text: 'Bring a friend', from: 0.2, to: 2.4 }],
  },
  {
    take: 'tournament',
    seconds: 3.6,
    words: [{ text: 'Five matches', from: 0.2, to: 2.4, place: 'low-middle' }],
  },
  { take: 'match', seconds: 2.4 },
  { take: 'finish', seconds: 3 },
  {
    take: 'closing',
    seconds: 6.2,
    ending: {
      from: 2.7,
      name: 'Habitat Rebuilder Simulator',
      address: 'Play it in your browser: avazasgarov.github.io/habitat-rebuilder-sim',
      note: 'Unofficial practice tool',
    },
  },
];
