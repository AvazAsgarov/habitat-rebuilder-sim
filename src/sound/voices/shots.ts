/** Plays finished sounds. There are only so many places, so an hour of play needs no more than a minute. */
import { gainNode } from './param';

export interface Shot {
  readonly buffer: AudioBuffer;
  /** Seconds on the clock of the loudspeaker. */
  readonly at: number;
  readonly gain: number;
  /** From -1 at the left to 1 at the right. */
  readonly pan: number;
  /** 0.5 plays half as fast and an octave lower. */
  readonly rate?: number;
  /** Hz. What is above gets lost: a soft blow is dull. */
  readonly bright?: number;
}

interface Place {
  readonly gain: GainNode;
  readonly tone: BiquadFilterNode;
  readonly side: StereoPannerNode;
  source: AudioBufferSourceNode | null;
  loudness: number;
  until: number;
}

const OPEN = 20000;

export class Shots {
  private readonly places: readonly Place[];

  constructor(
    private readonly ctx: BaseAudioContext,
    out: AudioNode,
    count: number,
  ) {
    this.places = Array.from({ length: count }, () => {
      const gain = gainNode(ctx, 0);
      const tone = new BiquadFilterNode(ctx, { type: 'lowpass', frequency: OPEN, Q: 0.5 });
      const side = new StereoPannerNode(ctx);
      gain.connect(tone).connect(side).connect(out);
      return { gain, tone, side, source: null, loudness: 0, until: -Infinity };
    });
  }

  /** When every place is taken, the quietest sound makes room for a louder one, or this one is left out. */
  play({ buffer, at, gain, pan, rate = 1, bright = OPEN }: Shot): void {
    const { ctx, places } = this;
    const place =
      places.find(({ until }) => until <= ctx.currentTime) ??
      places.reduce((least, one) => (one.loudness < least.loudness ? one : least));
    if (place.source) {
      if (place.until > ctx.currentTime && place.loudness >= gain) return;
      release(place);
    }
    const source = new AudioBufferSourceNode(ctx, { buffer, playbackRate: rate });
    source.connect(place.gain);
    place.gain.gain.setValueAtTime(gain, ctx.currentTime);
    place.tone.frequency.setValueAtTime(bright, ctx.currentTime);
    place.side.pan.setValueAtTime(pan, ctx.currentTime);
    Object.assign(place, { source, loudness: gain, until: at + buffer.duration / rate });
    source.onended = () => place.source === source && release(place);
    source.start(at);
  }

  /** Everything ends now, also what was still to come. */
  stop(): void {
    this.places.forEach(release);
  }
}

function release(place: Place): void {
  const { source } = place;
  if (!source) return;
  place.source = null;
  place.until = -Infinity;
  source.onended = null;
  source.stop();
  source.disconnect();
}
