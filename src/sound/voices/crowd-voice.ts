/** The spectators of a tournament: they talk all the time, and louder when something happens. */
import { CHEER_DB, CROWD_DB } from '../levels';
import { KIT_DB } from '../make';
import { fromDb } from '../make/dsp';
import { gainNode } from './param';

/** Seconds until they have noticed, and until they have calmed down. */
const NOTICES = 0.25;
const EXCITED = 1.4;
const CALMS = 1.1;

export class CrowdVoice {
  private readonly source: AudioBufferSourceNode;
  private readonly level: GainNode;

  constructor(
    private readonly ctx: BaseAudioContext,
    buffer: AudioBuffer,
    out: AudioNode,
  ) {
    this.source = new AudioBufferSourceNode(ctx, { buffer, loop: true });
    this.level = gainNode(ctx, 0);
    this.source.connect(this.level).connect(out);
    this.source.start();
    this.level.gain.setTargetAtTime(fromDb(CROWD_DB - KIT_DB), ctx.currentTime, 0.8);
  }

  cheer(): void {
    const { gain } = this.level;
    const now = this.ctx.currentTime;
    gain.cancelScheduledValues(now);
    gain.setTargetAtTime(fromDb(CROWD_DB + CHEER_DB - KIT_DB), now, NOTICES);
    gain.setTargetAtTime(fromDb(CROWD_DB - KIT_DB), now + EXCITED, CALMS);
  }

  stop(): void {
    this.source.stop();
    this.level.disconnect();
  }
}
