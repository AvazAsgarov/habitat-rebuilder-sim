/** The match stands still: who was it, and what? */
import { PLAY_RULES } from '../../../modes/judging';
import { TEAMS, type Team } from '../../../spec/field';
import { RULES, type PlayPenaltyId } from '../../../spec/rules';
import { rulingWords } from '../../logic/judge-words';
import { judgeKey, ruleKey } from '../../logic/key-names';
import { SIDE_NAMES } from '../../logic/team-words';
import { el, onChange, reducedMotion } from '../../parts/dom';
import { keycap } from '../../parts/keycaps';
import { repaint, rulePicture } from '../../parts/rule-pictures';
import type { JudgeActions, JudgeState, Ruling } from '../../types';
import { keyButton } from './key-button';

/** One of several answers, with its key. */
export function answerButton(look: string, key: string, act: () => void, ...content: Node[]) {
  const button = el('button', { type: 'button', class: look }, ...content, keycap(key));
  button.addEventListener('mousedown', (event) => event.preventDefault());
  button.addEventListener('click', act);
  return button;
}

export function createCalling(judge: () => JudgeActions) {
  const teams = TEAMS.map((team) => ({
    team,
    button: answerButton(
      `call-team call-${team}`,
      judgeKey(team),
      () => judge().chooseTeam(team),
      el('strong', {}, SIDE_NAMES[team]),
    ),
  }));
  const rules = PLAY_RULES.map((rule, i) => ({
    rule,
    button: answerButton(
      'call-rule',
      ruleKey(i),
      () => judge().chooseRule(rule),
      rulePicture(rule),
      el('span', {}, RULES[rule].title),
    ),
  }));
  const answer = el('div', { class: 'call-answer', role: 'status' });
  const setAnswer = onChange((ruling: Ruling | null) => {
    answer.replaceChildren();
    if (!ruling) return;
    const { title, text } = rulingWords(ruling);
    answer.append(el('strong', {}, title), el('span', {}, text));
    if (reducedMotion()) return;
    answer.animate(
      [0, -5, 5, -3, 3, 0].map((x) => ({ transform: `translateX(${x}px)` })),
      { duration: 280 },
    );
  });
  const setTeam = onChange((chosen: Team | null) => {
    for (const { team, button } of teams)
      button.setAttribute('aria-pressed', String(team === chosen));
    for (const { rule, button } of rules) repaint(button, rule, chosen ?? 'blue');
  });
  const setRule = onChange((chosen: PlayPenaltyId | null) => {
    for (const { rule, button } of rules)
      button.setAttribute('aria-pressed', String(rule === chosen));
  });
  const group = (title: string, look: string, buttons: readonly HTMLElement[]): HTMLElement =>
    el(
      'div',
      { role: 'group', 'aria-label': title },
      el('h2', {}, title),
      el('div', { class: look }, ...buttons),
    );

  return {
    element: el(
      'div',
      { class: 'judge-page' },
      group(
        'Who?',
        'call-teams',
        teams.map(({ button }) => button),
      ),
      group(
        'What?',
        'call-rules',
        rules.map(({ button }) => button),
      ),
      answer,
      keyButton('Go on', judgeKey('whistle'), () => judge().goOn(), 'button button-with-key'),
    ),
    draw({ team, rule, ruling }: JudgeState) {
      setAnswer(ruling);
      setTeam(team);
      setRule(rule);
    },
  };
}
