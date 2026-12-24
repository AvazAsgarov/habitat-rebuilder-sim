/** A match or a drill has finished a step of the path: its tree gets built, one piece after the other. */
import { stepsDone } from '../../logic/path-words';
import { el } from '../../parts/dom';
import { skillTree } from '../../parts/skill-tree';
import type { AboutResult } from '../../types';

export const STEP_ID = 'result-step';

/** Nothing when the path stands where it stood. `waitMs`: until the score has been counted. */
export function stepDone({ before, now }: AboutResult, waitMs: number): HTMLElement | null {
  const done = stepsDone(before, now);
  if (!done) return null;
  return el(
    'section',
    { class: 'step-done', id: STEP_ID, style: `--wait: ${waitMs}ms` },
    el('div', { class: 'step-trees' }, ...done.skills.map(() => skillTree(1))),
    el('h2', {}, done.title),
    el('p', {}, done.skills.join(', ')),
  );
}
