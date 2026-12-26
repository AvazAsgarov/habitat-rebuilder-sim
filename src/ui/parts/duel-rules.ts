/** The rules that matter only when a second robot is on the field. */
import { RULES, type PenaltyId } from '../../spec/rules';
import { formatPoints } from '../logic/format';
import { el } from './dom';

const LINES: readonly {
  readonly rule?: PenaltyId;
  readonly title: string;
  readonly text: string;
}[] = [
  {
    title: 'The nursery belongs to both',
    text: 'Pick another piece when the other robot is closer.',
  },
  {
    rule: 'P-HIT',
    title: 'Do not run into the other robot',
    text: 'Every time you drive into the other robot, you lose points. If both are about equally fast, both lose points.',
  },
  {
    rule: 'P-CROSS',
    title: 'Stay on your side',
    text: 'You may touch both tapes. Behind them the side of the other team begins.',
  },
  {
    rule: 'P-LOOSE',
    title: 'Clean up your side',
    text: 'A loose piece on your side costs you points, even if the other robot pushed it there. We read the rules like this: it is free only if the other robot brought it while yours stood still.',
  },
  {
    title: 'Never block or ram on purpose',
    text: 'A real referee disqualifies a team for that.',
  },
];

export const duelRules = (): HTMLElement =>
  el(
    'ul',
    { class: 'duel-rules' },
    ...LINES.map(({ rule, title, text }) =>
      el(
        'li',
        {},
        el('div', {}, el('strong', {}, title), el('p', {}, text)),
        rule ? el('b', {}, formatPoints(RULES[rule].points)) : null,
      ),
    ),
  );
