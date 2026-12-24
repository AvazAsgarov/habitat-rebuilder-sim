/** What a match against a bot says in words: who won, what decided it, and what to try next. */
import { BOT_SKILLS } from '../../control/bot';
import type { BotSkill } from '../../control/bot/types';
import type { Cause, Outcome, Reason } from '../../modes';
import { otherTeam, type Team } from '../../spec/field';
import { RULES, type PenaltyId } from '../../spec/rules';
import type { Bill, BillLine } from './bill';
import { formatCount } from './format';
import type { NextStep } from './verdict';

export type Ending = 'won' | 'lost' | 'draw';

export const endingOf = ({ winner }: Outcome, player: Team): Ending =>
  winner === null ? 'draw' : winner === player ? 'won' : 'lost';

export function headline(outcome: Outcome, player: Team): string {
  const ending = endingOf(outcome, player);
  if (ending === 'draw') return 'A draw';
  return `${ending === 'won' ? 'You win' : 'The bot wins'} by ${outcome.margin}`;
}

const isPenalty = (cause: Cause): cause is PenaltyId => cause !== 'trees' && cause !== 'blocks';
const quoted = (cause: PenaltyId): string => `\u201c${RULES[cause].title}\u201d`;
const nothingFor = (points: number): string => (points === 0 ? 'nothing' : `${points}`);

/** One or two sentences. Every number in them can be found in the bill next to it. */
export function whatDecided({ winner, margin, reasons }: Outcome, player: Team): string {
  const [first, ...others] = reasons;
  const nameOf = (team: Team): string => (team === player ? 'you' : 'the bot');

  /** A reason alone, as one of the sides of a draw. */
  const advantage = ({ cause, favours, gap }: Reason): string =>
    isPenalty(cause)
      ? `${quoted(cause)} cost ${nameOf(otherTeam(favours))} ${gap} more.`
      : `${cause === 'trees' ? 'Finished trees' : 'Single blocks'} gave ${nameOf(favours)} ${gap} more.`;

  if (!first) return 'Both teams did exactly the same.';
  if (winner === null) {
    const back = others.find(({ favours }) => favours !== first.favours);
    return back ? `${advantage(first)} ${advantage(back)}` : advantage(first);
  }

  const loser = otherTeam(winner);
  const decision = decisionOf(reasons, winner, nameOf);
  /** A mistake of the loser that was as big as the whole difference. */
  const throwaway = reasons.find(
    ({ cause, points }) => isPenalty(cause) && -points[loser] >= margin,
  );
  if (throwaway) {
    const turned = -throwaway.points[loser] - margin;
    const without = decision.about === throwaway ? 'it' : quoted(throwaway.cause as PenaltyId);
    const instead =
      turned === 0
        ? 'the match would have been a draw'
        : `${nameOf(loser)} would have won by ${turned}`;
    return `${decision.text} Without ${without} ${instead}.`;
  }
  const against = decision.about && others.find(({ favours }) => favours === loser);
  return against ? `${decision.text} ${advantage(against)}` : decision.text;
}

interface Decision {
  readonly text: string;
  /** Null when several reasons stand behind it together. */
  readonly about: Reason | null;
}

function decisionOf(
  reasons: readonly Reason[],
  winner: Team,
  nameOf: (team: Team) => string,
): Decision {
  const loser = otherTeam(winner);
  const first = reasons[0]!;
  const { cause, count, points, gap } = first;

  // Many small mistakes can weigh more than the biggest single reason.
  const penalties = reasons.filter((reason) => isPenalty(reason.cause));
  const together = penalties.reduce(
    (sum, reason) => sum + (reason.favours === winner ? reason.gap : -reason.gap),
    0,
  );
  if (together > gap) {
    const text = `Penalties decided it: they cost ${nameOf(loser)} ${together} more than ${nameOf(winner)}.`;
    return { text, about: null };
  }
  if (cause === 'trees') {
    const text = `Trees decided it: ${nameOf(winner)} finished ${count[winner]}, ${nameOf(loser)} ${count[loser]}.`;
    return { text, about: first };
  }
  if (cause === 'blocks') {
    const text = `Single blocks decided it: they gave ${nameOf(winner)} ${points[winner]}, ${nameOf(loser)} ${nothingFor(points[loser])}.`;
    return { text, about: first };
  }
  const text = `${quoted(cause)} decided it: it cost ${nameOf(loser)} ${-points[loser]}, ${nameOf(winner)} ${nothingFor(-points[winner])}.`;
  return { text, about: first };
}

/** One thing to do differently in the next match. */
export function nextTry(own: Bill, ending: Ending, margin: number, treeValue: number): NextStep {
  if (own.costliest) {
    const { title, tip } = own.costliest.rule;
    return { title: `Work on this: ${title.toLowerCase()}`, text: tip };
  }
  if (own.earned.length === 0) {
    return {
      title: 'Try this first',
      text: `Put one block in a container. That is already ${RULES['S-BLOCK1'].points} points.`,
    };
  }
  if (ending === 'lost') {
    const trees = Math.floor(margin / treeValue) + 1;
    return {
      title: 'You had no penalties',
      text: `So you only need more pieces: ${formatCount(trees, 'more finished tree')} would have won it.`,
    };
  }
  return ending === 'draw'
    ? { title: 'You had no penalties', text: 'One more block in a container would have won it.' }
    : { title: 'A clean win', text: 'No penalties at all. Now try to save one trip.' };
}

/** A defeat by this many trees says that another level teaches more. */
const FAR_BEHIND_TREES = 2;

/** The level to offer after a match, next to the same one again. Null when this one fits. */
export function otherLevel(
  skill: BotSkill,
  ending: Ending,
  margin: number,
  treeValue: number,
): BotSkill | null {
  const at = BOT_SKILLS.indexOf(skill);
  if (ending === 'won') return BOT_SKILLS[at + 1] ?? null;
  const farBehind = ending === 'lost' && margin >= FAR_BEHIND_TREES * treeValue;
  return farBehind ? (BOT_SKILLS[at - 1] ?? null) : null;
}

export interface DuelRow {
  readonly own: BillLine | null;
  readonly bot: BillLine | null;
}

/** The lines of both bills next to each other, one row per rule, in the order of the rules. */
export function sideBySide(own: readonly BillLine[], bot: readonly BillLine[]): DuelRow[] {
  return Object.keys(RULES).flatMap((id): DuelRow[] => {
    const lineOf = (lines: readonly BillLine[]) => lines.find(({ rule }) => rule.id === id) ?? null;
    const row = { own: lineOf(own), bot: lineOf(bot) };
    return row.own || row.bot ? [row] : [];
  });
}
