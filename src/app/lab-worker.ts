/** Plays matches of the strategy lab next to the page, as fast as it can. */
import wasmUrl from 'jolt-physics/jolt-physics.wasm.wasm?url';
import type { BuildingPlan } from '../control/bot';
import type { Session } from '../modes';
import type { Review } from '../modes/clips';
import type { SessionUpdate } from '../modes/types';
import { runPlan, type LabChoice, type PlanRun, type Second } from '../modes/lab';
import { createWorld } from '../sim';
import type { WorldSetup } from '../sim/types';
import type { FromWorker } from './protocol';

declare const self: DedicatedWorkerGlobalScope;

export type ToLabWorker =
  | {
      readonly type: 'play';
      readonly choice: LabChoice;
      readonly plan: BuildingPlan;
      readonly seed: number;
      /** Its recording stays, instead of the one with the same plan that is there. */
      readonly keep: boolean;
    }
  /** To be watched from this second on. */
  | { readonly type: 'review'; readonly plan: BuildingPlan; readonly from: number }
  /** One picture of the match that was asked for last. */
  | { readonly type: 'look'; readonly time: number };

export type FromLabWorker =
  /** The next second of a match has been played. */
  | {
      readonly type: 'second';
      readonly plan: BuildingPlan;
      readonly seed: number;
      readonly second: Second;
    }
  | { readonly type: 'done'; readonly run: PlanRun }
  | ({
      readonly type: 'review';
      readonly setup: WorldSetup;
      readonly from: number;
      /** The picture of that second. */
      readonly first: Pick<SessionUpdate, 'scene' | 'status'>;
    } & Review)
  | Extract<FromWorker, { type: 'scene' }>
  | { readonly type: 'error'; readonly message: string };

interface Kept {
  readonly setup: WorldSetup;
  readonly session: Session;
}

const kept = new Map<BuildingPlan, Kept>();
let watched: Kept | undefined;

const send = (news: FromLabWorker): void => self.postMessage(news);
/** On a small computer one worker plays several matches, a second of each in turn. */
const othersTurn = (): Promise<void> => new Promise((resolve) => setTimeout(resolve));

async function play({
  choice,
  plan,
  seed,
  keep,
}: Extract<ToLabWorker, { type: 'play' }>): Promise<void> {
  let setup: WorldSetup;
  const run = await runPlan(choice, plan, seed, {
    makeWorld(wanted) {
      setup = wanted;
      return createWorld(wanted, { wasmUrl });
    },
    onSession(session) {
      if (keep) kept.set(plan, { setup, session });
    },
    onSecond(second) {
      send({ type: 'second', plan, seed, second });
      return othersTurn();
    },
  });
  send({ type: 'done', run });
}

function handle(message: ToLabWorker): void | Promise<void> {
  if (message.type === 'play') return play(message);
  if (message.type === 'review') watched = kept.get(message.plan);
  if (!watched) return;
  const { session, setup } = watched;
  if (message.type === 'look') return send({ type: 'scene', ...session.lookAt(message.time)! });
  const { from } = message;
  send({ type: 'review', setup, from, first: session.lookAt(from)!, ...session.review() });
}

self.onmessage = async ({ data }: MessageEvent<ToLabWorker>) => {
  try {
    await handle(data);
  } catch (error) {
    send({ type: 'error', message: error instanceof Error ? error.message : String(error) });
  }
};
