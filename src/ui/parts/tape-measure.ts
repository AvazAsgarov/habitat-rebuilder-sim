/** The score on a tape measure, with the best result so far marked on it. */
import { scaleFor } from '../logic/scale';
import { formatPoints } from '../logic/format';
import { el, reducedMotion, svg } from './dom';

export function tapeMeasure(total: number, best: number | null, bestName: string): HTMLElement {
  const { from, to, step } = scaleFor(best === null ? [total] : [total, best]);
  const percent = (points: number): number => ((points - from) / (to - from)) * 100;
  const [zero, end] = [percent(0), percent(total)];
  const small = step / 5;

  const ticks: string[] = [];
  for (let at = from; at <= to; at += small) {
    ticks.push(`M${percent(at).toFixed(2)} 0V${at % step === 0 ? 10 : 5}`);
  }
  const numbers: HTMLElement[] = [];
  for (let at = from; at <= to; at += step) {
    numbers.push(el('span', { style: `left: ${percent(at)}%` }, formatPoints(at)));
  }

  const tape = el('div', {
    class: total < 0 ? 'measure-tape is-negative' : 'measure-tape',
    style: `left: ${Math.min(zero, end)}%; width: ${Math.abs(end - zero)}%`,
  });
  const element = el(
    'div',
    { class: 'measure', 'aria-hidden': 'true' },
    best === null
      ? null
      : el(
          'p',
          {
            class: percent(best) > 60 ? 'measure-best is-late' : 'measure-best',
            style: `left: ${percent(best)}%`,
          },
          el('span', {}, `${bestName} ${formatPoints(best)}`),
        ),
    el(
      'div',
      { class: 'measure-scale' },
      tape,
      svg(
        `<svg viewBox="0 0 100 10" preserveAspectRatio="none"><path d="${ticks.join('')}"/></svg>`,
      ),
    ),
    el('div', { class: 'measure-numbers' }, ...numbers),
  );
  if (!reducedMotion()) {
    // The tape is pulled out from zero.
    tape.style.transformOrigin = total < 0 ? 'right' : 'left';
    tape.animate([{ transform: 'scaleX(0)' }, { transform: 'scaleX(1)' }], {
      duration: 700,
      easing: 'cubic-bezier(0.16, 1, 0.3, 1)',
    });
  }
  return element;
}
