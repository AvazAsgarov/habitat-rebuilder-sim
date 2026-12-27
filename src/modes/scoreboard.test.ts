/** The score on screen is late, but it never says anything that the referee did not say. */
import { describe, expect, test } from 'vitest';
import { Referee } from '../rules';
import { DRIVES, scene, type Scene } from '../rules/testing/scene';
import { createRandom, type Random } from '../shared/random';
import type { WorldState } from '../sim/types';
import { TEAMS, type Team } from '../spec/field';
import { Scoreboard } from './scoreboard';
import type { Moment } from './types';

const RATE = 120;
const robots = (): Scene => scene().robot('blue', 12, 129, DRIVES).robot('red', 129, 129, DRIVES);

/** Shows scenes to a scoreboard, step by step, and compares it with the referee's own count. */
class Watcher {
  readonly moments: Moment[] = [];
  private readonly board: Scoreboard;
  private readonly referee = new Referee({ treeValue: 140 });
  private readonly penalties = { blue: 0, red: 0 };
  /** The referee's totals of the last second, newest first. */
  private readonly totals: Record<Team, number[]> = { blue: [], red: [] };
  /** What the news so far add up to, from the first count on. */
  private readonly told: Partial<Record<Team, number>> = {};
  private tick = 0;
  private endedAt: number | null = null;

  constructor(first: Scene) {
    this.board = new Scoreboard(first.state(0), 140);
  }

  show(shown: Scene, seconds: number, final = false): this {
    const steps = Math.max(1, Math.round(seconds * RATE));
    for (let i = 1; i <= steps; i++) {
      this.tick += 1;
      const state = { ...shown.state(this.tick / RATE), tick: this.tick };
      if (this.endedAt === null) this.board.watch(state);
      else this.board.settle(state, this.endedAt, final && i === steps);
      this.compare(state);
    }
    return this;
  }

  end(): this {
    this.endedAt = this.tick / RATE;
    // The end charges only what play has not charged yet.
    this.referee.restore(this.board.save().referee);
    return this;
  }

  total(team: Team): number {
    return this.board.scores[team]!.total;
  }

  news(): string[] {
    return this.moments.map(({ kind, team, points }) => `${kind} ${team} ${points}`);
  }

  private compare(state: WorldState): void {
    const { events, moments } = this.board.takeNews();
    this.moments.push(...moments);
    for (const { team, points } of events) this.penalties[team] += points;
    for (const team of TEAMS) {
      const { referee } = this;
      const { earned, endPenalties } =
        this.endedAt === null ? referee.scoreSoFar(state, team) : referee.score(state, team);
      const past = this.totals[team];
      past.unshift(earned + endPenalties + this.penalties[team]);
      past.length = Math.min(past.length, RATE);
      expect(past).toContain(this.total(team));
      const news = moments.filter((moment) => moment.team === team);
      const points = news.reduce((sum, moment) => sum + moment.points, 0);
      this.told[team] = this.told[team] === undefined ? this.total(team) : this.told[team] + points;
      expect(this.told[team]).toBe(this.total(team));
    }
    for (const { kind, team } of moments) {
      if (kind !== 'lead') continue;
      const other = team === 'blue' ? 'red' : 'blue';
      expect(this.totals[team][0]).toBeGreaterThan(this.totals[other][0]!);
    }
  }
}

describe('one event that moves two places', () => {
  test('a block that lands against the wall never shows its 10 points alone', () => {
    const wall = robots().block(1).inContainer('blue', 0).touch('piece:1', 'container:blue:0:wall');
    const watcher = new Watcher(robots()).show(robots(), 1).show(wall, 1);
    expect(watcher.total('blue')).toBe(-10);
    expect(watcher.news().sort()).toEqual(['gain blue 10', 'loss blue -20']);
  });

  test('a third stack that becomes a tree shows with what the stack before it loses', () => {
    const two = () =>
      robots().tree([1, 2, 3], 'blue', 0, -0.1).block(5).inContainer('blue', 0, 0).block(6).on(5);
    const third = two().tree([7, 8, 9], 'blue', 0, 0.1);
    const watcher = new Watcher(two()).show(two(), 1).show(third, 1);
    expect(watcher.total('blue')).toBe(280);
    expect(watcher.news()).toEqual(['gain blue 100']);
    expect(watcher.moments[0]).toMatchObject({ rule: 'S-TREE' });
  });

  test('a third single block that earns nothing is no news, also when it is counted first', () => {
    const two = (made: Scene) =>
      made.block(5).inContainer('blue', 0, -0.1).block(9).inContainer('blue', 0, 0.1);
    const watcher = new Watcher(two(robots())).show(two(robots()), 1);
    watcher.show(two(robots().block(3).inContainer('blue', 0, 0)), 1);
    expect(watcher.total('blue')).toBe(20);
    expect(watcher.news()).toEqual([]);
  });

  test('a tree that is gone for less than half a second is no news', () => {
    const tree = () => robots().tree([1, 2, 3], 'blue', 0);
    const watcher = new Watcher(tree()).show(tree(), 1).show(robots(), 0.4).show(tree(), 1);
    expect(watcher.news()).toEqual([]);
    watcher.show(robots(), 0.6);
    expect(watcher.news()).toEqual(['loss blue -140']);
  });
});

test('a penalty shows at once, together with a loss that would still have waited', () => {
  const loose = (many: number): Scene => {
    const made = robots();
    for (let id = 1; id <= many; id++) made.block(id).onMat(8, 10 + id * 8);
    return made;
  };
  const watcher = new Watcher(loose(3)).show(loose(3), 1).show(loose(4), 0.8);
  expect(watcher.news()).toEqual(['loss blue -50']);
  // The fifth piece has lain there for a quarter of a second when the fourth one becomes too many.
  watcher.show(loose(5), 0.26);
  expect(watcher.total('blue')).toBe(5 * -50 - 300);
  expect(watcher.news()).toEqual(['loss blue -50', 'penalty blue -300', 'loss blue -50']);
});

test('after 0:00 a change waits no longer than before, and carries the time of the end', () => {
  const tree = robots().tree([1, 2, 3], 'blue', 0);
  const watcher = new Watcher(tree).show(tree, 1).end().show(robots(), 0.6);
  expect(watcher.total('blue')).toBe(0);
  expect(watcher.moments).toMatchObject([{ kind: 'loss', points: -140, time: 1 }]);
});

describe('what only the end can say', () => {
  /** Plays a second with these scenes and lets half a second pass after it. */
  const end = (during: Scene, after: Scene, isMatch = true) => {
    const board = new Scoreboard(during.state(0), 140, isMatch);
    for (let tick = 1; tick <= RATE; tick++) board.watch({ ...during.state(tick / RATE), tick });
    const before = board.scores.blue!.total;
    for (let tick = RATE + 1; tick <= 1.6 * RATE; tick++) {
      board.settle({ ...after.state(tick / RATE), tick }, 1, false);
    }
    const news = board.history
      .filter(({ kind }) => kind !== 'lead')
      .map(({ rule, points }) => `${rule} ${points}`);
    return { before, total: board.scores.blue!.total, news };
  };
  const loaded = () => robots().block(1).inClaw('blue', 12, 117);

  test('a piece in the hand costs nothing before 0:00, and 50 after it', () => {
    const news = ['P-HELD -50'];
    expect(end(loaded(), loaded())).toEqual({ before: 0, total: -50, news });
    const down = robots().block(1).inContainer('blue', 0);
    expect(end(loaded(), down)).toEqual({ before: 0, total: 10, news: ['S-BLOCK1 10'] });
  });

  test('where points decide nothing it costs nothing at all', () => {
    expect(end(loaded(), loaded(), false)).toEqual({ before: 0, total: 0, news: [] });
  });

  test('a piece that the other robot set rolling before 0:00 is free after it, too', () => {
    const parked = () => scene().robot('blue', 12, 129).robot('red', 60, 116, DRIVES);
    const pushed = parked().block(1).onMat(60, 100).touch('robot:red:drivetrain', 'piece:1');
    const alone = parked().block(1).onMat(60, 100);
    const over = parked().block(1).onMat(30, 100);
    expect(end(pushed, over)).toEqual({ before: 0, total: 0, news: [] });
    expect(end(alone, over)).toEqual({ before: 0, total: -50, news: ['P-LOOSE -50'] });
  });

  test('a fourth loose piece that lands after 0:00 costs the 300 once', () => {
    const strewn = (count: number) => {
      const made = robots();
      for (let id = 1; id <= count; id++) made.block(id).onMat(8, 10 + id * 8);
      return made;
    };
    const { before, total, news } = end(strewn(3), strewn(4));
    expect([before, total]).toEqual([-150, -500]);
    expect(news.sort()).toEqual(['P-FIELD -300', 'P-LOOSE -50']);
  });
});

/** Stacks of any height, some against a wall, and loose pieces on both sides. */
function randomScene(random: Random): Scene {
  const made = robots();
  let id = 1;
  for (const team of TEAMS) {
    for (const container of [0, 1]) {
      for (const shift of [-0.1, 0, 0.1]) {
        const [first, second, cone] = [id++, id++, id++] as [number, number, number];
        const height = Math.floor(random() * 5);
        if (height > 0) made.block(first).inContainer(team, container, shift);
        if (height > 1) made.block(second).on(first);
        if (height > 2) made.cone(cone).on(second);
        if (height > 0 && random() < 0.2) {
          made.touch(`piece:${first}`, `container:${team}:${container}:wall`);
        }
      }
    }
    for (let loose = Math.floor(random() * 6); loose > 0; loose--) {
      made.block(id++).onMat(team === 'blue' ? 8 : 133, 10 + loose * 8);
    }
  }
  return made;
}

test('every total on screen was a total of the referee within the last second', () => {
  for (let seed = 1; seed <= 40; seed++) {
    const random = createRandom(seed);
    const first = randomScene(random);
    const watcher = new Watcher(first).show(first, 0.1);
    for (let i = 0; i < 10; i++) watcher.show(randomScene(random), 0.03 + random() * 0.9);
    watcher.end();
    for (let i = 0; i < 4; i++) watcher.show(randomScene(random), 0.03 + random() * 0.9);
    watcher.show(randomScene(random), 0.1, true);
  }
});
