/** The three plans in large letters, before the first match has been played. */
import { BUILDING_PLANS, type BuildingPlan } from '../../../../control/bot';
import type { RobotDefinition } from '../../../../robots/types';
import { PLAN_NAMES, planNote, planOrder } from '../../../logic/plan-words';
import { el } from '../../../parts/dom';
import { planMark } from '../../../parts/plan-mark';
import { numberedTree } from '../../../parts/skill-tree';

export function createPlanIntro() {
  const element = el('ul', { class: 'plan-intro' });
  const card = (plan: BuildingPlan, robot: RobotDefinition): HTMLElement =>
    el(
      'li',
      { 'data-plan': plan },
      el('div', { class: 'plan-trees' }, ...planOrder(plan, robot).map(numberedTree)),
      el('strong', {}, planMark(plan), PLAN_NAMES[plan]),
      el('p', {}, planNote(plan, robot)),
    );
  let shown: RobotDefinition | null = null;
  return {
    element,
    show(robot: RobotDefinition): void {
      if (robot === shown) return;
      shown = robot;
      element.replaceChildren(...BUILDING_PLANS.map((plan) => card(plan, robot)));
    },
  };
}
