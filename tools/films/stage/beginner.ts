/** Somebody who has never played: the display says what to do now, as in the first match of everybody. */
import { PathWatch } from '../../../src/app/path-watch';
import type { ModeDefinition, SessionStatus } from '../../../src/modes/types';
import { nextStep, pathOf, type Skill } from '../../../src/progress';
import type { GameUi } from '../../../src/ui/types';
import { NOBODY } from './pages';

export class Beginner {
  /** The step of the learning path that the match is played for. */
  step: Skill | null = nextStep(pathOf(NOBODY))!.skill;
  private readonly watch: PathWatch;
  private readonly done: string[] = [];

  constructor(mode: ModeDefinition) {
    this.watch = new PathWatch(mode, NOBODY, this.step);
  }

  /** A step that is done makes room for the next one. */
  see(status: SessionStatus, ui: GameUi): void {
    const reached = this.watch.see(status);
    this.done.push(...reached.map(({ id }) => id));
    if (!this.step || !reached.includes(this.step)) return;
    this.step = this.watch.next({ ...NOBODY, steps: this.done });
    ui.showStepReached(this.step);
  }
}
