/**
 * Runs the match next to the page, so that heavy physics never holds up the picture. The page sends
 * one input message per picture; each one advances the match by the time that has passed. While the
 * physics is behind, the page does not wait for the next picture.
 */
import wasmUrl from 'jolt-physics/jolt-physics.wasm.wasm?url';
import { Session } from '../modes';
import type { SessionOptions } from '../modes/types';
import { createWorld, fetchEngine } from '../sim';
import type { WorldSetup } from '../sim/types';
import { Pacer } from './pacer';
import type { FromWorker, Hands, ToWorker } from './protocol';

declare const self: DedicatedWorkerGlobalScope;

const RATE = 120;
/** Milliseconds of a match that runs ahead, until the page may ask for a picture again. */
const PORTION = 6;
/** Milliseconds between two messages of how far it is. */
const NEWS = 100;
const pacer = new Pacer(RATE);
/** The match in play, or the last one until the next start: it can still be watched again. */
let session: Session | null = null;
let paused = false;
/** Counts the starts, so that a slow start that was cancelled does not come back. */
let generation = 0;

const send = (message: FromWorker): void => self.postMessage(message);

function stop(): void {
  generation += 1;
  session?.dispose();
  session = null;
}

async function start(options: SessionOptions): Promise<void> {
  stop();
  const mine = generation;
  paused = false;
  let setup: WorldSetup | null = null;
  try {
    const next = await Session.create(options, (wanted) => {
      setup = wanted;
      return createWorld(wanted, { rate: RATE, wasmUrl });
    });
    if (mine !== generation) return next.dispose();
    session = next;
  } catch (error) {
    // Nobody waits for this match any more, and the one that is wanted now must not end with it.
    if (mine !== generation) return;
    throw error;
  }
  pacer.reset();
  send({ type: 'ready', setup: setup!, options, first: session.update() });
  if (session.truth) runAhead(session);
}

/** A match without a driver: as fast as it can, so that every scene is there when it is asked for. */
function runAhead(match: Session): void {
  let told = -Infinity;
  const { port1: here, port2: there } = new MessageChannel();
  here.onmessage = () => {
    if (match !== session) return here.close();
    const start = performance.now();
    while (!match.isOver && performance.now() - start < PORTION) match.step();
    if (match.isOver || start - told > NEWS) {
      told = start;
      const { log, known } = match.truth!;
      send({ type: 'truth', log, known, end: match.isOver ? match.recording.end : null });
    }
    if (match.isOver) here.close();
    else there.postMessage(null);
  };
  there.postMessage(null);
}

function advance(hands: readonly Hands[]): void {
  if (!session || session.isOver || paused) return send({ type: 'idle' });
  for (const [i, team] of session.teams.entries()) {
    const { held, pressed } = hands[i]!;
    session.setInput({ held: new Set(held), pressed: new Set(pressed) }, team);
  }
  const steps = pacer.due(performance.now());
  if (steps > 0) {
    const before = performance.now();
    for (let i = 0; i < steps; i++) session.step();
    pacer.took(steps, performance.now() - before);
  }
  sendUpdate(session);
}

function sendUpdate(from: Session): void {
  const update = from.update();
  send({ type: 'update', update, isBehind: pacer.isBehind, isSlow: pacer.isSlow });
}

function rewind(): void {
  if (!session) return send({ type: 'idle' });
  session.rewind();
  pacer.reset();
  sendUpdate(session);
}

function review(): void {
  if (!session) return send({ type: 'idle' });
  send({ type: 'review', ...session.review() });
}

function look(time: number): void {
  const seen = session?.lookAt(time);
  send(seen ? { type: 'scene', ...seen } : { type: 'idle' });
}

async function handle(message: ToWorker): Promise<void> {
  switch (message.type) {
    case 'start':
      return start(message.options);
    case 'input':
      return advance(message.hands);
    case 'pause':
      paused = message.paused;
      return pacer.reset();
    case 'pace':
      return session?.setPace(message.pace, message.team);
    case 'rescue':
      return session?.rescue();
    case 'finish':
      return session?.finish();
    case 'rewind':
      return rewind();
    case 'review':
      return review();
    case 'look':
      return look(message.time);
    case 'stop':
      return stop();
  }
}

// It travels while somebody still reads the menu. When that fails, the first match tries it again.
fetchEngine(wasmUrl).catch(() => {});

self.onmessage = (event: MessageEvent<ToWorker>) => {
  handle(event.data).catch((error: unknown) => {
    stop();
    send({ type: 'error', message: error instanceof Error ? error.message : String(error) });
  });
};
