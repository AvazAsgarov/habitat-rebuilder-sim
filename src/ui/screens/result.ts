/** The result: the total first, then the bill it came from, with a tip for every penalty. */
import type { MatchResult } from '../../modes/types';
import type { SavedResult } from '../../progress/types';
import { makeBill, sumOf, type BillLine } from '../logic/bill';
import { formatMoment, formatPoints } from '../logic/format';
import { withHelp } from '../logic/names';
import { compareWithBest, nextStep } from '../logic/verdict';
import { el, ignoreHeldKeys, walkWithArrows } from '../parts/dom';
import { icon } from '../parts/icons';
import { mainButton, sheet } from '../parts/sheet';
import { tapeMeasure } from '../parts/tape-measure';
import type { UiActions, UiData } from '../types';

/** The match can end while the player still presses Space. */
const GUARD_MS = 1000;

const NOT_SAVED =
  'This result is not saved. Your browser does not let this page store it, so it is gone when you close the page.';

/** True for an empty container as well as for a lonely cone or a tree still in the claw. */
const NOTHING =
  'Nothing counted. A tree starts with a block on the container floor, let go by the robot.';

export interface ResultScreen {
  readonly element: HTMLElement;
  show(result: MatchResult, best: SavedResult | null, saved: boolean): void;
  focus(): void;
}

export function createResult({ modes, robots }: UiData, actions: UiActions): ResultScreen {
  const main = el('div', { class: 'column-main' });
  const bill = el('div', {
    class: 'column-side scroll',
    tabindex: 0,
    role: 'region',
    'aria-label': 'How the score came together',
  });

  const again = mainButton('Play again');
  again.addEventListener('click', () => actions.restart());
  const home = el('button', { type: 'button', class: 'button button-large' }, 'Home');
  home.addEventListener('click', () => actions.quit());
  const menu = el('div', { class: 'menu' }, again, home);
  walkWithArrows(menu);

  const element = el(
    'section',
    { class: 'screen result', 'aria-label': 'Result' },
    sheet('wide', main, bill),
  );
  const guard = ignoreHeldKeys(element);

  return {
    element,
    show(result, best, saved) {
      const mode = modes.find((candidate) => candidate.id === result.modeId);
      const seconds = mode?.seconds ?? null;
      const contest = {
        mode: mode?.title ?? result.modeId,
        robot: robots.find(({ id }) => id === result.robotId)?.name ?? result.robotId,
        treeValue: result.treeValue,
      };
      const { score } = result;
      const lines = makeBill(score, result.log);
      if (lines.total !== score.total) {
        console.error(`The bill gives ${lines.total}, the referee says ${score.total}`);
      }
      const step = nextStep(lines);
      const old = best?.total ?? null;
      const isBest = old !== null && score.total > old;

      main.replaceChildren(
        ...[
          el('h1', {}, contest.mode),
          el(
            'p',
            { class: 'played-with' },
            el('strong', {}, contest.robot),
            ` ${withHelp(result.level)}. A finished tree counts ${result.treeValue}.`,
          ),
          el(
            'p',
            { class: score.total < 0 ? 'total is-negative' : 'total' },
            el('strong', {}, formatPoints(score.total)),
            el('span', {}, 'points'),
          ),
          el(
            'p',
            { class: isBest ? 'compare is-best' : 'compare' },
            compareWithBest(score.total, best, contest),
          ),
          saved ? null : el('p', { class: 'not-saved' }, icon('minus'), NOT_SAVED),
          tapeMeasure(score.total, old, isBest ? 'Old best' : 'Best'),
          el('section', { class: 'next-step' }, el('h2', {}, step.title), el('p', {}, step.text)),
          menu,
        ].filter((item) => item !== null),
      );

      const during = (line: BillLine): string =>
        line.times.map((time) => formatMoment(time, seconds)).join(', ');
      bill.replaceChildren(
        ...[
          part('Points', lines.earned, NOTHING),
          part('Penalties at the end', lines.end),
          part('Penalties during the match', lines.play, null, during),
          lines.costliest ? null : part('Penalties', [], 'None.'),
          el(
            'p',
            { class: 'sum' },
            el('span', {}, 'Total'),
            el('strong', {}, formatPoints(score.total)),
          ),
        ].filter((item) => item !== null),
      );
      bill.scrollTop = 0;
    },
    focus() {
      guard.arm(GUARD_MS);
      again.focus({ preventScroll: true });
    },
  };
}

/** One part of the bill. Without lines it says so, or disappears when there is nothing to say. */
function part(
  title: string,
  lines: readonly BillLine[],
  none: string | null = null,
  when: ((line: BillLine) => string) | null = null,
): HTMLElement | null {
  if (lines.length === 0 && none === null) return null;
  return el(
    'section',
    { class: 'bill-part' },
    el('h2', {}, el('span', {}, title), pointsCell(sumOf(lines))),
    lines.length === 0 ? el('p', { class: 'none' }, none) : null,
    ...lines.map((line) =>
      el(
        'div',
        { class: 'bill-line' },
        el('strong', {}, line.rule.title),
        el('span', { class: 'bill-count' }, countOf(line)),
        pointsCell(line.sum),
        line.rule.tip
          ? el('p', {}, when ? el('b', {}, `${when(line)}. `) : null, line.rule.tip)
          : null,
      ),
    ),
  );
}

const pointsCell = (points: number): HTMLElement =>
  el('span', { class: points < 0 ? 'bill-sum is-loss' : 'bill-sum' }, formatPoints(points));

const countOf = ({ count, each }: BillLine): string =>
  each === null ? `${count}` : `${count} \u00d7 ${formatPoints(each)}`;
