import { readdirSync, readFileSync, statSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { CUTS, secondsOf, SHOWN, takesOf } from './films';
import { SCENES } from './stage/scenes';

/** What a page loads, in MB. A loop counts with the most that it may weigh. */
function weightOf(page: string): number {
  const found = readFileSync(page, 'utf8').matchAll(/media\/([\w-]+)\.(webp|jpg|png)/g);
  const pictures = new Map(Array.from(found, ([, name, kind]) => [`${name}.${kind}`, name!]));
  return [...pictures].reduce((all, [file, name]) => {
    const loop = file.endsWith('.webp') ? SHOWN[name]?.loop : undefined;
    return all + (loop?.most ?? statSync(`docs/media/${file}`).size / 1e6);
  }, 0);
}

describe('the films', () => {
  test('are made of takes that exist', () => {
    for (const film of [...CUTS, ...Object.keys(SHOWN)]) {
      const takes = takesOf(film);
      expect(takes.length, film).toBeGreaterThan(0);
      for (const take of takes) expect(SCENES, film).toHaveProperty(take);
    }
  });

  test('leave every page light: 20 MB for the README, 10 MB for any other', () => {
    for (const { loop } of Object.values(SHOWN)) expect(loop?.most ?? 0).toBeLessThanOrEqual(8);
    expect(weightOf('README.md')).toBeGreaterThan(10);
    expect(weightOf('README.md')).toBeLessThan(20);
    const others = readdirSync('docs', { recursive: true, encoding: 'utf8' });
    for (const page of others.filter((file) => file.endsWith('.md')))
      expect(weightOf(`docs/${page}`), page).toBeLessThan(10);
  });

  test('the loop of the trailer shows how one tree is built, from the cone to the points', () => {
    const { part, still } = secondsOf('trailer');
    const [from, long] = part!;
    expect(long).toBeGreaterThan(8);
    expect(long).toBeLessThan(12);
    expect(still).toBeGreaterThan(from);
    expect(still).toBeLessThan(from + long);
  });
});
