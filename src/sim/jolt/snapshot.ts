/** The complete state of the engine at one moment, kept in the engine's own memory. */
import type Jolt from 'jolt-physics/wasm';
import type { Engine } from './engine';

export class EngineSnapshot {
  private readonly recorder: Jolt.StateRecorderImpl;

  constructor(private readonly engine: Engine) {
    this.recorder = new engine.jolt.StateRecorderImpl();
    engine.system.SaveState(this.recorder);
  }

  restore(): void {
    this.recorder.Rewind();
    if (!this.engine.system.RestoreState(this.recorder)) {
      throw new Error('The physics engine could not restore a saved moment');
    }
    this.engine.readSpeeds();
  }

  release(): void {
    this.engine.jolt.destroy(this.recorder);
  }
}
