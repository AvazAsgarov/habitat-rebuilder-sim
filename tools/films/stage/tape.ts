/**
 * What a take sounds like. The stage writes down what the simulator would tell its sound, and when.
 * Afterwards the same code that makes the sound in the simulator plays it onto a tape instead of the
 * loudspeaker, as fast as the computer can. So sound and picture always belong together.
 */
import type { SoundView } from '../../../src/sound';
import { emptyKit, fill } from '../../../src/sound/kit';
import { makeCrowd, makeSounds, type Made } from '../../../src/sound/make';
import { Sound } from '../../../src/sound/view';
import { CrowdVoice } from '../../../src/sound/voices/crowd-voice';

const RATE = 48_000;
/** Seconds that are on the tape before and after the take, so that one shot can fade into the next. */
export const MARGIN = 0.25;
/** Seconds before that, in which the people in the hall reach their usual loudness. */
const SETTLES = 4;

type Told = Pick<SoundView, 'push' | 'show' | 'celebrate' | 'pause'>;
/** What the sound is told in a film, with the millisecond on the clock of the page. */
interface Line {
  readonly at: number;
  readonly tell: (sound: SoundView) => void;
}

/** Listens in the place of the sound. */
export class Script implements Told {
  readonly lines: Line[] = [];

  constructor(private readonly now: () => number) {}

  push: Told['push'] = (scene, status, atMs) => {
    const [still, then] = [structuredClone(scene), structuredClone(status)];
    this.write((sound) => sound.push(still, then, atMs));
  };
  show: Told['show'] = (scene, status, time, speed) => {
    const [still, then] = [structuredClone(scene), structuredClone(status)];
    this.write((sound) => sound.show(still, then, time, speed));
  };
  celebrate: Told['celebrate'] = (moments) => {
    if (moments.length > 0) this.write((sound) => sound.celebrate(moments));
  };
  pause: Told['pause'] = (paused) => this.write((sound) => sound.pause(paused));

  private write(tell: Line['tell']): void {
    this.lines.push({ at: this.now(), tell });
  }
}

/** The sound takes this for a loudspeaker that always runs. */
class Tape extends OfflineAudioContext {
  override get state(): AudioContextState {
    return 'running';
  }
  override resume(): Promise<void> {
    return Promise.resolve();
  }
  override suspend(): Promise<void> {
    return Promise.resolve();
  }
  close(): Promise<void> {
    return Promise.resolve();
  }
  /** At this second the tape stops for a moment, and somebody does something. */
  at(second: number, run: () => void): void {
    void super.suspend(second).then(() => {
      run();
      return super.resume();
    });
  }
}

/** Making them takes some seconds, so it is done once for all takes. */
let made: readonly Made[] = [];
const sounds = (): readonly Made[] => {
  if (made.length === 0) made = [...makeSounds(RATE), makeCrowd()];
  return made;
};

/** So long is a tape, with what is cut away at its beginning. */
const lengthOf = (seconds: number): number => SETTLES + seconds + 2 * MARGIN;
function withoutBeginning(whole: AudioBuffer): AudioBuffer {
  const from = Math.round(SETTLES * RATE);
  const cut = new AudioBuffer({
    ...{ length: whole.length - from, numberOfChannels: 2, sampleRate: RATE },
  });
  for (const ear of [0, 1]) cut.copyToChannel(whole.getChannelData(ear).subarray(from), ear);
  return cut;
}

/** Plays a script onto a tape, from the millisecond `begin` on. `load` says which match it is. */
export async function record(
  lines: readonly Line[],
  begin: number,
  seconds: number,
  load: (sound: SoundView) => void,
): Promise<AudioBuffer> {
  const long = lengthOf(seconds);
  const tape = new Tape(2, Math.ceil(long * RATE), RATE);
  Object.assign(window, {
    AudioContext: function () {
      return tape;
    },
  });
  const nothing = (): void => {};
  const sound = new Sound(3, {
    sounds: (_, take) => sounds().forEach(take),
    ...{ crowd: nothing, dispose: nothing },
  });
  load(sound);
  // Nobody clicks in a film.
  sound['speaker'].touched();
  const timeOf = ({ at }: Line): number => (at - begin) / 1000 + SETTLES + MARGIN;
  // With the first picture the hall fills. Then it stays until the take begins.
  lines[0]?.tell(sound);
  for (const time of new Set(lines.map(timeOf))) {
    if (time <= 0 || time >= long) continue;
    tape.at(time, () => {
      for (const line of lines) if (timeOf(line) === time) line.tell(sound);
    });
  }
  try {
    return withoutBeginning(await tape.startRendering());
  } finally {
    sound.dispose();
  }
}

/** How much quieter the people in the hall are while the film shows a page. */
const FAR = 0.35;
/** People somewhere else in the hall: under the pages of the menu, where no match is heard. */
export async function murmur(seconds: number): Promise<AudioBuffer> {
  const tape = new OfflineAudioContext(2, Math.ceil(lengthOf(seconds) * RATE), RATE);
  const kit = emptyKit();
  for (const one of sounds()) if (one.kind === 'crowd') fill(kit, one);
  const far = new GainNode(tape, { gain: FAR });
  far.connect(tape.destination);
  new CrowdVoice(tape, kit.crowd!, far);
  return withoutBeginning(await tape.startRendering());
}

/** The samples of a recording as a text that a browser can hand over: 16 bits, left and right in turn. */
export function textOf(buffer: AudioBuffer): string {
  const [left, right] = [buffer.getChannelData(0), buffer.getChannelData(1)];
  const samples = new Int16Array(2 * buffer.length);
  for (let i = 0; i < buffer.length; i++) {
    samples[2 * i] = Math.round(32767 * Math.max(-1, Math.min(1, left[i]!)));
    samples[2 * i + 1] = Math.round(32767 * Math.max(-1, Math.min(1, right[i]!)));
  }
  const bytes = new Uint8Array(samples.buffer);
  let text = '';
  for (let i = 0; i < bytes.length; i += 32768)
    text += String.fromCharCode(...bytes.subarray(i, i + 32768));
  return btoa(text);
}
