/** Everything that is known about the player, also what another tab has saved meanwhile. */
import type { MatchResult, ModeDefinition } from '../modes/types';
import {
  bestResult,
  bestRun,
  clearBestRuns,
  clearResults,
  clearSteps,
  followBestRuns,
  followResults,
  followSteps,
  isSaved,
  keepBestRun,
  keepStep,
  loadBestRuns,
  loadResults,
  loadSteps,
  saveResult,
  type BestRun,
  type Course,
  type Evidence,
  type SavedResult,
} from '../progress';

export interface Entry {
  /** The same match as it is kept. */
  readonly result: SavedResult;
  /** What there was to beat before it. */
  readonly best: SavedResult | null;
  readonly bestRun: BestRun | null;
  /** False when the browser did not keep it. Then it lasts as long as the page is open. */
  readonly saved: boolean;
}

export class Logbook {
  private results: readonly SavedResult[] = loadResults();
  private runs: readonly BestRun[] = loadBestRuns();
  private steps: readonly string[] = loadSteps();

  /** Calls back when another tab has changed something. */
  constructor(changed: () => void) {
    followResults((results) => {
      this.results = results;
      changed();
    });
    followBestRuns((runs) => {
      this.runs = runs;
      changed();
    });
    followSteps((steps) => {
      this.steps = steps;
      changed();
    });
  }

  get known(): Evidence {
    return { results: this.results, runs: this.runs, steps: this.steps };
  }

  runToBeat(course: Course): BestRun | null {
    return bestRun(this.runs, course);
  }

  add(match: MatchResult, { drill }: ModeDefinition): Entry {
    const best = bestResult(this.results, match);
    const situation = match.drill?.situation;
    const run = this.runToBeat({ ...match, situation });
    // Two new situations have nothing in common that could be compared.
    const isKept = !situation || drill?.situations?.prepared.some(({ id }) => id === situation);
    if (drill && isKept) {
      this.runs = keepBestRun(match, drill.measure.better, new Date(), this.runs);
    }
    this.results = saveResult(match, new Date(), this.results);
    const result = this.results[0]!;
    return { result, best, bestRun: run, saved: isSaved(result) };
  }

  reach(stepId: string): void {
    this.steps = keepStep(stepId, this.steps);
  }

  clear(): void {
    clearResults();
    clearBestRuns();
    clearSteps();
    this.results = [];
    this.runs = [];
    this.steps = [];
  }
}
