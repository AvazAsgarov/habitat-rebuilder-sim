import { beforeEach, expect, test } from 'vitest';
import type { Moment } from '../modes/types';
import { side, trees } from '../ui/logic/testing';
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

test('it is the tree that the player finished last', () => {
  last.watch([gain({ at: cones[2]! }), gain({ at: cones[1]! })]);
  last.watch([gain({ team: 'red', at: cones[0]! }), gain({ rule: 'S-BLOCK1' })]);
  last.watch([gain({ kind: 'loss' })]);
  expect(last.in({ score })).toEqual(cones[1]);
});

test('a tree that fell gives way to one that stands, and without a tree there is none', () => {
  last.watch([gain({ at: cones[2]! })]);
  expect(last.in(side('blue', trees(2)))).not.toBeNull();
  expect(last.in(side('blue', { 'S-BLOCK1': 2 }))).toBeNull();
  last.start('blue');
  expect(last.in({ score })).toEqual(cones[0]);
});
