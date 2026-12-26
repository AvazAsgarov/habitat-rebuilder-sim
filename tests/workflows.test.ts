/**
 * GitHub measures with lists of its own: a workflow cannot ask the code which robots there are. A robot
 * that is missing there would keep its old numbers, and nobody would see it.
 */
import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { BOT_SKILLS } from '../src/control/bot';
import { MODES } from '../src/modes';
import { MATCHES } from '../src/modes/judging';
import { PACES } from '../src/progress';
import { ROBOTS } from '../src/robots';

const robot = ROBOTS.map(({ id }) => id);
const drill = MODES.filter((mode) => mode.drill).map(({ id }) => id);

test.each([
  { name: 'measure', lists: { robot, skill: BOT_SKILLS } },
  { name: 'measure-drills', lists: { robot, drill, pace: PACES } },
  { name: 'measure-judged', lists: { number: MATCHES.map((_, i) => String(i + 1)) } },
])('$name leaves nothing out', ({ name, lists }) => {
  const text = readFileSync(`.github/workflows/${name}.yml`, 'utf8');
  for (const [key, all] of Object.entries(lists)) {
    const [, list] = new RegExp(`^ +${key}: \\[(.*)\\]$`, 'm').exec(text) ?? [];
    expect(list?.split(', '), key).toEqual([...all]);
  }
});
