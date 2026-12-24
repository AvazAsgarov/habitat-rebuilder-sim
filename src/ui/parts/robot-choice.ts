/** The robots as a row of cards. They are radio buttons, so the arrow keys go through them. */
import type { RobotDefinition } from '../../robots/types';
import { el } from './dom';
import { robotDrawings } from './robot-drawing';

export interface RobotCards {
  readonly cards: readonly HTMLElement[];
  /** Shows a robot as chosen without reporting it. */
  set(robotId: string): void;
}

/** `name` is unique in the page; the browser groups the cards by it. `drawn` adds a side view. */
export function robotCards(
  name: string,
  robots: readonly RobotDefinition[],
  onChoose: (robotId: string) => void,
  drawn: boolean,
): RobotCards {
  const drawings = drawn ? robotDrawings(robots) : [];
  const inputs = robots.map((robot) => {
    const input = el('input', { type: 'radio', name, value: robot.id, 'aria-label': robot.name });
    input.addEventListener('change', () => onChoose(robot.id));
    return input;
  });
  return {
    cards: robots.map((robot, index) => {
      drawings[index]?.setAttribute('aria-hidden', 'true');
      return el(
        'label',
        { class: 'taped robot-card' },
        inputs[index]!,
        el('span', {}, drawings[index], el('strong', {}, robot.name)),
      );
    }),
    set(robotId) {
      for (const input of inputs) input.checked = input.value === robotId;
    },
  };
}
