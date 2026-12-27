/** Spreads the matches of the strategy lab over workers, so that the page stays quick meanwhile. */
import { BUILDING_PLANS, type BuildingPlan } from '../control/bot';
import type { LabChoice, LabMatch, LabView, PlanRun } from '../modes/lab';
import type { FromLabWorker, ToLabWorker } from './lab-worker';

/**
 * One comparison should be over after this time, in milliseconds. The first answer is there long
 * before. The page is never sure with fewer than six fields. A quiet notebook played three of them
 * in 44 seconds, so six should fit.
 */
const BUDGET_MS = 100_000;
/** Fields that one comparison plays at most, with every plan. */
const MOST_FIELDS = 8;
/** More workers than this only make each other slow: they share the memory of the computer. */
const MOST_WORKERS = 9;
/** Processor cores that stay free for the page, its picture and everything else. */
const FREE_CORES = 2;

/** A match that somebody wants to watch. */
export type LabReview = Extract<FromLabWorker, { type: 'review' }> & {
  readonly choice: LabChoice;
};

/** Who hears from the laboratory. */
export interface LabAudience {
  show(view: LabView): void;
  open(review: LabReview): void;
  see(scene: Extract<FromLabWorker, { type: 'scene' }>): void;
}

export interface Surroundings {
  readonly makeWorker: () => Worker;
  readonly now: () => number;
  /** Processor cores of this computer. */
  readonly cores: number;
}

const real = (): Surroundings => ({
  makeWorker: () => new Worker(new URL('./lab-worker.ts', import.meta.url), { type: 'module' }),
  now: () => performance.now(),
  cores: navigator.hardwareConcurrency || FREE_CORES,
});

/** A match that is played right now. */
interface Running extends LabMatch {
  readonly worker: Worker;
  readonly keep: boolean;
  readonly begunAt: number;
}

const nameOf = ({ plan, seed }: Pick<LabMatch, 'plan' | 'seed'>): string => `${plan} ${seed}`;
const keyOf = ({ robotId, pace, treeValue, opponent }: LabChoice): string =>
  [robotId, pace, treeValue, opponent?.robotId, opponent?.skill].join();

export class Laboratory {
  /** Everything that was played since the page was loaded. A choice that comes back keeps its matches. */
  private readonly played = new Map<string, readonly PlanRun[]>();
  private choice: LabChoice | null = null;
  private readonly running = new Map<string, Running>();
  /** Somebody stopped them before their end. */
  private givenUp: readonly LabMatch[] = [];
  /** After a comparison: the workers that still have a match to watch. */
  private readonly keepers = new Map<BuildingPlan, Worker>();
  private hasFailed = false;
  private startedAt = 0;
  /** Fields begun since the start. */
  private begun = 0;
  /** Milliseconds that a match has taken lately. */
  private matchMs = 0;
  private watched: Worker | null = null;

  constructor(
    private readonly audience: LabAudience,
    private readonly around: Surroundings = real(),
  ) {}

  /** Shows what is known about a choice. A comparison of another one ends here. */
  choose(choice: LabChoice): void {
    if (!this.choice || keyOf(choice) !== keyOf(this.choice)) {
      this.end();
      this.choice = choice;
    }
    this.tell();
  }

  /** Plays the chosen robot with every plan, on fields that it has not played yet. */
  compare(): void {
    if (!this.choice || this.isRunning) return;
    this.end();
    this.startedAt = this.around.now();
    this.begun = 0;
    const { cores, makeWorker } = this.around;
    const count = Math.min(MOST_WORKERS, Math.max(1, cores - FREE_CORES));
    const workers = Array.from({ length: count }, makeWorker);
    for (const worker of workers) {
      worker.onmessage = ({ data }: MessageEvent<FromLabWorker>) => this.hear(worker, data);
      worker.onerror = ({ message }) => this.fail(message);
    }
    // The three plans always grow side by side. With one or two workers they share them.
    const places = Math.max(count, BUILDING_PLANS.length);
    for (let place = 0; place < places; place++) this.employ(workers[place % count]!, places);
    this.tell();
  }

  /**
   * The computer is quiet at once, and its memory is free: every worker has a physics engine of its
   * own. The results stay. Of the matches that are not over only the picture stays, and none can be
   * watched any more.
   */
  stop(): void {
    if (!this.isRunning && this.keepers.size === 0) return;
    const matches = this.isRunning ? [...this.running.values()] : this.givenUp;
    this.end();
    this.givenUp = matches;
    this.tell();
  }

  /** The match with this plan that was kept, from this second on. */
  watch(plan: BuildingPlan, from: number): void {
    const keeper = this.keepers.get(plan);
    if (!keeper || this.isRunning) return;
    this.watched = keeper;
    keeper.postMessage({ type: 'review', plan, from } satisfies ToLabWorker);
  }

  /** One picture of the match that is watched. */
  look(time: number): void {
    this.watched?.postMessage({ type: 'look', time } satisfies ToLabWorker);
  }

  private get isRunning(): boolean {
    return this.running.size > 0;
  }

  private get runs(): readonly PlanRun[] {
    return this.played.get(keyOf(this.choice!)) ?? [];
  }

  /** What a worker has sent before can still arrive, so nobody listens to it any more. */
  private end(): void {
    const players = [...this.running.values()].map(({ worker }) => worker);
    for (const worker of new Set([...players, ...this.keepers.values()])) {
      worker.onmessage = null;
      worker.terminate();
    }
    this.running.clear();
    this.givenUp = [];
    this.keepers.clear();
    this.watched = null;
    this.hasFailed = false;
  }

  private hear(worker: Worker, news: FromLabWorker): void {
    if (news.type === 'error') return this.fail(news.message);
    if (news.type === 'scene') return this.audience.see(news);
    if (news.type === 'review') return this.audience.open({ ...news, choice: this.choice! });
    const name = nameOf(news.type === 'done' ? news.run : news);
    const match = this.running.get(name)!;
    if (news.type === 'second') {
      this.running.set(name, { ...match, seconds: [...match.seconds, news.second] });
      return this.tell();
    }
    const places = this.running.size;
    this.running.delete(name);
    this.played.set(keyOf(this.choice!), [...this.runs, news.run]);
    if (match.keep) this.keepers.set(match.plan, worker);
    this.matchMs = this.around.now() - match.begunAt;
    this.employ(worker, places);
    this.tell();
  }

  /** The next match for a worker, or the evening off. So many matches are played side by side. */
  private employ(worker: Worker, places: number): void {
    const next = this.nextMatch(places);
    if (!next) {
      const isNeeded =
        [...this.running.values()].some((match) => match.worker === worker) ||
        [...this.keepers.values()].includes(worker);
      if (!isNeeded) worker.terminate();
      return;
    }
    const { plan, seed } = next;
    const keep = this.begun === 1;
    this.running.set(nameOf(next), {
      ...{ plan, seed, keep, worker, seconds: [], run: null },
      begunAt: this.around.now(),
    });
    const choice = this.choice!;
    worker.postMessage({ type: 'play', choice, plan, seed, keep } satisfies ToLabWorker);
  }

  /** Every field is played with all plans before the result says anything, so they come together. */
  private nextMatch(places: number): Pick<LabMatch, 'plan' | 'seed'> | null {
    const known = [...this.runs, ...this.running.values()];
    for (let seed = 1; ; seed++) {
      const here = known.filter((match) => match.seed === seed).map(({ plan }) => plan);
      const plan = BUILDING_PLANS.find((one) => !here.includes(one));
      if (!plan) continue;
      if (here.length === 0) {
        if (!this.isTimeForAField(places)) return null;
        this.begun += 1;
      }
      return { plan, seed };
    }
  }

  /** The first field is always played, however slow the computer is. */
  private isTimeForAField(places: number): boolean {
    if (this.begun === 0) return true;
    const passed = this.around.now() - this.startedAt;
    const rounds = Math.ceil(BUILDING_PLANS.length / places);
    return this.begun < MOST_FIELDS && passed + rounds * this.matchMs <= BUDGET_MS;
  }

  /** The engine's own words help a developer, not a student. */
  private fail(details: string): void {
    console.error('The strategy lab stopped:', details);
    this.end();
    this.hasFailed = true;
    this.tell();
  }

  private tell(): void {
    const { choice, isRunning, hasFailed, keepers, givenUp } = this;
    if (!choice) return;
    const done = this.runs.map((run): LabMatch => ({ ...run, run }));
    this.audience.show({
      choice,
      matches: [...done, ...givenUp, ...this.running.values()],
      isRunning,
      hasFailed,
      watchable: isRunning ? [] : [...keepers.keys()],
    });
  }
}
