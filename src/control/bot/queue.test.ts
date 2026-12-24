import { expect, test } from 'vitest';
import { createRandom } from '../../shared/random';
import { Queue } from './queue';

test('gives back the cheapest item first, also when others come in between', () => {
  const random = createRandom(1);
  const queue = new Queue<{ least: number }>();
  const inside: number[] = [];
  for (let i = 0; i < 500; i++) {
    const least = Math.floor(random() * 50);
    queue.push({ least });
    inside.push(least);
    if (i % 3 > 0) continue;
    inside.sort((a, b) => a - b);
    expect(queue.pop()!.least).toBe(inside.shift());
  }
  inside.sort((a, b) => a - b);
  for (const least of inside) expect(queue.pop()!.least).toBe(least);
  expect(queue.pop()).toBeUndefined();
});
