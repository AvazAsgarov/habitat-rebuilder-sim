/** The line beside Start: what this player has to beat in the chosen mode. */
import type { ModeDefinition } from '../../modes/types';
import { bestResult, nextToJudge, type BestRun, type Marks } from '../../progress';
import type { SavedResult, Settings } from '../../progress/types';
import { drillRecord, starSum } from './drill-record';
import { formatMeasure, formatPoints } from './format';
import { percentOf } from './judge-words';
import { conditionsOf } from './names';
import { recordAgainst } from './record';

export interface BestLine {
  readonly title: string;
  /** With how much help, and how fast the robot was. */
  readonly detail: string;
}

/** Null when there is nothing to beat yet. */
export function bestLine(
  { id: modeId, drill, opponent }: ModeDefinition,
  settings: Settings,
  results: readonly SavedResult[],
  runs: readonly BestRun[],
): BestLine | null {
  if (drill) {
    const run = drillRecord(runs, modeId, settings.robotId);
    const { unit } = drill.measure;
    if (run && drill.situations) {
      const { robotId } = settings;
      return { title: starSum(drill.situations, runs, { modeId, robotId }), detail: '' };
    }
    return (
      run && { title: `Best ${formatMeasure(run.value, unit)} ${unit}`, detail: conditionsOf(run) }
    );
  }
  // Who wins between two people is not one player's record.
  if (opponent === 'friend') return null;
  if (opponent) {
    const { played, won } = recordAgainst(results, settings.botSkill);
    return played > 0 ? { title: `Won ${won} of ${played}`, detail: '' } : null;
  }
  const { robotId, treeValue } = settings;
  const best = bestResult(results, { modeId, robotId, treeValue });
  // A first try often ends below zero. That is nothing to beat, and no way to greet a beginner.
  if (!best || best.total <= 0) return null;
  return { title: `Best ${formatPoints(best.total)}`, detail: conditionsOf(best) };
}

/** In "Be the referee": which match comes next, and how it went the last time. */
export function judgedLine(marks: Marks, count: number): BestLine | null {
  if (Object.keys(marks).length === 0) return null;
  const next = nextToJudge(marks, count);
  const mark = marks[next];
  return {
    title: `Match ${next} of ${count}`,
    detail: mark ? `your best here is ${percentOf(mark)}%` : '',
  };
}
