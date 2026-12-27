import type { WebGLRenderer } from 'three';
import { expect, it } from 'vitest';
import { Arena } from './arena';

it('is built in many small steps, because the menu in front of it has to answer', () => {
  // Nothing goes to the graphics card before `paint`.
  expect([...Arena.build({} as WebGLRenderer)].length).toBeGreaterThan(25);
});
