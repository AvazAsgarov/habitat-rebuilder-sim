import { beforeEach, expect, test } from 'vitest';
import type { Moment } from '../modes/types';
import { side, trees, type Counts } from '../ui/logic/testing';
import { LastTree } from './last-tree';

const { score } = side('blue', trees(3));
const cones = score.items.filter(({ rule }) => rule === 'S-CONE').map(({ at }) => at);
const gain = (more: Partial<Moment>): Moment => ({
  ...{ kind: 'gain', team: 'blue', points: 140, rule: 'S-TREE', at: cones[0]! },
  ...{ pieces: [], time: 60, since: 60 },
  ...more,
});
let last: LastTree;
beforeEach(() => {
  last = new LastTree();
});

test('it is the tree that this team finished last', () => {
  last.watch([gain({ at: cones[2]! }), gain({ at: cones[1]! })]);
  last.watch([gain({ team: 'red', at: cones[0]! }), gain({ rule: 'S-BLOCK1' })]);
  last.watch([gain({ kind: 'loss' })]);
  expect(last.of({ team: 'blue', score })).toEqual(cones[1]);
  expect(last.of({ team: 'red', score })).toEqual(cones[0]);
});

test('a tree of the seconds that the player took back was never there', () => {
  last.watch([gain({ at: cones[1]!, time: 60 })]);
  last.watch([gain({ at: cones[2]!, time: 80 })]);
  last.forgetAfter(75);
  expect(last.of({ team: 'blue', score })).toEqual(cones[1]);
});

test('a tree that fell gives way to one that stands, and without a tree there is none', () => {
  last.watch([gain({ at: cones[2]! })]);
  const now = (counts: Counts) => ({ team: 'blue', ...side('blue', counts) }) as const;
  expect(last.of(now(trees(2)))).not.toBeNull();
  expect(last.of(now({ 'S-BLOCK1': 2 }))).toBeNull();
  last.start();
  expect(last.of({ team: 'blue', score })).toEqual(cones[0]);
});
