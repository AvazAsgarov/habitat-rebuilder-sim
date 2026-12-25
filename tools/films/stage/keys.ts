/** The keys of a match for a film: large, and lit while somebody presses them. */
import type { Action, PlayerInput } from '../../../src/control/types';
import { keyFor } from '../../../src/ui/logic/key-names';
import { el } from '../../../src/ui/parts/dom';
import { keycap } from '../../../src/ui/parts/keycaps';
import './keys.css';

/** What each key does, in words below it: nobody can guess that from a number. */
const GROUPS: readonly (readonly (readonly [does: string, ...keys: Action[]])[])[] = [
  [['drive', 'forward', 'left', 'back', 'right']],
  [['slowly', 'slow']],
  [['grip, let go', 'grip']],
  [
    ['take block', 'pose:pickup-block'],
    ['take cone', 'pose:pickup-cone'],
    ['carry', 'pose:carry'],
  ],
  [
    ['set block 1', 'pose:place-1'],
    ['set block 2', 'pose:place-2'],
    ['set cone', 'pose:place-cone'],
  ],
];
/** Even a short press stays lit this long, in milliseconds. */
const LIT = 320;
/** Nobody drives to the left and to the right at once, so one of them puts the other one out. */
const OPPOSITE: Partial<Record<Action, Action>> = {
  ...{ left: 'right', right: 'left' },
  ...{ forward: 'back', back: 'forward' },
};

export class FilmKeys {
  readonly element: HTMLElement;
  private readonly caps = new Map<Action, HTMLElement>();
  private readonly until = new Map<Action, number>();

  constructor() {
    const groups = GROUPS.map((group) => {
      const named = group.map(([does, ...keys]) => {
        const caps = keys.map((action) => {
          const cap = keycap(keyFor(action));
          this.caps.set(action, cap);
          return cap;
        });
        return el(
          'span',
          { class: 'named' },
          el('span', { class: 'row' }, ...caps),
          el('small', {}, does),
        );
      });
      return el('span', { class: 'group' }, ...named);
    });
    // So much room stays free on both sides, or the film stops: see inside.ts.
    this.element = el(
      'div',
      { class: 'film-keys', hidden: true, 'data-margin': '0.04' },
      ...groups,
    );
  }

  press({ held, pressed }: PlayerInput, now: number): void {
    for (const action of [...held, ...pressed]) {
      this.until.set(action, now + LIT);
      const other = OPPOSITE[action];
      if (other) this.until.delete(other);
    }
  }

  light(now: number): void {
    for (const [action, cap] of this.caps) {
      cap.classList.toggle('is-lit', (this.until.get(action) ?? 0) > now);
    }
  }
}
