/** The rules on one page: what a tree is worth, and what costs points. It lies over any other screen. */
import {
  MATCH_SECONDS,
  MAX_CARRIED,
  RULES,
  TREES_PER_CONTAINER,
  wordsFor,
  type PenaltyId,
  type RuleInfo,
  type TreeValue,
} from '../../spec/rules';
import { CONTAINERS_PER_TEAM } from '../../spec/field';
import { formatClock, formatPoints } from '../logic/format';
import { el } from '../parts/dom';
import { icon } from '../parts/icons';
import { fieldMap } from '../parts/field-map';
import { rulePicture } from '../parts/rule-pictures';
import { fieldEdge } from '../parts/sheet';
import { treePlan } from '../parts/tree-plan';

const DURING: readonly PenaltyId[] = ['P-CROSS', 'P-HIT', 'P-CARRY', 'P-FIELD', 'P-TOUCH'];
const AT_THE_END: readonly PenaltyId[] = ['P-LOOSE', 'P-WALL', 'P-TREE'];

export interface RulesPage {
  readonly element: HTMLDialogElement;
  /** `rule`: the one that the player wants to know about. */
  open(treeValue: TreeValue, rule?: PenaltyId): void;
}

/** What we decided about one rule, or about one rule in two places. */
function readingNote(...rules: readonly RuleInfo[]): HTMLElement | null {
  const notes = rules.flatMap(({ reading }) => (reading ? [reading.note] : []));
  if (notes.length === 0) return null;
  return el('p', { class: 'our-reading' }, el('b', {}, 'Our reading'), ` ${notes.join(' ')}`);
}

function penalty(id: PenaltyId): HTMLElement {
  const { title, points, reason, tip } = RULES[id];
  return el(
    'li',
    { class: 'rule', 'data-rule': id, tabindex: -1 },
    rulePicture(id),
    el(
      'div',
      {},
      el('h3', {}, title, el('strong', {}, formatPoints(points))),
      el('p', {}, reason),
      el('p', { class: 'rule-tip' }, tip),
      readingNote(RULES[id], ...(id === 'P-CROSS' ? [wordsFor({ rule: id, onBumper: true })] : [])),
    ),
  );
}

export function createRulesPage(): RulesPage {
  const back = el(
    'button',
    { type: 'button', class: 'back', 'aria-label': 'Back' },
    icon('arrowLeft'),
  );
  const plan = el('div', { class: 'rules-tree' });
  const total = el('strong', {});
  const penalties = [...DURING, ...AT_THE_END].map((id) => ({ id, element: penalty(id) }));
  const listOf = (ids: readonly PenaltyId[]): HTMLElement =>
    el('ul', {}, ...penalties.filter(({ id }) => ids.includes(id)).map(({ element }) => element));
  const fact = (number: string, words: string): HTMLElement =>
    el('div', {}, el('dt', {}, words), el('dd', {}, number));
  const body = el(
    'div',
    { class: 'scroll rules-body' },
    el(
      'section',
      { class: 'rules-worth' },
      el('h2', {}, 'A tree is worth ', total),
      plan,
      el(
        'dl',
        { class: 'robot-facts' },
        fact(`${CONTAINERS_PER_TEAM * TREES_PER_CONTAINER}`, 'trees fit, two in a container'),
        fact(`${MAX_CARRIED}`, 'pieces at once, no more'),
        fact(formatClock(MATCH_SECONDS), 'minutes for one match'),
      ),
      readingNote(RULES['S-TREE']),
      el(
        'div',
        { class: 'rules-field' },
        fieldMap(),
        el(
          'div',
          {},
          el('p', {}, 'Stay on your side. In the nursery both may drive everywhere.'),
          el('p', { class: 'rules-out' }, 'Who blocks or rams on purpose is out.'),
        ),
      ),
    ),
    el('section', {}, el('h2', {}, 'Costs points at once'), listOf(DURING)),
    el('section', {}, el('h2', {}, 'Costs points when time is up'), listOf(AT_THE_END)),
  );
  const element = el(
    'dialog',
    { class: 'rules', 'aria-label': 'Rules', tabindex: -1 },
    el(
      'div',
      { class: 'sheet rules-sheet' },
      el('header', {}, back, el('h1', {}, 'Rules')),
      body,
      fieldEdge(),
    ),
  );
  back.addEventListener('click', () => element.close());
  // What lies below has keys of its own. While this page is open, none of them reaches it.
  for (const type of ['keydown', 'keyup'] as const) {
    element.addEventListener(type, (event) => event.stopPropagation());
  }

  return {
    element,
    open(treeValue, rule) {
      total.textContent = `${treeValue}`;
      plan.replaceChildren(treePlan(treeValue));
      for (const { id, element } of penalties) element.classList.toggle('is-asked', id === rule);
      element.showModal();
      body.scrollTop = 0;
      const asked = penalties.find(({ id }) => id === rule)?.element;
      asked?.scrollIntoView({ block: 'nearest' });
      (asked ?? back).focus({ preventScroll: true });
    },
  };
}
