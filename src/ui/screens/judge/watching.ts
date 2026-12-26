/** While the match runs: the button that stops it, and what was judged so far. */
import type { Judgement, Verdict, Violation } from '../../../modes/judging';
import { isWrong, markOf } from '../../../modes/judging';
import type { Call } from '../../../modes/judging';
import { RULES } from '../../../spec/rules';
import { judgeKey } from '../../logic/key-names';
import { SIDE_NAMES } from '../../logic/team-words';
import { clockAt } from '../../logic/time-line';
import { el, liveText, onChange } from '../../parts/dom';
import { icon, type IconName } from '../../parts/icons';
import type { JudgeActions, JudgeState } from '../../types';
import { mainKeyButton } from './key-button';

type Kind = 'right' | 'wrong' | 'missed' | 'open';
const SIGNS: Record<Kind, IconName> = {
  right: 'tick',
  wrong: 'cross',
  missed: 'eye',
  open: 'open',
};
const SPOKEN: Record<Kind, string> = {
  right: 'Right',
  wrong: 'Wrong call',
  missed: 'Missed',
  open: 'Hard to say',
};

interface Line {
  readonly kind: Kind;
  readonly time: number;
  readonly what: Pick<Call, 'rule' | 'team'>;
  /** Its scene can be watched. */
  readonly violation: Violation | null;
}

const kindOf = (verdict: Verdict): Kind | null => {
  if (verdict.kind === 'right' || verdict.kind === 'open') return verdict.kind;
  // It is in the list already, as something that was missed.
  if (verdict.kind === 'late') return null;
  return isWrong(verdict) ? 'wrong' : null;
};

/** Everything that was judged, the newest first. */
export function linesOf(calls: readonly Call[], { verdicts, missed }: Judgement): Line[] {
  const called = calls.flatMap((call, i): Line[] => {
    const verdict = verdicts[i]!;
    const kind = kindOf(verdict);
    if (!kind) return [];
    const violation = kind === 'right' && 'violation' in verdict ? verdict.violation : null;
    return [{ kind, time: call.time, what: call, violation }];
  });
  const unseen = missed.map((violation): Line => {
    const { time } = violation;
    return { kind: 'missed', time, what: violation, violation };
  });
  return [...called, ...unseen].sort((one, other) => other.time - one.time);
}

export const signOf = (kind: Kind): HTMLElement =>
  el(
    'i',
    { class: `sign sign-${kind}`, role: 'img', 'aria-label': SPOKEN[kind] },
    icon(SIGNS[kind]),
  );

export function createWatching(judge: () => JudgeActions) {
  let seconds = 0;
  const list = el('ol', { class: 'scroll judged' });
  const hint = el(
    'p',
    { class: 'judge-hint' },
    'Somebody broke a rule? Stop the match, then say who and what.',
  );
  const counts = {
    right: el('strong', {}),
    wrong: el('strong', {}),
    missed: el('strong', {}),
  };
  const setCounts = {
    right: liveText(counts.right),
    wrong: liveText(counts.wrong),
    missed: liveText(counts.missed),
  };
  const counter = (kind: 'right' | 'wrong' | 'missed'): HTMLElement =>
    el('p', {}, signOf(kind), counts[kind]);
  const stop = mainKeyButton('Stop', judgeKey('whistle'), () => judge().whistle());
  const waiting = el('p', { class: 'judge-waiting', role: 'status' }, 'The robots play on\u2026');

  const row = ({ kind, time, what, violation }: Line): HTMLElement => {
    const { rule, team } = what;
    const words = [
      signOf(kind),
      el('span', {}, el('b', {}, SIDE_NAMES[team]), ` ${RULES[rule].title}`),
      el('time', {}, clockAt(time, seconds)),
    ];
    if (!violation) return el('li', { class: `judged-row judged-${team}` }, ...words);
    const button = el(
      'button',
      { type: 'button', class: `judged-row judged-${team}`, title: 'Watch it again' },
      ...words,
    );
    button.addEventListener('mousedown', (event) => event.preventDefault());
    button.addEventListener('click', () => judge().watch(violation));
    return el('li', {}, button);
  };
  let calls: readonly Call[] = [];
  const setJudgement = onChange((judgement: Judgement) => {
    const lines = linesOf(calls, judgement);
    const mark = markOf(judgement);
    list.replaceChildren(...lines.map(row));
    hint.hidden = lines.length > 0;
    setCounts.right(String(mark.right));
    setCounts.wrong(String(mark.wrong));
    setCounts.missed(String(mark.missed));
  });

  return {
    element: el(
      'div',
      { class: 'judge-page' },
      stop,
      waiting,
      hint,
      el('div', { class: 'judge-counts' }, counter('right'), counter('wrong'), counter('missed')),
      list,
    ),
    open(matchSeconds: number) {
      seconds = matchSeconds;
    },
    draw(state: JudgeState) {
      calls = state.calls;
      setJudgement(state.judgement);
      waiting.hidden = !state.isWaiting;
    },
  };
}
