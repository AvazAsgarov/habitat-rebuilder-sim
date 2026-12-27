import { beforeAll, expect, test, vi } from 'vitest';
import type * as Lines from './hint-line';

/** As much of an element as the line needs. */
class Part {
  hidden = false;
  content: unknown[] = [];
  setAttribute(): void {}
  append(...children: unknown[]): void {
    this.content.push(...children);
  }
  replaceChildren(...children: unknown[]): void {
    this.content = children;
  }
}
const written = (one: unknown): string =>
  one instanceof Part ? one.content.map(written).join(' ') : String(one);

let createHintLine: typeof Lines.createHintLine;
beforeAll(async () => {
  vi.stubGlobal('matchMedia', () => ({ matches: false }));
  vi.stubGlobal('document', {
    createElement: (tag: string) =>
      tag === 'template' ? { content: { firstElementChild: '>' } } : new Part(),
  });
  ({ createHintLine } = await import('./hint-line'));
});

test('the same words with other keys show the other keys', () => {
  const line = createHintLine();
  const text = 'Take it back with you:';
  line.set({ text, keys: ['2', 'Space'] });
  expect(written(line.element)).toMatch(/2/);
  line.set({ text, keys: ['1', 'Space'] });
  expect(written(line.element)).toMatch(/1/);
  expect(written(line.element)).not.toMatch(/2/);
});

test('nothing to say hides the line, and the same line is not drawn twice', () => {
  const line = createHintLine();
  line.set({ text: 'Go', keys: ['W'] });
  const { content } = line.element as unknown as Part;
  line.set({ text: 'Go', keys: ['W'] });
  expect((line.element as unknown as Part).content).toBe(content);
  line.set({ text: '', keys: [] });
  expect(line.element.hidden).toBe(true);
});
