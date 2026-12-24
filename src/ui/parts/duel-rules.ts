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
    text: 'Both robots may drive and collect everywhere in it. Pick another piece when the bot is closer.',
  },
  {
    rule: 'P-HIT',
    title: 'Do not run into the other robot',
    text: 'Who drives into the other robot or pushes it away has to pay. If both are about equally fast, both pay.',
  },
  {
    rule: 'P-CROSS',
    title: 'Stay on your side',
    text: 'You may touch your own tape. The tape next to it already belongs to the other side.',
  },
  {
    rule: 'P-LOOSE',
    title: 'Clean up your side',
    text: 'Every loose piece on it costs you points at the end, no matter who pushed it there.',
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
