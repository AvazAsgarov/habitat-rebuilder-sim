/** A word for each of the two who shared the robot. */
import type { Settings } from '../../../progress/types';
import type { Bill } from '../../logic/bill';
import { JOB_NAMES } from '../../logic/crew-calls';
import { formatPoints } from '../../logic/format';
import { swapJobs } from '../../logic/people';
import { jobWords } from '../../logic/two-people';
import { el } from '../../parts/dom';
import { icon } from '../../parts/icons';

export const crewSection = (bill: Bill): HTMLElement =>
  el(
    'dl',
    { class: 'crew-words' },
    ...jobWords(bill).map(({ job, text, points }) =>
      el(
        'div',
        {},
        el('dt', {}, el('span', { class: 'job', 'data-owner': job }, JOB_NAMES[job])),
        el(
          'dd',
          {},
          text,
          points < 0 ? el('b', { class: 'loss' }, formatPoints(points)) : icon('tick'),
        ),
      ),
    ),
  );

export const swapOffer = (settings: Settings) => ({
  label: 'Swap jobs',
  change: swapJobs(settings),
});
