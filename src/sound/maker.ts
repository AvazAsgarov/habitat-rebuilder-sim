/**
 * Works the sounds out beside the page, so that neither the first click nor the first match waits for
 * them. It sends each one as soon as it is ready.
 */
import { makeCrowd, makeSounds, type Made } from './make';

declare const self: DedicatedWorkerGlobalScope;

/** `rate`: numbers a second for the loudspeaker. */
export type ToMaker =
  { readonly type: 'sounds'; readonly rate: number } | { readonly type: 'crowd' };

const send = (made: Made): void =>
  self.postMessage(
    made,
    made.waves.map(({ buffer }) => buffer),
  );

self.onmessage = ({ data }: MessageEvent<ToMaker>) => {
  if (data.type === 'crowd') return send(makeCrowd());
  for (const made of makeSounds(data.rate)) send(made);
};
