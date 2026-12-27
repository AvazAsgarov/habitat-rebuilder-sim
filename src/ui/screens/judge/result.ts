/** After the match: how much was seen, which rules, and every scene to watch again. */
import { END_RULES, markOf, PLAY_RULES } from '../../../modes/judging';
import type { Judgement, Violation } from '../../../modes/judging';
import { MATCH_SECONDS, RULES, type PenaltyId } from '../../../spec/rules';
import { missedMost, percentOf, seenLine, wrongLine } from '../../logic/judge-words';
import { SIDE_NAMES } from '../../logic/team-words';
import { clockAt } from '../../logic/time-line';
import { button } from '../../parts/button';
import { el, walkWithArrows } from '../../parts/dom';
import { linkFor } from '../../parts/penalty-card';
import { quietButtons } from '../../parts/quiet-buttons';
import { rulePicture } from '../../parts/rule-pictures';
import { mainButton, sheet } from '../../parts/sheet';
import type { JudgedResult, UiActions } from '../../types';
import { comparison, savedNote } from '../result/parts';
import { signOf } from './watching';

/** Whoever holds the key for the last picture does not mean the next match. */
const GUARD_MS = 600;

export function createJudgedResult(actions: UiActions) {
  const main = el('div', { class: 'judge-story' });
  const rules = el('ul', { class: 'scroll judge-rules' });
  const next = mainButton('');
  next.addEventListener('click', () => actions.start('judging'));
  const menu = el(
    'div',
    { class: 'menu' },
    next,
    el(
      'div',
      { class: 'menu-row' },
      button('button button-large', () => actions.restart(), 'Same match'),
      button('button button-large', () => actions.quit(), 'Home'),
    ),
  );
  walkWithArrows(menu);
  const paper = sheet(
    'wide',
    el('div', { class: 'column-main' }, main, menu),
    el('div', { class: 'column-side' }, rules),
  );
  const element = el('div', { class: 'judge-result' }, paper);
  const guard = quietButtons(element);
  /** Whoever has watched this scene goes on from here. */
  let watched: HTMLElement | null = null;

  function ruleRow(rule: PenaltyId, violations: readonly Violation[], judgement: Judgement) {
    const mine = violations.filter((one) => one.rule === rule);
    if (mine.length === 0) return [];
    const seen = mine.filter((one) => !judgement.missed.includes(one));
    const scenes = mine.map((one) => {
      const isMissed = judgement.missed.includes(one);
      const scene: HTMLButtonElement = button(
        { class: `judge-scene judged-${one.team}`, title: 'Watch it again' },
        () => {
          watched = scene;
          actions.judge.watch(one);
        },
        signOf(isMissed ? 'missed' : 'right'),
        el('b', {}, SIDE_NAMES[one.team]),
        clockAt(one.time, MATCH_SECONDS),
      );
      return scene;
    });
    return [
      el(
        'li',
        { class: seen.length < mine.length ? 'rule has-missed' : 'rule' },
        rulePicture(rule),
        el(
          'div',
          {},
          el('h3', {}, RULES[rule].title, el('strong', {}, `${seen.length} of ${mine.length}`)),
          el('p', { class: 'judge-scenes' }, ...scenes),
        ),
      ),
    ];
  }

  return {
    element,
    show({ violations, judgement, best, next: number, saved }: JudgedResult) {
      watched = null;
      const mark = markOf(judgement);
      const percent = percentOf(mark);
      const before = best && percentOf(best);
      const isBest = before !== null && percent > before;
      const worst = missedMost(judgement);
      main.replaceChildren(
        el('h1', {}, 'Be the referee'),
        el('p', { class: 'total' }, el('strong', {}, String(percent)), el('span', {}, '%')),
        el('p', { class: 'judge-sum' }, `${seenLine(mark)}, ${wrongLine(mark)}`),
        ...(before === null
          ? []
          : [
              comparison(
                isBest ? `New best! It was ${before}%.` : `Your best here is ${before}%.`,
                isBest && 'is-best',
              ),
            ]),
        ...(worst
          ? [
              el(
                'p',
                { class: 'judge-worst' },
                `Missed most: ${RULES[worst].title}`,
                linkFor({ rule: worst }),
              ),
            ]
          : []),
        el('p', { class: 'choice-note' }, 'In a real match mistakes are harder to see.'),
        ...[savedNote(saved)].filter((note) => note !== null),
      );
      next.querySelector('.lid')!.textContent = `Match ${number}`;
      rules.replaceChildren(
        ...[...PLAY_RULES, ...END_RULES].flatMap((rule) => ruleRow(rule, violations, judgement)),
      );
    },
    focus() {
      if (watched) {
        guard.ask();
        watched.focus();
        return;
      }
      guard.arm(GUARD_MS);
      next.focus({ preventScroll: true });
    },
  };
}
