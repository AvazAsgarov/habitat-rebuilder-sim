/** Starts a match for one step of the learning path, in which the test decides what happens. */
import { type Page } from '@playwright/test';
import { SKILLS } from '../../src/progress/path';
import { makeUp, type Say } from './made-up';
import { startMatch } from './pages';
import { visitWith } from './visit';

/** Everything before this step is done, and the main button starts it. */
export async function playFor(page: Page, stepId: string): Promise<Say> {
  const say = await makeUp(page);
  const ids = SKILLS.map(({ id }) => id);
  const steps = ids.slice(0, ids.indexOf(stepId));
  // These tests read words, so a simple picture will do. Large windows take long to draw.
  await visitWith(page, { settings: { quality: 'fast' }, steps });
  // Not with Enter: the page ignores it at first, for a key that is still down from a match.
  await startMatch(page, page.getByRole('button', { name: /^Next step/ }));
  await say({ status: { phase: 'running', countdown: 0, elapsed: 20, remaining: 160 } });
  return say;
}
