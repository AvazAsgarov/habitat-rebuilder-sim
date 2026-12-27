/**
 * The board of a drill, for one glance: the steps on the left, the number it is about in the middle,
 * and on the right the stars that this run can still earn.
 */
import type {
  Driven,
  DrillStatus,
  Measure,
  ModeDefinition,
  SessionStatus,
  Stars,
} from '../../modes';
import type { BestRun } from '../../progress';
import { bestText, describeGap, formatRunning, limitFor, starsInReach } from '../logic/drill';
import { formatMeasure } from '../logic/format';
import { isOver } from '../logic/phase';
import { createClock } from './clock';
import { el, liveText, onChange } from './dom';
import { starRow } from './stars';

export interface DrillBoard {
  readonly element: HTMLElement;
  start(mode: ModeDefinition, driven: Driven): void;
  update(status: SessionStatus): void;
  /** The best run so far. */
  setBest(best: BestRun | null): void;
  /** Seconds behind the best run, negative for ahead, null while that is not known. */
  setGap(gap: number | null): void;
}

export function createDrillBoard(): DrillBoard {
  const clock = createClock();
  const own = createSteps('You');
  const rival = createSteps('Rival');
  const steps = el('div', { class: 'drill-steps' }, own.element, rival.element, clock.element);
  const label = el('span', { class: 'score-name' });
  const number = el('strong', {});
  const setNumber = liveText(number);
  const unit = el('span', { class: 'drill-unit' });
  const race = el('p', { class: 'drill-race' });
  const setRace = onChange((text: string) => {
    race.textContent = text;
  });
  const stars = el('div', {});
  const limit = el('span', { class: 'drill-limit' });

  let mode: ModeDefinition | null = null;
  let driven: Driven = { robotId: '', pace: 'calm' };
  let best = '';
  let shown: Stars | null = null;
  const setStars = (left: Stars): void => {
    if (left === shown) return;
    shown = left;
    stars.replaceChildren(starRow(left, `${left} of 3 stars in reach`));
    limit.textContent = limitFor(mode!.drill!, driven, left);
  };

  const showSteps = ({ done, of, rival: other }: DrillStatus): void => {
    own.show(done, of);
    rival.element.hidden = !other;
    steps.classList.toggle('has-rival', other !== undefined);
    if (other) rival.show(other.done, other.of);
  };

  const setGap = (gap: number | null): void => {
    const { side, text } = gap === null ? { side: '', text: best } : describeGap(gap);
    race.dataset.side = side;
    setRace(text);
  };

  const setBest = (run: BestRun | null): void => {
    const measure = mode?.drill!.measure;
    best = (run && measure ? bestText(run, measure) : measure?.place) ?? '';
    setGap(null);
  };

  return {
    element: el(
      'div',
      { class: 'scoreboard drill-board', hidden: true },
      steps,
      el('div', { class: 'drill-number' }, label, el('p', {}, number, unit), race),
      el('div', { class: 'drill-stars' }, stars, limit),
    ),
    start(next, nextDriven) {
      mode = next;
      driven = nextDriven;
      const { measure } = next.drill!;
      label.textContent = measure.label;
      unit.textContent = measure.unit;
      clock.reset(next.seconds);
      setBest(null);
      // Another robot has other targets.
      shown = null;
      setStars(3);
    },
    update(status) {
      const { drill, pace, paces } = status;
      if (!drill || !mode) return;
      if (pace !== driven.pace || paces?.length !== driven.paces?.length) {
        // Another speed has other targets.
        driven = { ...driven, pace, ...(paces && { paces }) };
        shown = null;
      }
      const { value } = drill;
      const { unit } = mode.drill!.measure;
      clock.update(status);
      showSteps(drill);
      const isFinal = isOver(status);
      setNumber(numberOf(value, unit, isFinal));
      setStars(isFinal && value === null ? 0 : starsInReach(mode.drill!, driven, value));
    },
    setBest,
    setGap,
  };
}

/** Before the start a stopwatch says 0. A room that nobody has measured yet has no number. */
function numberOf(value: number | null, unit: Measure['unit'], isFinal: boolean): string {
  if (value === null) return unit === 's' && !isFinal ? formatRunning(0, unit) : '\u2013';
  // At the end the number stands still, and every digit counts.
  return isFinal ? formatMeasure(value, unit) : formatRunning(value, unit);
}

/** Steps done as filled places. The names stand there only when somebody else has steps too. */
function createSteps(name: string) {
  const places = el('span', { class: 'places', 'aria-hidden': 'true' });
  const count = el('strong', {});
  const element = el(
    'p',
    { class: 'drill-row' },
    el('span', { class: 'drill-who' }, name),
    places,
    count,
  );
  const setText = liveText(count);
  return {
    element,
    show(done: number, of: number) {
      if (places.childElementCount !== of) {
        places.replaceChildren(...Array.from({ length: of }, () => el('i', {})));
      }
      [...places.children].forEach((place, i) => place.classList.toggle('is-filled', i < done));
      setText(`${done} of ${of}`);
    },
  };
}
