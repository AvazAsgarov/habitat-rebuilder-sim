import { readdirSync, readFileSync, statSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { CUTS, LOOPS, secondsOf, takesOf } from './films';
import { SCENES } from './stage/scenes';

describe('the films', () => {
  test('are made of takes that exist', () => {
    for (const film of [...CUTS, ...Object.keys(LOOPS)]) {
      const takes = takesOf(film);
      expect(takes.length, film).toBeGreaterThan(0);
      for (const take of takes) expect(SCENES, film).toHaveProperty(take);
    }
  });

  test('stay under 30 MB together with the other pictures of the README', () => {
    const media = 'docs/media';
    const readme = readFileSync('README.md', 'utf8');
    const others = readdirSync(media).filter(
      (file) => readme.includes(`${media}/${file}`) && !(file.replace(/\.\w+$/, '') in LOOPS),
    );
    const pictures = others.reduce((all, file) => all + statSync(`${media}/${file}`).size, 0);
    const loops = Object.values(LOOPS).map(({ most }) => most);
    expect(Math.max(...loops)).toBeLessThanOrEqual(8);
    // Every loop has a still picture of about 0.2 MB.
    const stills = 0.2 * loops.length;
    expect(loops.reduce((all, most) => all + most, stills) + pictures / 1e6).toBeLessThan(30);
  });

  test('the loop of the trailer shows how one tree is built, from the cone to the points', () => {
    const { loop, still } = secondsOf('trailer');
    const [from, long] = loop!;
    expect(long).toBeGreaterThan(8);
    expect(long).toBeLessThan(12);
    expect(still).toBeGreaterThan(from);
    expect(still).toBeLessThan(from + long);
  });
});
