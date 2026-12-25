/** A sentence that changes faster than anybody can read helps nobody. */
import type { DrillStatus, Instruction } from './drill';

/** Every sentence stands for at least this long, in seconds. */
const STAYS = 0.3;

const isSame = (a: Instruction, b: Instruction): boolean =>
  a.task === b.task && a.keys?.join() === b.keys?.join();

export class SteadyInstruction {
  private shown: Instruction | null = null;
  private since = 0;

  /** `time` counts in steps of play, in seconds. `isOver`: the sentence says why, and at once. */
  hold(status: DrillStatus, time: number, isOver: boolean): DrillStatus {
    const { task, keys, ...rest } = status;
    const next = { task, ...(keys && { keys }) };
    if (isOver || !this.shown || (!isSame(next, this.shown) && time - this.since >= STAYS)) {
      this.shown = next;
      this.since = time;
    }
    return { ...rest, ...this.shown };
  }
}
