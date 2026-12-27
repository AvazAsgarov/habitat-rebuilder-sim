import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from 'vitest';

const FOLDER = 'src/ui/styles';
const styles = readdirSync(FOLDER).filter((file) => file.endsWith('.css'));

/** With larger text the same window has less room, and only `@container page` knows that. */
test.each(styles)('%s asks for room in rem, not for the size of the window', (file) => {
  const text = readFileSync(join(FOLDER, file), 'utf8');
  for (const [question] of text.matchAll(/@(?:media|container)[^{]*/g)) {
    expect(question).not.toMatch(/@media.*(?:width|height)|\dpx/s);
  }
});

const colours = new Map(
  [...readFileSync(join(FOLDER, 'base.css'), 'utf8').matchAll(/--([\w-]+): #([0-9a-f]{6});/g)].map(
    ([, name, hex]) => [name!, hex!],
  ),
);

/** How much light a colour sends, from 0 for black to 1 for white, as the rules for web pages count it. */
function light(name: string): number {
  const [r, g, b] = [0, 2, 4].map((at) => {
    const part = parseInt(colours.get(name)!.slice(at, at + 2), 16) / 255;
    return part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

const PAGES = ['plate', 'sheet', 'tile'];
const TAPE = ['lid', 'lid-bright'];

/**
 * 4.5 to 1 is what WCAG 2.2 asks for text (level AA). White text has the colour of a plate. Plain
 * blue and green are only for icons and areas, where 3 to 1 is enough.
 */
test.each([
  ['ink', [...PAGES, ...TAPE]],
  ['ink-soft', [...PAGES, ...TAPE]],
  ['red-text', PAGES],
  ['green-text', PAGES],
  ['rubber-text', ['rubber', 'rubber-line']],
  ['red-light', ['rubber', 'rubber-line']],
  ['green-light', ['rubber', 'rubber-line']],
  ['lid', ['rubber', 'rubber-line']],
  ['plate', ['rubber', 'rubber-line', 'blue', 'red', 'green']],
])('text in the colour %s can be read on its grounds', (text, grounds) => {
  for (const ground of grounds) {
    const [bright, dark] = [light(text), light(ground)].sort((a, b) => b - a) as [number, number];
    expect((bright + 0.05) / (dark + 0.05), ground).toBeGreaterThanOrEqual(4.5);
  }
});
