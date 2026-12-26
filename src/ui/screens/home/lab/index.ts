/**
 * The strategy lab: a bot plays whole matches with three plans, and the page shows what each plan
 * would be worth at any moment. The chart grows while the matches are played.
 */
import { BUILDING_PLANS, type BotSkill, type BuildingPlan } from '../../../../control/bot';
import type { Pace } from '../../../../control/types';
import {
  finished,
  modeOf,
  sharedSeeds,
  summaryOf,
  verdictOn,
  type LabChoice,
  type LabView,
} from '../../../../modes/lab';
import { bestResult, paceOf } from '../../../../progress';
import type { Settings } from '../../../../progress/types';
import { MATCH_SECONDS } from '../../../../spec/rules';
import { formatCount } from '../../../logic/format';
import { PACE_NAMES, SKILL_NAMES } from '../../../logic/names';
import { curvesOf, lastSecond } from '../../../logic/plan-curves';
import { earlyWords, verdictWords, whyWords, type Words } from '../../../logic/plan-words';
import { choice } from '../../../parts/choice';
import { el, liveText } from '../../../parts/dom';
import { mainButton } from '../../../parts/sheet';
import type { UiActions, UiData } from '../../../types';
import type { HomeState } from '../state';
import { createPlanChart } from './chart';
import { createPlanIntro } from './intro';
import { createPlanTable } from './table';

type Rival = BotSkill | 'nobody';

const BEFORE: Words = {
  title: 'Which plan earns more?',
  detail:
    'A bot plays whole matches with each of these plans. That takes a minute or two, and longer on ' +
    'a slow computer.',
};
const PLAYING: Words = {
  title: 'The bot is playing',
  detail: 'The first answer comes after one match with each plan.',
};
const STOPPED: Words = {
  title: 'Stopped before the end',
  detail:
    'No field was played to its end with all three plans, so nobody can say which one is best.',
};
const FAILED: Words = {
  title: 'The matches could not be played',
  detail: 'Load the page again.',
};
const HONEST = 'A bot drives here, not you. Your own matches can come out differently.';

export function createLabPage(
  { robots }: UiData,
  actions: UiActions,
  change: (part: Partial<Settings>) => void,
) {
  let state: HomeState;
  let view: LabView | null = null;
  let isOpen = false;
  let rival: Rival = 'nobody';
  /** The second that somebody chose. Null follows the matches to their end. */
  let chosen: number | null = null;
  let drawing = 0;
  /** The button of the match that was watched last. */
  let watchedBy: HTMLElement | null = null;

  const robot = choice<string>({
    ...{ name: 'lab-robot', title: 'Robot' },
    options: robots.map(({ id, name }) => ({ value: id, label: name })),
    onChoose: (robotId) => change({ robotId }),
  });
  const pace = choice<Pace>({
    ...{ name: 'lab-pace', title: 'Speed' },
    options: (['calm', 'normal', 'full'] as const).map((value) => ({
      value,
      label: PACE_NAMES[value],
    })),
    onChoose: (one) => change({ pace: one }),
  });
  const rivals = choice<Rival>({
    ...{ name: 'lab-rival', title: 'Rival' },
    options: [
      { value: 'nobody', label: 'Nobody' },
      ...(['rookie', 'regular', 'champion'] as const).map((value) => ({
        value,
        label: SKILL_NAMES[value],
      })),
    ],
    onChoose(one) {
      rival = one;
      choose();
    },
  });

  const goLabel = el('span', {});
  const setGo = liveText(goLabel);
  const go = mainButton(goLabel);
  go.addEventListener('click', () =>
    view?.isRunning ? actions.lab.stop() : actions.lab.compare(),
  );

  const watch = (plan: BuildingPlan, at: number): void => {
    if (!view?.watchable.includes(plan)) return;
    const { activeElement } = document;
    watchedBy = activeElement instanceof HTMLButtonElement ? activeElement : null;
    actions.lab.watch(plan, at === MATCH_SECONDS ? 0 : at);
  };
  const chart = createPlanChart({
    choose(at) {
      chosen = at;
      drawMoment();
    },
    watch,
  });
  const table = createPlanTable({ watch, point: chart.point });

  const title = el('h2', {});
  const setTitle = liveText(title);
  const detail = el('p', {});
  const setDetail = liveText(detail);
  const reasons = el('ul', {});
  const count = el('p', { class: 'lab-count' });
  const setCount = liveText(count);
  const words = el(
    'section',
    { class: 'lab-words' },
    el('div', { role: 'status' }, title, detail),
    reasons,
    count,
  );
  const intro = createPlanIntro();
  const element = el(
    'div',
    { class: 'scroll lab' },
    el('div', { class: 'lab-choices' }, robot.element, pace.element, rivals.element, go),
    chart.element,
    el('div', { class: 'lab-below' }, table.element, words),
    intro.element,
  );

  const choiceNow = (): LabChoice => {
    const { settings } = state;
    const { robotId, botRobot, treeValue } = settings;
    const opponent = { robotId: botRobot === 'same' ? robotId : botRobot };
    return {
      ...{ robotId, treeValue, pace: paceOf(settings) },
      ...(rival !== 'nobody' && { opponent: { ...opponent, skill: rival } }),
    };
  };
  function choose(): void {
    robot.set(state.robot.id);
    pace.set(paceOf(state.settings));
    rivals.set(rival);
    if (isOpen) actions.lab.choose(choiceNow());
  }

  /** What the student has reached with the same robot, speed and rival. */
  function ownBest({ choice }: LabView): number | null {
    const { robotId, treeValue, opponent } = choice;
    const alike = state.results.filter(
      (result) =>
        result.pace === choice.pace &&
        result.opponent?.skill === opponent?.skill &&
        result.opponent?.robotId === opponent?.robotId,
    );
    return bestResult(alike, { modeId: modeOf(choice), robotId, treeValue })?.total ?? null;
  }

  /** The curves, and what the plans have at the second of the slider. */
  function drawMoment(): void {
    if (!view) return;
    const { isRunning, watchable, matches } = view;
    // An empty chart says nothing. Until there is something to see, the three plans have the page.
    element.classList.toggle('is-new', matches.length === 0);
    intro.show(state.robot);
    const curves = curvesOf(view);
    const last = lastSecond(curves);
    const at = last === null ? MATCH_SECONDS : Math.min(chosen ?? last, last);
    const showsEnds = !isRunning && last === MATCH_SECONDS;
    chart.show({ curves, at, showsEnds, own: ownBest(view) });
    table.show({ curves, at, watchable, robot: state.robot });
  }

  function drawWords(now: LabView): void {
    const { isRunning, hasFailed, matches, choice } = now;
    const runs = finished(matches);
    const verdict = verdictOn(runs, BUILDING_PLANS);
    const seeds = sharedSeeds(runs, BUILDING_PLANS);
    const each = `${formatCount(seeds.length, 'match', 'matches')} for each plan`;
    const words = hasFailed
      ? FAILED
      : verdict
        ? // Who is ahead can still change while the bot plays on.
          verdictWords({ ...verdict, isEnough: verdict.isEnough && !isRunning })
        : isRunning
          ? PLAYING
          : matches.length > 0
            ? STOPPED
            : BEFORE;
    setGo(isRunning ? 'Stop' : verdict ? 'More matches' : 'Compare');
    setTitle(words.title);
    setDetail(words.detail);
    const played = verdict ? `${each}${isRunning ? ' so far' : ''}. ` : '';
    setCount(isRunning || verdict ? played + HONEST : '');
    const why = (): string[] => {
      if (!verdict) return [];
      const summary = (plan: BuildingPlan) => {
        const own = runs.filter((run) => run.plan === plan && seeds.includes(run.seed));
        return { plan, summary: summaryOf(own) };
      };
      // Reasons for a lead that was only luck would teach something wrong.
      const loser = verdict.others.find(
        ({ beaten, isClearlyBeaten }) => isClearlyBeaten || beaten === verdict.matches,
      );
      // The curves still move while the bot plays.
      const early = isRunning ? null : earlyWords(curvesOf(now));
      return [
        ...(loser
          ? whyWords(summary(verdict.best.plan), summary(loser.plan), choice.treeValue)
          : []),
        ...(early ? [early] : []),
      ];
    };
    reasons.replaceChildren(...why().map((text) => el('li', {}, text)));
  }

  return {
    element,
    show(next: HomeState): void {
      state = next;
      choose();
    },
    /** Nobody waits for matches on a page that is closed. */
    setOpen(open: boolean): void {
      if (open === isOpen) return;
      isOpen = open;
      if (isOpen) choose();
      else actions.lab.stop();
    },
    /** The workers send news many times in a second, and the page draws them once per picture. */
    showLab(next: LabView): void {
      if (view && view.choice !== next.choice) chosen = null;
      view = next;
      drawing ||= requestAnimationFrame(() => {
        drawing = 0;
        drawWords(view!);
        drawMoment();
      });
    },
    /** After a match: whoever came with the keyboard goes on where they were. */
    focus: () => (watchedBy ?? go).focus({ preventScroll: true }),
  };
}
