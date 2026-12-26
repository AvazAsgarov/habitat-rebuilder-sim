import { readdirSync, readFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { expect, test } from 'vitest';

/** Each layer may use itself and the layers before it. See docs/design/simulator-design.md. */
const LAYERS = [
  'shared',
  'spec',
  'robots',
  'sim',
  'rules',
  'control',
  'replay',
  'progress',
  'modes',
  'render',
  'sound',
  'ui',
  'app',
];
const HEADLESS = LAYERS.slice(0, LAYERS.indexOf('render'));

const files = readdirSync('src', { recursive: true, encoding: 'utf8' }).filter((file) =>
  file.endsWith('.ts'),
);
const layerOf = (file: string): string => file.split(sep)[0] ?? '';

test.each(files.filter((file) => file.includes(sep)))('%s only uses earlier layers', (file) => {
  const own = LAYERS.indexOf(layerOf(file));
  expect(own, `unknown layer: ${file}`).toBeGreaterThanOrEqual(0);
  const text = readFileSync(join('src', file), 'utf8');
  for (const [, path] of text.matchAll(/from '(\.[^']*)'/g)) {
    const target = relative('src', join('src', file, '..', path!));
    expect(LAYERS.indexOf(layerOf(target)), `${file} uses ${target}`).toBeLessThanOrEqual(own);
  }
  if (HEADLESS.includes(layerOf(file)) && layerOf(file) !== 'progress') {
    expect(text, `${file} must run without a browser`).not.toMatch(
      /from 'three|\bdocument\.|\bwindow\.|\blocalStorage\b/,
    );
  }
});
