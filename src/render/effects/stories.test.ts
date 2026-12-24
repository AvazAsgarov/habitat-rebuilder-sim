import { describe, expect, it } from 'vitest';
import { textOf } from './plan';
import { AGAIN, LASTS, MOST_SHOWN, Stories } from './stories';
import { effect } from './testing';

const texts = (stories: Stories): string[] => stories.running.map(textOf);
const kinds = (stories: Stories): string[] => stories.running.map(({ kind }) => kind);
/** Every text that appears until nothing is left. */
function seen(stories: Stories): Set<string> {
  const all = new Set<string>();
  for (let i = 0; i < 500 && !stories.isEmpty; i++) {
    for (const text of texts(stories)) all.add(text);
    stories.update(0.02);
  }
  expect(stories.isEmpty).toBe(true);
  return all;
}

describe('stories on the field', () => {
  it('start at once and are over in a second', () => {
    expect(Math.max(...Object.values(LASTS))).toBeLessThanOrEqual(1);
    const stories = new Stories();
    stories.add([effect(10)]);
    expect(texts(stories)).toEqual(['+10']);
    stories.update(LASTS.gain - 0.01);
    expect(texts(stories)).toEqual(['+10']);
    stories.update(0.02);
    expect(stories.isEmpty).toBe(true);
  });

  it('are forgotten for a new match', () => {
    const stories = new Stories();
    stories.add([1, 2, 3, 4, 5].map((x) => effect(10, x)));
    stories.clear();
    expect(stories.isEmpty).toBe(true);
  });
});

describe('one place tells one story', () => {
  it('a tree that falls ends its own plus, and the costs of the fall add up', () => {
    // Taken from a real match: the tree falls, and two of its pieces lean on something.
    const stories = new Stories();
    stories.add([effect(140, 0, { kind: 'tree' })]);
    stories.update(0.65);
    stories.add([effect(-100, 0.01)]);
    expect([texts(stories), kinds(stories)]).toEqual([['\u2212100'], ['loss']]);
    stories.update(0.2);
    stories.add([effect(-20, 0.02)]);
    stories.update(0.1);
    stories.add([effect(-20, 0.09)]);
    expect(texts(stories)).toEqual(['\u2212140']);
  });

  it('a number that has changed stays long enough to be read again', () => {
    const stories = new Stories();
    stories.add([effect(-100)]);
    stories.update(0.9);
    stories.add([effect(-20)]);
    stories.update(AGAIN - 0.01);
    expect(texts(stories)).toEqual(['\u2212120']);
    stories.update(0.02);
    expect(stories.isEmpty).toBe(true);
  });

  it('what is left of a fallen tree does not hide the fall', () => {
    const stories = new Stories();
    stories.add([effect(140, 0, { kind: 'tree' })]);
    stories.update(0.5);
    stories.add([effect(10, 0.1), effect(-130)]);
    expect([texts(stories), kinds(stories)]).toEqual([['\u2212120'], ['loss']]);
  });

  it('a tree that leans on something counts as what it is worth', () => {
    const stories = new Stories();
    stories.add([effect(140, 0, { kind: 'tree' }), effect(-20, 0.05)]);
    expect([texts(stories), kinds(stories)]).toEqual([['+120'], ['tree']]);
    stories.clear();
    stories.add([effect(-30), effect(30, 0.1)]);
    expect(stories.isEmpty).toBe(true);
  });

  it('a finished tree is a new event, also right after its last block', () => {
    const stories = new Stories();
    stories.add([effect(30)]);
    stories.update(0.4);
    stories.add([effect(100, 0, { kind: 'tree' })]);
    expect(stories.running).toMatchObject([{ kind: 'tree', points: 100, age: 0 }]);
  });

  it('a dropped piece that is picked up at once is struck out, and never becomes a plus', () => {
    const stories = new Stories();
    stories.add([effect(-50)]);
    stories.update(0.3);
    stories.add([effect(50, 0.05, { kind: 'undone' })]);
    expect([texts(stories), kinds(stories)]).toEqual([['\u221250'], ['undone']]);
    // Points that are won beside it are another story.
    stories.add([effect(30)]);
    expect(texts(stories)).toEqual(['\u221250', '+30']);
    // A smaller correction only makes a loss smaller.
    stories.clear();
    stories.add([effect(-140)]);
    stories.update(0.3);
    stories.add([effect(20, 0, { kind: 'undone' })]);
    expect([texts(stories), kinds(stories)]).toEqual([['\u2212120'], ['loss']]);
  });

  it('the next container, the other team and a penalty card have stories of their own', () => {
    const stories = new Stories();
    stories.add([effect(100, 0, { kind: 'tree' })]);
    stories.update(0.1);
    stories.add([
      effect(-30, 0.39),
      effect(-30, 0, { own: false }),
      effect(-50, 0, { kind: 'penalty' }),
    ]);
    expect(texts(stories).sort()).toEqual(['+100', '\u221230', '\u221230', '\u221250']);
  });
});

describe('when much happens at once', () => {
  const four = [1, 2, 3, 4].map((x) => effect(100, x, { own: false }));

  it('there are never more than a few, the important ones first', () => {
    const stories = new Stories();
    stories.add([10, -20, 30, -50, 100, -300].map((points, x) => effect(points, x)));
    expect(texts(stories)).toEqual(['\u2212300', '\u221250', '+100', '\u221220']);
    expect(stories.running).toHaveLength(MOST_SHOWN);
  });

  it("the player's penalty appears at once, whatever the opponent does", () => {
    const stories = new Stories();
    stories.add(four);
    stories.update(0.1);
    stories.add([effect(-100, 9, { kind: 'penalty' })]);
    expect(texts(stories)).toContain('\u2212100');
    expect(stories.running).toHaveLength(MOST_SHOWN);
  });

  it('a big loss pushes out a small gain, but not the other way round', () => {
    const stories = new Stories();
    stories.add([10, 30, 30, 30].map((points, x) => effect(points, x)));
    stories.update(0.1);
    stories.add([effect(-140, 8)]);
    expect(texts(stories)).toEqual(['+30', '+30', '+30', '\u2212140']);
    stories.add([effect(10, 9)]);
    expect(texts(stories)).not.toContain('+10');
  });

  it("all of the player's own news is seen, a little later if need be", () => {
    const stories = new Stories();
    stories.add([100, 30, -20, -50, -140, 10, 31].map((points, x) => effect(points, x)));
    const all = seen(stories);
    for (const text of ['+100', '+30', '\u221220', '\u221250', '\u2212140', '+10', '+31']) {
      expect(all).toContain(text);
    }
  });

  it("the opponent's news does not wait: it is old by then", () => {
    const stories = new Stories();
    stories.add([1, 2, 3, 4].map((x) => effect(10, x)));
    stories.add([effect(140, 9, { kind: 'tree', own: false })]);
    expect(seen(stories)).toEqual(new Set(['+10']));
  });
});
