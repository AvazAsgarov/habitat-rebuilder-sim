import { describe, expect, test } from 'vitest';
import { scale, type Vec3 } from '../../shared/math';
import { HIT } from '../../spec/strength';
import { HitCounter, NO_PUSH, type Push } from './hits';

const RATE = 120;
const { drivetrain, mechanism, window, rest } = HIT;

const counter = (): HitCounter => new HitCounter(RATE);
const pushed = (part: 'drivetrain' | 'mechanism', by: Vec3, turn = 0): Push => ({
  ...NO_PUSH,
  [part]: by,
  turn,
});
/** The same push spread over a number of steps. */
function hit(hits: HitCounter, push: Push, steps = 1): void {
  const share = (v: Vec3): Vec3 => [v[0] / steps, v[1] / steps, v[2] / steps];
  for (let i = 0; i < steps; i++) {
    hits.step({
      drivetrain: share(push.drivetrain),
      mechanism: share(push.mechanism),
      turn: push.turn / steps,
    });
  }
}
const quiet = (hits: HitCounter, seconds: number): void => {
  for (let i = 0; i < Math.round(seconds * RATE); i++) hits.step(NO_PUSH);
};
/** Long enough that the next push is a new hit. */
const calmDown = (hits: HitCounter): void => quiet(hits, rest + 0.1);

describe('the drive base', () => {
  test('a push below the first limit is nothing', () => {
    const hits = counter();
    hit(hits, pushed('drivetrain', [-drivetrain.hard + 0.01, 0, 0]));
    expect(hits.damage).toMatchObject({ hardHits: 0, broken: [], hitAgo: null });
  });

  test('a harder one is a warning', () => {
    const hits = counter();
    hit(hits, pushed('drivetrain', [-drivetrain.hard - 0.01, 0, 0]));
    expect(hits.damage).toMatchObject({ hardHits: 1, broken: [], hitAgo: 0 });
  });

  test('a push from below, like a landing on the wheels, does not count', () => {
    const hits = counter();
    hit(hits, pushed('drivetrain', [0, 2 * drivetrain.harm, 0]));
    expect(hits.damage.hardHits).toBe(0);
  });

  // The robot looks along +x and its right side is +z; turning to the left counts up.
  test.each([
    ['its left front corner', [-1, 0], 0.5, 'left-front-chain'],
    ['its right front corner', [-1, 0], -0.5, 'right-front-chain'],
    ['its left rear corner', [1, 0], -0.5, 'left-rear-chain'],
    ['its right rear corner', [1, 0], 0.5, 'right-rear-chain'],
    ['the front of its left side', [0, 1], -0.5, 'left-front-chain'],
    ['the back of its left side', [0, 1], 0.5, 'left-rear-chain'],
    ['the front of its right side', [0, -1], 0.5, 'right-front-chain'],
    ['the back of its right side', [0, -1], -0.5, 'right-rear-chain'],
  ] as const)('a blow on %s breaks the chain there', (_, [x, z], turn, chain) => {
    // Where the robot scrapes along, friction pushes it a little to one side as well.
    for (const friction of [-0.3, 0, 0.3]) {
      const hits = counter();
      const push: Vec3 = [x || friction, 0, z || friction];
      hit(hits, pushed('drivetrain', scale(push, drivetrain.harm + 0.01), turn));
      expect(hits.damage).toMatchObject({ hardHits: 1, broken: [chain], worn: [chain] });
    }
  });
});

describe('the hand', () => {
  test('takes less than the drive base', () => {
    const hits = counter();
    hit(hits, pushed('mechanism', [-mechanism.hard - 0.01, 0, 0]));
    expect(hits.damage).toMatchObject({ hardHits: 1, broken: [] });
    calmDown(hits);
    hit(hits, pushed('mechanism', [0, mechanism.harm + 0.01, 0]));
    expect(hits.damage).toMatchObject({ hardHits: 2, broken: ['hand'], worn: ['hand'] });
  });
});

describe('time', () => {
  const harm = pushed('drivetrain', [-drivetrain.harm - 0.05, 0, 0], 1);

  test('one blow is as hard over the whole window as in one step', () => {
    const hits = counter();
    hit(hits, harm, Math.round(window * RATE));
    expect(hits.damage).toMatchObject({ hardHits: 1, broken: ['left-front-chain'] });
  });

  test('the same push over a long time is only pushing', () => {
    const hits = counter();
    hit(hits, harm, RATE / 2);
    expect(hits.damage.hardHits).toBe(0);
  });

  test('what follows at once belongs to the same hit', () => {
    const hits = counter();
    const hard = pushed('drivetrain', [-drivetrain.hard - 0.1, 0, 0]);
    hit(hits, hard);
    quiet(hits, rest / 2);
    hit(hits, hard);
    expect(hits.damage.hardHits).toBe(1);
    calmDown(hits);
    hit(hits, hard);
    expect(hits.damage.hardHits).toBe(2);
  });

  test('a warning turns into harm when the blow gets harder', () => {
    const hits = counter();
    hit(hits, pushed('drivetrain', [-drivetrain.hard - 0.01, 0, 0], 1));
    hit(hits, pushed('drivetrain', [-drivetrain.harm + drivetrain.hard, 0, 0], 1));
    expect(hits.damage).toMatchObject({ hardHits: 1, broken: ['left-front-chain'] });
  });

  test('one hit takes one chain, the next one may take the other', () => {
    const hits = counter();
    const [left, right] = [1, -1].map((turn) =>
      pushed('drivetrain', [-drivetrain.harm, 0, 0], turn),
    );
    hit(hits, harm);
    hit(hits, right!);
    hit(hits, right!);
    expect(hits.damage).toMatchObject({ hardHits: 1, broken: ['left-front-chain'] });
    calmDown(hits);
    hit(hits, right!, 2);
    hit(hits, left!, 2);
    expect(hits.damage).toMatchObject({
      hardHits: 2,
      broken: ['left-front-chain', 'right-front-chain'],
    });
  });

  test('it knows how long ago the last hit was', () => {
    const hits = counter();
    hit(hits, harm);
    quiet(hits, 1);
    expect(hits.damage.hitAgo).toBeCloseTo(1);
  });

  test('twice as many steps per second judge the same', () => {
    const hits = new HitCounter(2 * RATE);
    hit(hits, harm, Math.round(window * 2 * RATE));
    expect(hits.damage).toMatchObject({ hardHits: 1, broken: ['left-front-chain'] });
  });
});

describe('repair', () => {
  const blow = pushed('drivetrain', [-drivetrain.harm - 0.05, 0, 0], 1);

  test('mends everything but remembers what broke', () => {
    const hits = counter();
    hit(hits, blow);
    hits.repair();
    expect(hits.damage).toMatchObject({ hardHits: 1, broken: [], worn: ['left-front-chain'] });
  });

  test('a chain that is off cannot jump off again until it is repaired', () => {
    const hits = counter();
    for (let i = 0; i < 2; i++) {
      hit(hits, blow);
      calmDown(hits);
    }
    expect(hits.damage).toMatchObject({ hardHits: 2, worn: ['left-front-chain'] });
    hits.repair();
    hit(hits, blow);
    expect(hits.damage).toMatchObject({
      hardHits: 3,
      worn: ['left-front-chain', 'left-front-chain'],
    });
  });

  test('a saved moment in the middle of a blow goes on in the same way', () => {
    const hits = counter();
    hit(hits, pushed('drivetrain', [-drivetrain.hard - 0.01, 0, 0], 1));
    const saved = hits.save();
    const more = pushed('drivetrain', [-drivetrain.harm + drivetrain.hard, 0, 0], 1);
    hit(hits, more);
    const first = hits.damage;
    calmDown(hits);
    hits.load(saved);
    expect(hits.damage.broken).toEqual([]);
    hit(hits, more);
    expect(hits.damage).toEqual(first);
  });
});
