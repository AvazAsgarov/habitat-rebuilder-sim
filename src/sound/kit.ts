/** The finished sounds, in the form in which the browser plays them. */
import type { KnockName } from './make/knocks';
import type { Made } from './make';
import type { Signal } from './make/signals';

export interface Kit {
  readonly signals: Partial<Record<Signal, AudioBuffer>>;
  readonly knocks: Partial<Record<KnockName, readonly AudioBuffer[]>>;
  hiss?: AudioBuffer;
  wander?: AudioBuffer;
  bodies?: readonly AudioBuffer[];
  hall?: AudioBuffer;
  crowd?: AudioBuffer;
}

export const emptyKit = (): Kit => ({ signals: {}, knocks: {} });

/** Lays a sound into the kit that the maker has finished. */
export function fill(kit: Kit, made: Made): void {
  const { waves, rate } = made;
  const one = (): AudioBuffer => bufferOf(waves, rate);
  const each = (): AudioBuffer[] => waves.map((wave) => bufferOf([wave], rate));
  switch (made.kind) {
    case 'signal':
      kit.signals[made.name] = one();
      break;
    case 'knock':
      kit.knocks[made.name] = each();
      break;
    case 'body':
      kit.bodies = each();
      break;
    default:
      kit[made.kind] = one();
  }
}

function bufferOf(waves: Made['waves'], rate: number): AudioBuffer {
  const buffer = new AudioBuffer({
    length: waves[0]!.length,
    numberOfChannels: waves.length,
    sampleRate: rate,
  });
  waves.forEach((wave, channel) => buffer.copyToChannel(wave, channel));
  return buffer;
}
