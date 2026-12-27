/** What a match lacks that was played for a step of the learning path, in a few words. */
import type { MatchResult, ModeDefinition } from '../../modes/types';
import { lacks, type Lack, type SavedResult, type Step } from '../../progress';
import { MATCH_SECONDS } from '../../spec/rules';
import type { Advice } from './advice';
import { makeBill } from './bill';
import { modeOf, modeTitle } from './catalogue';
import { starGoal } from './drill';
import { formatClock, formatCount } from './format';
import { opponentName } from './names';

export interface EndedMatch {
  readonly result: MatchResult;
  /** The same match as the path sees it. */
  readonly saved: SavedResult;
  /** What to do for more points. */
  readonly advice: Advice | null;
}

/** In place of the usual advice, as long as the step is open. */
export function whatIsMissing(
  step: Step,
  match: EndedMatch,
  modes: readonly ModeDefinition[],
): Advice {
  const { skill } = step;
  const found = lacks(match.saved, skill);
  // After going back the display asks for a new match, so ending this one early was right.
  const all = found.includes('rewind') ? found.filter((lack) => lack !== 'time') : found;
  // In half a match nobody has lost yet.
  const told = skill.target.kind === 'win' ? all.slice(0, 1) : all;
  return {
    title: `Not yet: ${skill.title}`,
    text: told.map((lack) => sentence(lack, step, match, modes)).join(' '),
  };
}

function sentence(
  lack: Lack,
  { skill: { target }, missing }: Step,
  { result, saved, advice }: EndedMatch,
  modes: readonly ModeDefinition[],
): string {
  switch (lack) {
    case 'alone':
      return 'It counts only when you play alone.';
    case 'rewind':
      return 'It counts only without going back.';
    case 'match':
      return 'It needs a match against the clock.';
    case 'time':
      return `It ended ${formatClock(MATCH_SECONDS - saved.seconds)} too early.`;
    case 'cross':
      return 'No piece came over the bumper.';
    case 'block':
      return 'No block stands flat in a container.';
    case 'trees':
      return target.kind === 'trees' && target.trees > 1
        ? `You finished ${saved.trees} of ${target.trees} trees.`
        : 'No finished tree: two blocks and a cone on top.';
    case 'clean': {
      const { play, end } = makeBill(result.score, result.log);
      const titles = [...play, ...end].map(({ rule }) => rule.title);
      return `${titles.length === 1 ? 'Penalty' : 'Penalties'}: ${titles.join(', ')}.`;
    }
    case 'points': {
      const { total } = saved.opponent!;
      const gap = total - saved.total;
      const why =
        gap === 0 ? 'A draw is not enough.' : `${opponentName(saved.opponent!)} had ${gap} more.`;
      return advice ? `${why} ${advice.title}.` : why;
    }
    case 'stars': {
      const { stars } = target as Extract<typeof target, { kind: 'stars' }>;
      const mode = modeOf({ modes }, result.modeId);
      if (missing.includes(mode.id)) {
        const goal = starGoal(mode.drill!, result, stars);
        return `${formatCount(stars, 'star')}: ${goal}.`;
      }
      const others = missing.map((id) => modeTitle({ modes }, id));
      return `Still open: ${others.join(' and ')}.`;
    }
    case 'tournament':
      return 'It needs all five matches of one tournament.';
  }
}
