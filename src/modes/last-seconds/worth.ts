/**
 * What a decision is worth, and which points earn the stars.
 *
 * A prepared situation was measured: an automatic driver has followed every choice with every robot
 * at every speed. A choice is worth what the learner reaches in three of four runs, so a careful
 * student can do it in time. A new situation has only choices that were seen to fit, and there the
 * rules say what they bring.
 */
import type { TreeValue } from '../../spec/rules';
import { RULES } from '../../spec/rules';
import type { Driven, Explanation, StarTargets } from '../drill';
import data from '../measured-drills.json' with { type: 'json' };
import type { Measured } from '../star-targets';
import type { Choice, Situation } from './situation';

/** How many of its runs the learner has to do this well in. */
const SURELY = 3 / 4;

/** The name under which the runs of a choice are written down. */
export const courseOf = (situation: string, choice: string): string =>
  `last-seconds/${situation}/${choice}`;

const treesIn = ({ plan }: Choice): number =>
  plan.filter((job) => 'tree' in job || ('put' in job && job.put === 'cone' && job.on === 2))
    .length;

/** The runs were played for 140 points per tree. */
function forTreeValue(points: number, choice: Choice, treeValue: TreeValue): number {
  if (treeValue === 140) return points;
  // What the last piece of a tree brings. Without that many points the tree was not finished.
  const finish = RULES['S-CONE'].points + RULES['S-TREE'].points;
  const trees = Math.min(treesIn(choice), Math.max(0, Math.floor(points / finish)));
  return points - trees * RULES['S-TREE'].points;
}

export const surely = (runs: readonly (number | null)[]): number =>
  runs.map((run) => run ?? -Infinity).sort((a, b) => b - a)[Math.ceil(SURELY * runs.length) - 1]!;

export function worthOf(
  situation: Situation,
  choice: Choice,
  { robotId, pace, treeValue = 140 }: Driven,
): number {
  const measured = (data as Readonly<Record<string, Measured>>)[courseOf(situation.id, choice.id)];
  // Worth nothing until it is measured, or the first runs of a new choice could not be played.
  const runs = measured?.[robotId]?.[pace].learner ?? [0];
  return forTreeValue(choice.points ?? surely(runs), choice, treeValue);
}

/**
 * Three stars for as much as the best choice brings, two for the second best, one for anything won.
 * Where nothing can be won, one star is for everybody who has not done the worst.
 */
export function targetsOf(situation: Situation, driven: Driven): StarTargets {
  const worths = situation.choices.map((choice) => worthOf(situation, choice, driven));
  const [best, second] = worths as [number, number];
  const least = best > 0 ? 0 : Math.min(...worths);
  return [least + 1, Math.max(second, least + 1), best];
}

export function explain(situation: Situation, driven: Driven): Explanation {
  const choices = situation.choices.map((choice) => ({
    title: choice.title,
    points: worthOf(situation, choice, driven),
  }));
  const nothing = { title: 'Leave everything as it is', points: 0 };
  // Where that is the best choice, it has a name already.
  const all = choices[0]!.points > 0 ? [...choices, nothing] : choices;
  return { why: situation.why, choices: all.sort((a, b) => b.points - a.points) };
}
