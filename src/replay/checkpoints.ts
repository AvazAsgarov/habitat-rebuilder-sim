import type { SavedWorld, World } from '../sim/types';

interface Checkpoint<Memory> {
  readonly world: SavedWorld;
  readonly memory: Memory;
}

/**
 * Moments of a match from which it can go on. The world is saved here; `Memory` is all else that the
 * match remembers at that moment, and it must never change afterwards.
 */
export class Checkpoints<Memory> {
  private readonly points: Checkpoint<Memory>[] = [];

  constructor(
    private readonly world: World,
    private readonly keepSeconds: number,
  ) {}

  /** Keeps the present moment, and forgets moments that are too old. */
  keep(memory: Memory): void {
    const world = this.world.save();
    this.points.push({ world, memory });
    const oldest = world.tick - this.keepSeconds * this.world.rate;
    while (this.points[0]!.world.tick < oldest) this.points.shift()!.world.release();
  }

  /** The step of the first moment that is kept, or null. */
  get start(): number | null {
    return this.points[0]?.world.tick ?? null;
  }

  /**
   * Takes the world back to the last moment at or before a step, or to the first one that is kept.
   * All later ones are forgotten. Null when there is none.
   */
  goBack(tick: number): Memory | null {
    while (this.points.length > 1 && this.points.at(-1)!.world.tick > tick) {
      this.points.pop()!.world.release();
    }
    const point = this.points.at(-1);
    if (!point) return null;
    this.world.restore(point.world);
    return point.memory;
  }

  dispose(): void {
    for (const { world } of this.points.splice(0)) world.release();
  }
}
