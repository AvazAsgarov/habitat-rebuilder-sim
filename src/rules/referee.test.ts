import { expect, test } from 'vitest';
import { Referee } from './index';
import { play } from './testing/play';
import { scene, type Scene } from './testing/scene';

test('penalties during play stay in the score after the robot has gone back', () => {
  const referee = new Referee({ treeValue: 140 });
  const home = scene().tree([1, 2, 3], 'blue', 0).robot('blue', 40, 50);
  play(referee, [0.1, scene().robot('blue', 72, 50, { drive: { forward: 1 } })], [0.1, home]);
  const score = referee.score(home.state(), 'blue');
  expect(score).toMatchObject({ earned: 140, endPenalties: 0, playPenalties: -50, total: 90 });
  expect(score.items.map((item) => item.points)).toEqual([10, 30, 50, 50]);
  expect(referee.score(home.state(), 'red')).toMatchObject({ playPenalties: 0, total: 0 });
});

test('a new state object with the same tick is judged anew', () => {
  const referee = new Referee({ treeValue: 140 });
  expect(referee.score(scene().state(), 'blue').total).toBe(0);
  expect(referee.score(scene().block(1).inContainer('blue', 0).state(), 'blue').total).toBe(10);
});

test('a world that writes every state into the same object is seen correctly', () => {
  const referee = new Referee({ treeValue: 140 });
  const reused = { ...scene().state() };
  referee.score(reused, 'blue');
  Object.assign(reused, scene().block(1).inContainer('blue', 0).state(1));
  expect(referee.score(reused, 'blue').total).toBe(10);
});

/** 36 pieces, some stacked, some loose, one held stack: more contacts than a usual match has. */
function busyField(): Scene {
  const busy = scene().robot('blue', 60, 100).robot('red', 80, 100, { heading: 30 });
  for (let c = 0; c < 4; c++) busy.tree([c * 3, c * 3 + 1, c * 3 + 2], 'blue', c);
  busy.block(12).inClaw('blue', 60, 90).block(13).on(12).block(14).on(13).cone(15).on(14);
  for (let id = 16; id < 36; id++) {
    busy.block(id).onMat(20 + 4 * (id - 16), 50 + 2 * (id - 16));
    if (id > 16) busy.touch(`piece:${id}`, `piece:${id - 1}`);
  }
  return busy;
}

test('watching a full field takes under 0.2 ms per step', () => {
  const referee = new Referee({ treeValue: 140 });
  const states = Array.from({ length: 3000 }, (_, i) => busyField().state(i / 120));
  for (const state of states.slice(0, 1000)) referee.update(state);
  const started = performance.now();
  for (const state of states.slice(1000)) referee.update(state);
  const perStep = (performance.now() - started) / 2000;
  expect(perStep).toBeLessThan(0.2);
});
