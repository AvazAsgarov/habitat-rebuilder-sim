/** The rules: what a tree is worth, what costs points, and what the official text leaves open. */
import { adviceOf, ALL_READINGS, OFFICIAL_PAGE, READINGS, type Reading } from '../../spec/readings';
import {
  MATCH_SECONDS,
  MAX_CARRIED,
  RULES,
  TREES_PER_CONTAINER,
  wordsFor,
  type PenaltyId,
  type TreeValue,
} from '../../spec/rules';
import { CONTAINERS_PER_TEAM } from '../../spec/field';
import { formatClock, formatPoints } from '../logic/format';
import { walk } from '../logic/walk';
import { button } from '../parts/button';
import { el } from '../parts/dom';
import { icon } from '../parts/icons';
import { fieldMap } from '../parts/field-map';
import { readingPicture } from '../parts/reading-pictures';
import { ruleLink, type RulePlace } from '../parts/rule-link';
import { rulePicture } from '../parts/rule-pictures';
import { fieldEdge } from '../parts/sheet';
import { tabs } from '../parts/tabs';
import { treePlan } from '../parts/tree-plan';

const DURING: readonly PenaltyId[] = ['P-CROSS', 'P-HIT', 'P-CARRY', 'P-FIELD', 'P-TOUCH'];
const AT_THE_END: readonly PenaltyId[] = ['P-LOOSE', 'P-HELD', 'P-WALL', 'P-TREE'];

/** The questions that the official text does not answer. */
const OPEN = 'Not clear yet';

export interface RulesPage {
  readonly element: HTMLDialogElement;
  /** `place`: what the player wants to know about. */
  open(treeValue: TreeValue, place?: RulePlace): void;
}

/** One line of the page. `isAsked` shows what to do instead. */
interface Entry {
  readonly place: RulePlace;
  readonly element: HTMLElement;
}

const entry = (place: RulePlace, picture: SVGSVGElement, ...words: (Node | null)[]): Entry => ({
  place,
  element: el(
    'li',
    { class: 'rule', 'data-rule': place, tabindex: -1 },
    picture,
    el('div', {}, ...words),
  ),
});

function penalty(id: PenaltyId, isInLane = false): Entry {
  const { title, points, reason, tip } = isInLane
    ? wordsFor({ rule: id, inLane: true })
    : RULES[id];
  // On the bumper the crossing has words of its own, and this line is about the tapes.
  const reading = READINGS.find(({ offence }) => offence?.rule === id && !offence.onBumper);
  const place = isInLane ? 'lane' : id;
  return entry(
    place,
    rulePicture(place),
    el('h3', {}, title, el('strong', {}, formatPoints(points))),
    el('p', {}, reason),
    reading ? ruleLink(OPEN, reading.id) : null,
    el('p', { class: 'rule-tip' }, tip),
  );
}

const answerOf = ({ answer }: Reading, treeValue: TreeValue): string =>
  typeof answer === 'string' ? answer : answer(treeValue);

function question(reading: Reading): Entry & { readonly answer: HTMLElement } {
  const answer = el('b', {});
  const advice = adviceOf(reading);
  return {
    ...entry(
      reading.id,
      readingPicture(reading.id),
      el('h3', {}, reading.question),
      el('p', {}, 'We count: ', answer, ` ${reading.more}`),
      advice ? el('p', { class: 'rule-tip' }, advice) : null,
    ),
    answer,
  };
}

const listOf = (entries: readonly Entry[]): HTMLElement =>
  el('ul', {}, ...entries.map(({ element }) => element));

const page = (name: string, label: string, ...content: HTMLElement[]): HTMLElement =>
  el(
    'div',
    { class: `scroll rules-page rules-${name}`, tabindex: 0, role: 'region', 'aria-label': label },
    el('div', { class: 'rules-body' }, ...content),
  );

const outside = (label: string, href: string): HTMLElement =>
  el('a', { class: 'page-link', href, target: '_blank', rel: 'noreferrer' }, label, icon('away'));

export function createRulesPage(): RulesPage {
  const back = button(
    { class: 'back', 'aria-label': 'Back' },
    () => element.close(),
    icon('arrowLeft'),
  );
  const plan = el('div', {});
  const total = el('strong', {});
  /** Whoever crossed beside the nursery reads this instead of the words about the two tapes. */
  const lane = penalty('P-CROSS', true);
  const [crossing, ...others] = DURING.map((id) => penalty(id));
  const during = [crossing!, lane, ...others];
  const atTheEnd = AT_THE_END.map((id) => penalty(id));
  const questions = READINGS.map(question);
  const fact = (number: string, words: string): HTMLElement =>
    el('div', {}, el('dt', {}, words), el('dd', {}, number));
  const points = page(
    'points',
    'Points',
    el(
      'section',
      { class: 'rules-worth' },
      el('h2', {}, 'A tree is worth ', total),
      el(
        'div',
        {},
        plan,
        el(
          'dl',
          { class: 'robot-facts' },
          fact(`${CONTAINERS_PER_TEAM * TREES_PER_CONTAINER}`, 'trees fit, two in a container'),
          fact(`${MAX_CARRIED}`, 'pieces at once, no more'),
          fact(formatClock(MATCH_SECONDS), 'minutes for one match'),
        ),
      ),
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
    el('section', {}, el('h2', {}, 'Costs points at once'), listOf(during)),
    el('section', {}, el('h2', {}, 'Costs points when time is up'), listOf(atTheEnd)),
  );
  const open = page(
    'questions',
    OPEN,
    el(
      'header',
      {},
      el('h2', {}, 'The official rules leave this open'),
      el('p', {}, 'Here is what we count. A real referee may see it another way.'),
    ),
    listOf(questions),
  );
  const pages = [points, open];
  const places: readonly (readonly Entry[])[] = [[...during, ...atTheEnd], questions];
  let shown = 0;
  const sheets = tabs(
    'rules',
    [
      { title: 'Points', content: points },
      { title: OPEN, content: open },
    ],
    (index) => (shown = index),
  );
  const element = el(
    'dialog',
    { class: 'rules', 'aria-label': 'Rules', tabindex: -1 },
    el(
      'div',
      { class: 'sheet rules-sheet' },
      el('header', {}, back, el('h1', {}, 'Rules')),
      sheets.element,
      el(
        'footer',
        {},
        el('p', {}, 'This simulator is unofficial. The official page:'),
        outside('geniusolympiad.org', OFFICIAL_PAGE),
        outside('All open questions', ALL_READINGS),
      ),
      fieldEdge(),
    ),
  );

  /** From there the arrow keys scroll at once. */
  const turnTo = (index: number): void => {
    sheets.open(index);
    pages[index]!.focus({ preventScroll: true });
  };
  element.addEventListener('keydown', (event) => {
    // What lies below has keys of its own. While this page is open, none of them reaches it. Only
    // what was held before may be let go, or the camera there would walk on.
    event.stopPropagation();
    const step = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
    if (step === 0 || event.defaultPrevented) return;
    event.preventDefault();
    turnTo(walk(shown, step, pages.length));
  });

  return {
    element,
    open(treeValue, place) {
      total.textContent = `${treeValue}`;
      plan.replaceChildren(treePlan(treeValue));
      questions.forEach(
        ({ answer }, i) => (answer.textContent = answerOf(READINGS[i]!, treeValue)),
      );
      crossing!.element.hidden = place === 'lane';
      lane.element.hidden = place !== 'lane';
      const all = places.flat();
      const asked = all.find((entry) => entry.place === place);
      for (const entry of all) entry.element.classList.toggle('is-asked', entry === asked);
      if (!element.open) element.showModal();
      for (const page of pages) page.scrollTop = 0;
      turnTo(asked ? places.findIndex((entries) => entries.includes(asked)) : 0);
      asked?.element.scrollIntoView({ block: 'nearest' });
      asked?.element.focus({ preventScroll: true });
    },
  };
}
