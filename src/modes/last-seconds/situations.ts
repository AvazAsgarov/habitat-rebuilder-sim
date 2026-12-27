/** Eight moments that every team meets sooner or later. */
import type { PieceKind } from '../../spec/pieces';
import type { Spot } from './field';
import type { Stack } from './scene';
import type { Situation } from './situation';

const TREE: readonly PieceKind[] = ['block', 'block', 'cone'];
const TWO: readonly PieceKind[] = ['block', 'block'];
const ONE: readonly PieceKind[] = ['block'];

/** Two trees fit into a container when they stand this far from its middle. */
const SIDE = 0.055;
const outer = (container: number): Spot => ({ container, outwards: SIDE });
const inner = (container: number): Spot => ({ container, outwards: -SIDE });
const middle = (container: number): Spot => ({ container, outwards: 0 });
const stack = (at: Spot, pieces: readonly PieceKind[]): Stack => ({ at, pieces });
const pair = (container: number): Stack[] => [
  stack(outer(container), TREE),
  stack(inner(container), TREE),
];

/** Between a tree in the middle and the wall a block fits here, with 3 mm of air on both sides. */
const NARROW = 0.079;
const RIGHT = Math.PI / 2;

export const SITUATIONS: readonly Situation[] = [
  {
    id: 'loose-block',
    title: 'Beside the container',
    scene: {
      loose: [{ kind: 'block', at: [0.93, -1.2] }],
      stacks: [stack(outer(1), ONE)],
      robot: { at: [0.93, -0.7], turned: 0 },
    },
    choices: [
      {
        id: 'on-block',
        title: 'Onto the block',
        plan: [{ take: 0 }, { put: 'block', at: outer(1), on: 1 }],
      },
      {
        id: 'empty',
        title: 'Into an empty container',
        plan: [{ take: 0 }, { put: 'block', at: outer(2), on: 0 }],
      },
      { id: 'hold', title: 'Hold it', plan: [{ take: 0 }] },
    ],
    why: 'On the mat or in the claw it costs 50, and as a second block it earns 30.',
  },
  {
    id: 'missing-cone',
    title: 'One cone is missing',
    scene: {
      loose: [
        { kind: 'cone', at: [0.6, 0.8] },
        { kind: 'block', at: [0.55, 1.15] },
      ],
      stacks: [stack(outer(1), TWO), stack(outer(2), ONE)],
      robot: { at: [1.1, 0.95], turned: -RIGHT },
    },
    choices: [
      {
        id: 'cone',
        title: 'Cone onto the two blocks',
        plan: [{ take: 0 }, { put: 'cone', at: outer(1), on: 2 }],
      },
      {
        id: 'block',
        title: 'Block onto the single block',
        plan: [{ take: 1 }, { put: 'block', at: outer(2), on: 1 }],
      },
    ],
    why: 'The cone goes first: it finishes a tree for 100, and the block brings only 30.',
  },
  {
    id: 'four-loose',
    title: 'The fourth loose piece',
    scene: {
      loose: [
        { kind: 'cone', at: [0.9, -1.1] },
        { kind: 'block', at: [0.58, -1.05] },
        { kind: 'block', at: [1.53, -1.05] },
      ],
      stacks: [stack(outer(1), ONE)],
      robot: { at: [1.18, -0.72], turned: 0, holds: 'block' },
    },
    choices: [
      {
        id: 'tree',
        title: 'Finish a tree with the loose cone',
        plan: [
          { put: 'block', at: outer(1), on: 1 },
          { take: 0 },
          { put: 'cone', at: outer(1), on: 2 },
        ],
      },
      {
        id: 'containers',
        title: 'Block after block into containers',
        plan: [
          { put: 'block', at: outer(1), on: 1 },
          { take: 1 },
          { put: 'block', at: outer(2), on: 0 },
        ],
      },
      { id: 'hold', title: 'Keep holding the block', plan: [] },
      { id: 'mat', title: 'Set it down on the mat', plan: [{ drop: true }] },
    ],
    why: 'The loose cone finishes a tree, and a fourth loose piece on the mat would cost 300.',
  },
  {
    id: 'at-the-wall',
    title: 'Two penalties',
    scene: {
      loose: [{ kind: 'cone', at: [0.93, -1.15] }],
      stacks: [{ at: { ...outer(1), back: 0.034 }, pieces: ONE }],
      robot: { at: [0.93, -0.6], turned: 0 },
    },
    choices: [
      {
        id: 'loose',
        title: 'Cone into an empty container',
        plan: [{ take: 0 }, { put: 'cone', at: outer(2), on: 0 }],
      },
      {
        id: 'wall',
        title: 'Take the block off the wall',
        plan: [{ take: 1 }, { put: 'block', at: outer(2), on: 0 }],
      },
    ],
    why: 'The cone goes first: a loose piece costs 50, a piece at the wall only 20.',
  },
  {
    id: 'too-close',
    title: 'Where to put it?',
    scene: {
      loose: [],
      stacks: [...pair(0), stack(middle(1), TREE), ...pair(2), stack(outer(3), ONE)],
      robot: { at: [0.93, -0.6], turned: 0, holds: 'block' },
    },
    choices: [
      {
        id: 'far',
        title: 'Onto the block at the end',
        plan: [{ put: 'block', at: outer(3), on: 1 }],
      },
      {
        id: 'beside',
        title: 'Beside the tree in the middle',
        plan: [{ put: 'block', at: { container: 1, outwards: NARROW }, on: 0 }],
      },
    ],
    why: 'As a second block it earns 30. Beside the tree there is hardly room, and a touch costs 20.',
  },
  {
    id: 'wrong-piece',
    title: 'The wrong piece in the claw',
    scene: {
      loose: [{ kind: 'block', at: [0.36, 0.78] }],
      stacks: [stack(outer(1), ONE)],
      robot: { at: [0.92, 1.05], turned: -RIGHT, holds: 'cone' },
    },
    choices: [
      {
        id: 'block',
        title: 'Put it down and take the block',
        plan: [
          { drop: true },
          { take: 0 },
          { put: 'block', at: outer(1), on: 1 },
          { take: 2 },
          { put: 'cone', at: outer(1), on: 2 },
        ],
      },
      {
        id: 'empty',
        title: 'Block into an empty container',
        plan: [{ drop: true }, { take: 0 }, { put: 'block', at: outer(2), on: 0 }],
      },
      {
        id: 'cone',
        title: 'Cone onto the single block',
        plan: [{ put: 'cone', at: outer(1), on: 1 }],
      },
    ],
    why: 'On one block the cone earns nothing, it only saves the 50 that it costs in the claw.',
  },
  {
    id: 'too-long',
    title: 'A whole new tree?',
    scene: {
      loose: [
        { kind: 'cone', at: [0.7, 0.48] },
        { kind: 'cone', at: [0.42, 0.5] },
        { kind: 'block', at: [-0.7, 0.55] },
        { kind: 'block', at: [-0.3, 1.5] },
      ],
      stacks: [stack(outer(2), TWO), stack(outer(3), TWO)],
      robot: { at: [1.1, 0.95], turned: -RIGHT },
    },
    choices: [
      {
        id: 'cones',
        title: 'Cones onto the blocks',
        plan: [
          { take: 0 },
          { put: 'cone', at: outer(2), on: 2 },
          { take: 1 },
          { put: 'cone', at: outer(3), on: 2 },
        ],
      },
      { id: 'tree', title: 'A new tree', plan: [{ tree: outer(1) }] },
    ],
    why: 'A cone finishes a tree in one trip. A new tree takes longer, and a piece still held costs 50.',
  },
  {
    id: 'all-full',
    title: 'Everything is full',
    scene: {
      loose: [
        { kind: 'cone', at: [1.45, -0.9], fallen: 1.2 },
        { kind: 'cone', at: [1.5, -0.6], fallen: -1.4 },
        { kind: 'cone', at: [1.4, -0.3], fallen: 1.9 },
      ],
      stacks: [...pair(0), ...pair(1), ...pair(2), ...pair(3)],
      robot: { at: [0.5, -0.7], turned: 0, holds: 'block' },
    },
    choices: [
      {
        id: 'home',
        title: 'Back into the nursery with it',
        plan: [{ backTo: [0.5, 0.95] }, { drop: true }],
      },
      {
        id: 'squeeze',
        title: 'Squeeze it between two trees',
        plan: [{ put: 'block', at: middle(2), on: 2 }],
      },
      { id: 'mat', title: 'Set it down on the mat', plan: [{ drop: true }] },
    ],
    why: 'In the claw it costs 50, in the nursery nothing. On the mat it is the fourth loose piece.',
  },
];
