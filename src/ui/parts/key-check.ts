/**
 * Two people try their keyboard. Many keyboards lose a key when several are down: both hold the keys
 * that light up, and what stays dark is lost. Then other keys may work.
 */
import { KEY_SETS, KeyCheck, keySet, SIDES, type KeySet, type KeySetId } from '../../control';
import { checkFor } from '../../progress';
import type { Settings } from '../../progress/types';
import type { RobotDefinition } from '../../robots/types';
import { nameOf } from '../logic/key-names';
import { keyZones } from '../logic/key-zones';
import { peopleOf } from '../logic/people';
import { choice } from './choice';
import { el } from './dom';
import { icon } from './icons';
import { createKeyboard } from './keyboard';
import { keycaps } from './keycaps';
import { mainButton } from './sheet';

/** What a button or a choice hears. */
const PRESSES = /^(Space|Enter|NumpadEnter|Arrow.*)$/;

/** When both sets of keys lose one. */
const WITH_CREW = 'What helps: a second keyboard on USB.';
const WITH_FRIENDS =
  'What helps: a second keyboard on USB. Or share one robot, then you hold fewer keys at once.';

export interface KeyCheckPage {
  readonly element: HTMLElement;
  /** Begins anew. `last` is the word on the button at the end. */
  start(settings: Settings, last: string): void;
}

/** `onEnd`: the two play with these keys, tried out or not. */
export function createKeyCheck(
  name: string,
  robots: readonly RobotDefinition[],
  change: (part: Partial<Settings>) => void,
  onEnd: () => void,
): KeyCheckPage {
  let settings: Settings | null = null;
  let check: KeyCheck;
  let last = '';
  let step: 'hold' | 'lost' | 'done' = 'hold';
  /** Worth a try after this one, once the two have given up. */
  let next: KeySet | null = null;
  /**
   * Somebody came to this button with the Tab key. Otherwise no button answers a key: the two press
   * `Space`, `Enter` and the arrows all the time, and after a click its button keeps the focus.
   */
  let isByTab = false;
  /** All keys that are down on this page. */
  const held = new Set<string>();

  const task = el('h2', {});
  const places = el('span', { class: 'check-steps', 'aria-hidden': 'true' });
  const drawing = createKeyboard('The keys that arrive');
  const sets = choice<KeySetId>({
    name: `${name}-key-set`,
    title: 'Right side plays with',
    options: KEY_SETS.map(({ id, title }) => ({ value: id, label: title })),
    onChoose: (id) => take(keySet(id)),
  });
  const go = mainButton('');
  const goLabel = go.querySelector('.lid')!;
  const other = el('button', { type: 'button', class: 'button' });
  const skip = el('button', { type: 'button', class: 'button' }, 'Skip');
  const second = el('p', {});
  const element = el(
    'div',
    { class: 'key-check' },
    el('div', { class: 'check-task' }, el('div', { role: 'status' }, task), places),
    el('div', { class: 'check-keyboard' }, drawing.element),
    second,
    el('div', { class: 'check-buttons' }, go, other, skip),
    el(
      'div',
      { class: 'check-more' },
      sets.element,
      el(
        'p',
        {},
        el('strong', {}, 'Does Windows ask about Sticky Keys? '),
        'Click No. To turn the question off, open Windows Settings, Accessibility, Keyboard.',
      ),
    ),
  );

  /** With these keys from now on. */
  function take(set: KeySet): void {
    settings = { ...settings!, keySet: set.id };
    change({ keySet: set.id });
    check.take(set);
    begin();
  }

  function begin(): void {
    step = 'hold';
    isByTab = false;
    sets.set(settings!.keySet);
    const people = peopleOf(settings!, robots);
    drawing.show(keyZones(keySet(settings!.keySet), people, { withPage: false }));
    draw();
    // In a low window the pause has other things above it.
    task.scrollIntoView();
  }

  function draw(): void {
    const { step: done, steps, hold, down, lost } = check.state;
    const isHolding = step === 'hold';
    drawing.ask(isHolding ? [...hold.left, ...hold.right] : []);
    drawing.light(isHolding ? down : []);
    drawing.miss(step === 'lost' ? lost : []);
    places.replaceChildren(
      ...Array.from({ length: steps }, (_, at) => el('i', { class: at < done && 'is-done' })),
    );
    places.hidden = step === 'lost';
    if (element.dataset.step === step) return;
    element.dataset.step = step;
    // Other buttons, and nobody has come to one of them.
    isByTab = false;
    go.hidden = isHolding;
    other.hidden = step === 'done';
    skip.hidden = !isHolding;
    second.hidden = step !== 'lost' || next !== null;
    second.textContent = settings!.crew ? WITH_CREW : WITH_FRIENDS;
    if (isHolding) {
      task.replaceChildren('Hold all lit keys, both together');
      other.textContent = 'Some stay dark';
    } else if (step === 'done') {
      task.replaceChildren(icon('tick'), 'Every key arrives');
      goLabel.textContent = last;
    } else {
      task.replaceChildren('This keyboard loses ', keycaps(lost.map(nameOf)));
      other.textContent = 'Once more';
      const { title } = next ?? check.best;
      goLabel.textContent = `${next ? 'Try' : 'Play with'} ${title.toLowerCase()}`;
    }
  }

  const finish = ({ id }: KeySet): void => {
    const { crew, keysChecked: before } = settings!;
    const keysChecked = [...new Set([...before, checkFor(crew, id)])];
    settings = { ...settings!, keySet: id, keysChecked };
    change({ keySet: id, keysChecked });
  };
  other.addEventListener('click', () => {
    if (step === 'lost') return take(keySet(settings!.keySet));
    const { left, right } = check.state.hold;
    const asked = left.length + right.length;
    next = check.giveUp();
    // Without a single key nobody has tried it yet.
    if (check.state.lost.length === asked) return take(keySet(settings!.keySet));
    step = 'lost';
    draw();
  });
  go.addEventListener('click', () => {
    if (step === 'lost' && next) return take(next);
    if (step === 'lost') finish(check.best);
    onEnd();
  });
  skip.addEventListener('click', () => {
    finish(keySet(settings!.keySet));
    onEnd();
  });

  const isShown = (): boolean => settings !== null && element.offsetParent !== null;
  /** Keys that the browser would use as well. A shortcut such as Ctrl and R stays one. */
  const isTaken = ({ code, key, ctrlKey, altKey, metaKey }: KeyboardEvent): boolean => {
    const { left, right } = check.state.hold;
    // Alt alone takes the keys to the menu of the browser, and it is close to the keys of both.
    if (left.includes(code) || right.includes(code) || key === 'Alt') return true;
    if (ctrlKey || altKey || metaKey) return false;
    const { keys } = keySet(settings!.keySet);
    return code in keys.left || code in keys.right || code === 'Space' || code === 'Enter';
  };
  const listen = (event: KeyboardEvent): void => {
    const { type, code, target } = event;
    if (code === 'Tab') {
      // Only on the way down: its way up also arrives after a change of the window.
      if (type === 'keydown') isByTab = true;
      return;
    }
    if (!isShown() || code === 'Escape') return;
    if (type === 'keydown') held.add(code);
    else held.delete(code);
    const isTrying = step === 'hold';
    if (isByTab && held.size > 1) {
      // Two keys at once: they try them, and the first one did not mean the button either.
      isByTab = false;
      if (isTrying) for (const one of held) check.press(one);
    }
    const isPress =
      PRESSES.test(code) && target instanceof Element && target.matches('button, input');
    const isAnswered = isPress && isByTab;
    // While the two try them, the keys mean nothing else on this page.
    if (!isAnswered && (isTrying || isPress)) {
      event.stopPropagation();
      if (isPress || isTaken(event)) event.preventDefault();
    }
    // Also between two tries, or the key would count as held in the next one.
    if (type === 'keyup') check.release(code);
    if (!isTrying) return;
    if (type === 'keydown' && !isAnswered) check.press(code);
    if (check.state.isDone) {
      step = 'done';
      finish(keySet(settings!.keySet));
    }
    draw();
  };
  window.addEventListener('keydown', listen, { capture: true });
  window.addEventListener('keyup', listen, { capture: true });
  window.addEventListener('pointerdown', () => (isByTab = false), { capture: true });
  window.addEventListener('blur', () => {
    held.clear();
    if (!isShown()) return;
    check.letGo();
    draw();
  });

  return {
    element,
    start(now, word) {
      settings = now;
      held.clear();
      last = word;
      next = null;
      const people = peopleOf(now, robots);
      const byHand = SIDES.filter((side) => people[side].level === 'hard');
      check = new KeyCheck(keySet(now.keySet), now.crew ? now.driver : undefined, byHand);
      delete element.dataset.step;
      begin();
    },
  };
}
