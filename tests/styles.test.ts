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
