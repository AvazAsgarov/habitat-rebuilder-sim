/** The three plans in large letters, before the first match has been played. */
import { BUILDING_PLANS } from '../../../../control/bot';
import type { RobotDefinition } from '../../../../robots/types';
import { PLAN_NAMES, planNote } from '../../../logic/plan-words';
import { el, liveText } from '../../../parts/dom';
import { planMark } from '../../../parts/plan-mark';

export function createPlanIntro() {
  const plans = BUILDING_PLANS.map((plan) => {
    const note = el('p', {});
    const element = el(
      'li',
      { 'data-plan': plan },
      planMark(plan),
      el('strong', {}, PLAN_NAMES[plan]),
      note,
    );
    return { plan, element, setNote: liveText(note) };
  });
  return {
    element: el('ul', { class: 'plan-intro' }, ...plans.map(({ element }) => element)),
    show(robot: RobotDefinition): void {
      for (const { plan, setNote } of plans) setNote(planNote(plan, robot));
    },
  };
}
