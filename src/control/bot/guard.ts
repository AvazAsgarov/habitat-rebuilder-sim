/** Watches over a movement, and ends it when something makes it pointless. */
import { needsRepair } from '../repair';
import type { Keys, Player } from '../autopilot/player';
import { isAcross } from './border';
import type { Caution } from './caution';
import type { SkillLevel } from './skills';
import type { Trouble, TroubleWatch } from './trouble';

export class Guard {
  private readonly isBroken = this.later(() => needsRepair(this.player.own.damage?.broken ?? []));
  private readonly isOver = this.later(() => isAcross(this.player));

  constructor(
    private readonly player: Player,
    private readonly skill: SkillLevel,
    private readonly caution: Caution,
    private readonly watch: TroubleWatch,
  ) {}

  /** Does a job until it is done, or until there is trouble or a reason to stop. */
  *unless<Result, Reason extends string>(
    job: Keys<Result>,
    stop: () => Reason | null,
    matters: (trouble: Trouble) => boolean = () => true,
  ): Keys<Result | Reason | Trouble> {
    for (;;) {
      const trouble = this.trouble();
      if (trouble && matters(trouble)) return trouble;
      const reason = stop();
      if (reason) return reason;
      const step = job.next();
      if (step.done) return step.value;
      yield step.value;
    }
  }

  /** True once something has been so for as long as this driver needs to notice it. */
  later(isSo: () => boolean): () => boolean {
    let since: number | null = null;
    return () => {
      if (!isSo()) since = null;
      else since ??= this.player.time;
      return since !== null && this.player.time - since > this.skill.notices;
    };
  }

  /** A new move: whatever blocked the last one may not be in its way. */
  next(): void {
    this.caution.blockedSince = null;
  }

  /** After a way out of trouble the driver looks at everything with fresh eyes. */
  reset(): void {
    this.next();
    this.watch.reset();
  }

  private trouble(): Trouble | null {
    const { caution, watch, player, skill } = this;
    const { blockedSince } = caution;
    if (this.isBroken()) return 'broken';
    if (this.isOver()) return 'across';
    if (blockedSince !== null && player.time - blockedSince > skill.notices) return 'blocked';
    if (watch.isStuck) return 'stuck';
    return watch.isPushed ? 'pushed' : null;
  }
}
