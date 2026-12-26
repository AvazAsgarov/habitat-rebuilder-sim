import { expect, test } from 'vitest';
import { SKILLS } from '../progress';
import { MODES } from './list';

const drills = MODES.filter(({ drill }) => drill);
const trainedBy = (id: string): readonly string[] =>
  SKILLS.find((skill) => skill.id === id)!.modeIds;

test('every drill has a step in the learning path', () => {
  const trained = new Set(SKILLS.flatMap(({ modeIds }) => modeIds));
  expect(drills.filter(({ id }) => !trained.has(id))).toEqual([]);
});

test('whoever drives for stars in every drill drives in all of them', () => {
  // In a drill with situations one decides. It has a step of its own.
  const driving = drills.filter(({ drill }) => !drill!.situations).map(({ id }) => id);
  for (const step of ['two-stars', 'all-stars']) {
    expect([...trainedBy(step)].sort(), step).toEqual(driving.sort());
  }
});
