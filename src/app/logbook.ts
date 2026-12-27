/** Everything that is known about the player, also what another tab has saved meanwhile. */
import { FINGERPRINTS } from '../modes/judging';
import type { MatchResult, ModeDefinition } from '../modes/types';
import {
  bestResult,
  bestRun,
  clearBestRuns,
  clearMarks,
  clearResults,
  clearSteps,
  followBestRuns,
  followMarks,
  followResults,
  followSteps,
  isSaved,
  keepBestRun,
  keepMark,
  keepStep,
  loadBestRuns,
  loadMarks,
  loadResults,
  loadSteps,
  saveResult,
  type BestRun,
  type Course,
  type Evidence,
  type Mark,
  type Marks,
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
  private marks: Marks = loadMarks(FINGERPRINTS);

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
    followMarks(FINGERPRINTS, (marks) => {
      this.marks = marks;
      changed();
    });
  }

  get known(): Evidence {
    return { results: this.results, runs: this.runs, steps: this.steps };
  }

  /** Of the matches that the player has judged. */
  get judged(): Marks {
    return this.marks;
  }

  /** False when the browser did not keep it. */
  judge(number: number, mark: Mark): boolean {
    const { marks, isSaved } = keepMark(FINGERPRINTS, number, mark, this.marks);
    this.marks = marks;
    return isSaved;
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
    clearMarks();
    this.results = [];
    this.runs = [];
    this.steps = [];
    this.marks = {};
  }
}
