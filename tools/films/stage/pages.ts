/** The pages of the menu that a film shows, and what happens on them while it runs. */
import type { LabMatch, PlanRun } from '../../../src/modes/lab';
import { SKILLS } from '../../../src/progress/path';
import type { Settings } from '../../../src/progress/types';
import { MATCH_SECONDS } from '../../../src/spec/rules';
import type { GameUi } from '../../../src/ui/types';
import { dayAfter } from './day';
import { LAB_CHOICE } from './lab';

export interface Page {
  /** The robot that the player has chosen. */
  readonly robot: string;
  open(ui: GameUi, settings: Settings): void;
  /** Before every picture. `at` is the second of the film. */
  draw(ui: GameUi, at: number): void;
}

/** The player of the films has not played before. */
export const NOBODY = { results: [], runs: [], steps: [] };

/** Second in which the result of the fourth match comes. */
const NEWS = 0.9;

/** Between two matches: the fourth result comes, and the teams move to their new places. */
function tournament(): Page {
  let isOld = true;
  const show = (ui: GameUi, settings: Settings, matches: number): void => {
    ui.showHome(settings, NOBODY, {}, dayAfter(matches));
    ui.openTournament();
  };
  let chosen: Settings;
  return {
    robot: 'roller-tube',
    open(ui, settings) {
      chosen = { ...settings, modeId: 'tournament' };
      show(ui, chosen, 3);
    },
    draw(ui, at) {
      if (!isOld || at < NEWS) return;
      isOld = false;
      show(ui, chosen, 4);
    },
  };
}

/** Seconds in which the curves grow from the start of the matches to their end. */
const GROWS = 3;

/** Three plans, and each of them was really played. */
function lab(played: readonly PlanRun[]): Page {
  return {
    robot: LAB_CHOICE.robotId,
    open(ui, settings) {
      ui.showHome(settings, NOBODY, {}, dayAfter(0));
      const cards = [...document.querySelectorAll('button')];
      cards.find(({ textContent }) => textContent?.startsWith('Strategy lab'))!.click();
      this.draw(ui, 0);
    },
    draw(ui, at) {
      const seconds = Math.min(1 + Math.round((at / GROWS) * MATCH_SECONDS), MATCH_SECONDS + 1);
      const isRunning = seconds <= MATCH_SECONDS;
      const matches = played.map((run): LabMatch => ({
        ...{ plan: run.plan, seed: run.seed, seconds: run.seconds.slice(0, seconds) },
        run: isRunning ? null : run,
      }));
      const state = { isRunning, hasFailed: false, watchable: [], coming: [] };
      ui.showLab({ choice: LAB_CHOICE, matches, ...state });
    },
  };
}

/** The learning path of somebody who has finished five of its steps. */
function path(): Page {
  const steps = SKILLS.slice(0, 5).map(({ id }) => id);
  return {
    robot: 'class-bot-plus',
    open(ui, settings) {
      ui.showHome(settings, { ...NOBODY, steps }, {}, dayAfter(0));
      document.querySelector<HTMLButtonElement>('.path-link')!.click();
    },
    draw() {},
  };
}

export type PageName = 'tournament' | 'lab' | 'path';
/** `runs` are the matches of the lab. */
export const pageOf = (name: PageName, runs: readonly PlanRun[]): Page =>
  ({ lab: () => lab(runs), path, tournament })[name]();
