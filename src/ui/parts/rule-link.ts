/** A button that opens the page with the rules, wherever it is. `createGameUi` listens to all of them. */
import type { PenaltyId } from '../../spec/rules';
import { el } from './dom';
import { icon } from './icons';

const ATTRIBUTE = 'data-opens-rule';

/** Without a rule the page opens at its beginning. */
export const ruleLink = (label: string, rule?: PenaltyId): HTMLButtonElement =>
  el(
    'button',
    { type: 'button', class: 'page-link', [ATTRIBUTE]: rule ?? '' },
    label,
    icon('right'),
  );

/** `open` gets the rule of the button that was pressed. */
export function listenToRuleLinks(root: HTMLElement, open: (rule?: PenaltyId) => void): void {
  root.addEventListener('click', ({ target }) => {
    const link = target instanceof Element ? target.closest(`[${ATTRIBUTE}]`) : null;
    if (link) open((link.getAttribute(ATTRIBUTE) || undefined) as PenaltyId | undefined);
  });
}
