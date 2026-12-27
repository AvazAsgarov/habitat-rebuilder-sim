/** Time is up: what is wrong in the picture of one side? */
import { END_RULES, type EndAnswer } from '../../../modes/judging';
import type { Team } from '../../../spec/field';
import { RULES, type EndPenaltyId } from '../../../spec/rules';
import { NOT_CLEAR, OURS_IN_SHORT } from '../../logic/judge-words';
import { judgeKey, pageKey, ruleKey } from '../../logic/key-names';
import { SIDE_NAMES } from '../../logic/team-words';
import { el, liveText, onChange } from '../../parts/dom';
import { keycap } from '../../parts/keycaps';
import { linkFor } from '../../parts/penalty-card';
import { repaint, rulePicture } from '../../parts/rule-pictures';
import type { EndPicture, JudgeActions, Ruling } from '../../types';
import { answerButton } from './calling';
import { mainKeyButton } from './key-button';
import { signOf } from './watching';

const WORDS: Record<EndAnswer['kind'], string> = {
  right: 'Right!',
  wrong: 'No, that is fine',
  missed: 'You missed this',
  open: 'Hard to say',
  fine: 'Right, that is fine',
};
const wordsOf = ({ kind, violation }: EndAnswer): string =>
  violation?.isOurs ? NOT_CLEAR : WORDS[kind];

const TASK = 'Time is up. What is wrong on this side? Mark it, or nothing.';

export function createEndPicture(judge: () => JudgeActions) {
  const title = el('h2', {});
  const setTitle = liveText(title);
  const setTeam = onChange((team: Team) => {
    for (const { rule, button } of rows) repaint(button, rule, team);
  });
  const rows = END_RULES.map((rule, i) => {
    const words = el('small', {});
    const sign = el('span', { class: 'end-sign' });
    const button = answerButton(
      'call-rule',
      ruleKey(i),
      () => judge().mark(rule),
      rulePicture(rule),
      el('span', {}, RULES[rule].title, words),
      sign,
    );
    return { rule, button, words, sign };
  });
  const text = el('p', {}, TASK);
  const look = [keycap(pageKey('camera')), 'Look into the containers'];
  const below = el('p', { class: 'judge-look' }, ...look);
  const goOn = document.createTextNode('');
  const setAnswers = onChange((answers: EndPicture['answers']) => {
    goOn.data = answers ? 'Go on' : 'Done';
    const ours = answers?.find(({ violation }) => violation?.isOurs)?.violation;
    text.textContent = ours ? OURS_IN_SHORT : TASK;
    below.replaceChildren(...(ours ? [linkFor(ours)] : look));
    rows.forEach(({ words, sign }, i) => {
      const answer = answers?.[i];
      words.textContent = answer ? wordsOf(answer) : '';
      sign.replaceChildren(
        ...(answer ? [signOf(answer.kind === 'fine' ? 'right' : answer.kind)] : []),
      );
    });
  });
  const setMarked = onChange((marked: ReadonlySet<EndPenaltyId>) => {
    for (const { rule, button } of rows)
      button.setAttribute('aria-pressed', String(marked.has(rule)));
  });
  const setShown = onChange((shown: string | null) => {
    for (const { rule, button } of rows) button.classList.toggle('is-shown', rule === shown);
  });

  return {
    element: el(
      'div',
      { class: 'judge-page judge-end' },
      title,
      text,
      below,
      el(
        'div',
        { class: 'call-rules', role: 'group', 'aria-label': 'What is wrong' },
        ...rows.map(({ button }) => button),
      ),
      mainKeyButton(goOn, judgeKey('whistle'), () => judge().goOn()),
    ),
    draw({ team, marked, answers }: EndPicture, ruling: Ruling | null) {
      setTitle(`${SIDE_NAMES[team]}\u2019s side`);
      setTeam(team);
      setAnswers(answers);
      setMarked(marked);
      setShown(ruling?.violation?.rule ?? null);
    },
  };
}
