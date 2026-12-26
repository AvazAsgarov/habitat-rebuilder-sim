/** A button that opens the page with the rules, wherever it is. `createGameUi` listens to all of them. */
import type { ReadingId } from '../../spec/readings';
import type { PenaltyId } from '../../spec/rules';
import { el } from './dom';
import { icon } from './icons';

const ATTRIBUTE = 'data-opens-rule';

/**
 * What the player wants to know about: a penalty, or a question that the official rules leave open.
 * `lane` is the crossing beside the nursery, which has words of its own.
 */
export type RulePlace = PenaltyId | 'lane' | ReadingId;

/** Without a place the page opens at its beginning. */
export const ruleLink = (label: string, place?: RulePlace): HTMLButtonElement =>
  el(
    'button',
    { type: 'button', class: 'page-link', [ATTRIBUTE]: place ?? '' },
    label,
    icon('right'),
  );

/** `open` gets the place of the button that was pressed. */
export function listenToRuleLinks(root: HTMLElement, open: (place?: RulePlace) => void): void {
  root.addEventListener('click', ({ target }) => {
    const link = target instanceof Element ? target.closest(`[${ATTRIBUTE}]`) : null;
    if (link) open((link.getAttribute(ATTRIBUTE) || undefined) as RulePlace | undefined);
  });
}
