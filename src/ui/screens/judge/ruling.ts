/** What the referee says, while the picture shows the scene. */
import { RULES } from '../../../spec/rules';
import { formatPoints } from '../../logic/format';
import { rulingWords } from '../../logic/judge-words';
import { judgeKey } from '../../logic/key-names';
import { SIDE_NAMES } from '../../logic/team-words';
import { el, onChange } from '../../parts/dom';
import { linkFor } from '../../parts/penalty-card';
import { rulePicture } from '../../parts/rule-pictures';
import type { JudgeActions, Ruling } from '../../types';
import { keyButton, mainKeyButton } from './key-button';

export function createJudgeRuling(judge: () => JudgeActions) {
  const card = el('article', { class: 'judge-card', role: 'status' });
  const again = keyButton(
    'Again',
    judgeKey('again'),
    () => judge().again(),
    'button button-with-key',
  );
  const draw = onChange((ruling: Ruling) => {
    const { kind, violation, call } = ruling;
    const { title, text } = rulingWords(ruling);
    const about = violation ?? call!;
    const { rule, team } = about;
    card.className = `judge-card judge-${kind}`;
    card.replaceChildren(
      el('h2', {}, title),
      el(
        'div',
        { class: `judge-case judged-${team}` },
        rulePicture(rule),
        el(
          'div',
          {},
          el('b', {}, SIDE_NAMES[team]),
          el('h3', {}, RULES[rule].title),
          el('strong', {}, formatPoints(RULES[rule].points)),
        ),
      ),
      el('p', {}, text),
      el('p', { class: 'judge-tip' }, linkFor({ rule })),
    );
    // There is no scene of something that nobody has decided.
    again.hidden = !violation || violation.isOpen === true;
  });
  return {
    element: el(
      'div',
      { class: 'judge-page' },
      card,
      again,
      mainKeyButton('Go on', judgeKey('whistle'), () => judge().goOn()),
    ),
    draw,
  };
}
