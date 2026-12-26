/**
 * The tournament that was played last. It is saved with every start and every result, so it goes on
 * after the page was closed, and in every tab.
 */
import { ROBOTS } from '../robots';
import { RULES, type RuleId } from '../spec/rules';
import { TREE_VALUES, isOneOf } from './choices';
import { isRecord, onOtherTab, read, remove, write } from './storage';
import type { OtherMatch, Round, RoundResult, TeamPoints, Tournament } from './types';

const NAME = 'tournament';

/** Null when there is none, or none that can go on: its robot may be gone since an older version. */
export function loadTournament(): Tournament | null {
  const stored = read(NAME);
  return isTournament(stored) ? stored : null;
}

/** False when the browser did not take it. Then it lasts as long as the page is open. */
export const saveTournament = (tournament: Tournament): boolean => write(NAME, tournament);

export const clearTournament = (): void => remove(NAME);

/** Reports it again whenever another tab has played a match, begun a new one or deleted it. */
export const followTournament = (changed: (tournament: Tournament | null) => void): void =>
  onOtherTab(NAME, () => changed(loadTournament()));

function isTournament(value: unknown): value is Tournament {
  if (!isRecord(value)) return false;
  const { seed, robotId, crew, treeValue, rounds } = value;
  return (
    Number.isInteger(seed) &&
    ROBOTS.some(({ id }) => id === robotId) &&
    typeof crew === 'boolean' &&
    isOneOf(TREE_VALUES, treeValue) &&
    isListOf(rounds, isRound) &&
    rounds.length > 0
  );
}

const isRound = (value: unknown): value is Round =>
  isRecord(value) &&
  typeof value.rival === 'string' &&
  isListOf(value.others, isOtherMatch) &&
  Number.isInteger(value.starts) &&
  (value.result === null || isRoundResult(value.result));

const isOtherMatch = (value: unknown): value is OtherMatch =>
  isListOf(value, isTeamPoints) && value.length === 2;

const isTeamPoints = (value: unknown): value is TeamPoints =>
  isRecord(value) && typeof value.team === 'string' && Number.isFinite(value.points);

const isRoundResult = (value: unknown): value is RoundResult =>
  isRecord(value) &&
  [value.points, value.trees, value.rivalPoints].every(Number.isFinite) &&
  isRecord(value.costs) &&
  Object.entries(value.costs).every(
    ([rule, points]) => RULES[rule as RuleId] !== undefined && Number.isFinite(points),
  );

const isListOf = <T>(value: unknown, isItem: (item: unknown) => item is T): value is T[] =>
  Array.isArray(value) && value.every(isItem);
