/** What a penalty costs, and for what: "-50 each piece". */
import { COUNTED, RULES, type PenaltyId } from '../../spec/rules';
import { formatPoints } from '../logic/format';
import { el } from './dom';

export const price = (id: PenaltyId): HTMLElement =>
  el('b', { class: 'price' }, formatPoints(RULES[id].points), ' ', el('small', {}, COUNTED[id]));
