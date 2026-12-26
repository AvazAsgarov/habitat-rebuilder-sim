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
import { quietButtons } from './quiet-buttons';
import { mainButton } from './sheet';

/** The last keys of the check are still down when its button appears. */
const GUARD_MS = 700;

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
  /** Somebody walks through the buttons with the Tab key. */
  let isWalking = false;

  const task = el('h2', { tabindex: -1 });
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
        el('strong', {}, 'Sticky Keys? '),
        'If Windows asks, say No. Off for good: Settings, Accessibility, Keyboard.',
      ),
    ),
  );
  const guard = quietButtons(element);

  /** With these keys from now on. */
  function take(set: KeySet): void {
    settings = { ...settings!, keySet: set.id };
    change({ keySet: set.id });
    check.take(set);
    begin();
  }

  function begin(): void {
    step = 'hold';
    sets.set(settings!.keySet);
    const people = peopleOf(settings!, robots);
    drawing.show(keyZones(keySet(settings!.keySet), people, { withPage: false }));
    draw();
    // A click leaves the focus on its button, and the check asks for the keys that press a button.
    isWalking = false;
    task.focus({ preventScroll: true });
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
    go.focus({ preventScroll: true });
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

  const isTrying = (): boolean =>
    settings !== null && step === 'hold' && element.offsetParent !== null;
  /** Keys that the browser would use as well. A shortcut such as Ctrl and R stays one. */
  const isTaken = ({ code, key, ctrlKey, altKey, metaKey }: KeyboardEvent): boolean => {
    const { left, right } = check.state.hold;
    // Alt alone takes the keys to the menu of the browser, and it is close to the keys of both.
    if (left.includes(code) || right.includes(code) || key === 'Alt') return true;
    if (ctrlKey || altKey || metaKey) return false;
    const { keys } = keySet(settings!.keySet);
    return code in keys.left || code in keys.right || code === 'Space' || code === 'Enter';
  };
  /** While the two try them, the keys mean nothing else on this page. */
  const listen = (event: KeyboardEvent): void => {
    if (!isTrying() || event.code === 'Escape') return;
    if (event.code === 'Tab') {
      isWalking = true;
      return;
    }
    const { target } = event;
    // A button that was reached with the Tab key answers itself. One that was clicked does not.
    if (!(isWalking && target instanceof Element && target.matches('button, input'))) {
      event.stopPropagation();
      if (isTaken(event)) event.preventDefault();
    }
    if (event.type === 'keydown') check.press(event.code);
    else check.release(event.code);
    if (check.state.isDone) {
      step = 'done';
      finish(keySet(settings!.keySet));
      guard.arm(GUARD_MS);
      draw();
      go.focus({ preventScroll: true });
      return;
    }
    draw();
  };
  window.addEventListener('keydown', listen, { capture: true });
  window.addEventListener('keyup', listen, { capture: true });
  window.addEventListener('pointerdown', () => (isWalking = false), { capture: true });
  window.addEventListener('blur', () => {
    if (!isTrying()) return;
    check.letGo();
    draw();
  });

  return {
    element,
    start(now, word) {
      settings = now;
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
