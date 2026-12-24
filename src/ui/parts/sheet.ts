/**
 * The light sheet every menu is printed on. It lies on the left of the screen, and its right edge is
 * the player's edge of the field, to scale: border tape, bumper, nursery tape, with an inch rule.
 */
import { FIELD_SIZE_IN, PLAN } from '../../spec/field';
import { el, svg } from './dom';

const FOOT = 12;
const percent = (inch: number): string => `${((inch / FIELD_SIZE_IN) * 100).toFixed(2)}%`;

export function fieldEdge(): HTMLElement {
  const { blueTape, bumper, nursery } = PLAN;
  const strip = (name: string, area: { readonly y0: number; readonly y1: number }): HTMLElement =>
    el('i', {
      class: `edge-${name}`,
      style: `height: ${percent(area.y1 - area.y0)}`,
    });
  const inches = Array.from({ length: FIELD_SIZE_IN - 1 }, (_, index) => index + 1);
  const ticks = inches.map((inch) => `M16 ${inch}H${inch % FOOT === 0 ? 0 : inch % 6 ? 11 : 7}`);
  return el(
    'div',
    { class: 'edge', 'aria-hidden': 'true' },
    svg(
      `<svg class="edge-rule" viewBox="0 0 16 ${FIELD_SIZE_IN}" preserveAspectRatio="none"><path d="${ticks.join('')}"/></svg>`,
    ),
    ...inches
      .filter((inch) => inch % FOOT === 0)
      .map((inch) => el('b', { style: `top: ${percent(inch)}` }, String(inch))),
    el(
      'div',
      { class: 'edge-tapes' },
      strip('blue', blueTape),
      strip('bumper', bumper),
      strip('green', nursery),
    ),
  );
}

export const sheet = (name: string, ...content: readonly (HTMLElement | null)[]): HTMLElement =>
  el('div', { class: `sheet sheet-${name}` }, ...content, fieldEdge());

/** The one main action of a screen: a piece of the bumper, black rubber with the yellow lid on top. */
export function mainButton(label: string | HTMLElement, type: 'button' | 'submit' = 'button') {
  return el('button', { class: 'main-button', type }, el('span', { class: 'lid' }, label));
}
