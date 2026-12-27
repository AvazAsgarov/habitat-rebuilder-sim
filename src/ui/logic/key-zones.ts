/** What the keys of each person do, for a drawing of the keyboard that two people share. */
import { crewKeys, type KeyMap, type KeySet, type Side } from '../../control';
import type { Action, AssistLevel } from '../../control/types';
import type { RobotDefinition } from '../../robots/types';

/** Two teams in a match between friends, two jobs in a crew. */
export type Owner = 'blue' | 'red' | 'driver' | 'operator';

export type Direction = 'up' | 'down' | 'left' | 'right';

export interface KeyUse {
  readonly owner: Owner;
  /** One or two short words, or none where a direction says it all. */
  readonly caption: string;
  readonly direction?: Direction;
}

/** Neighbours in the row of digits that do the same share one word above them. */
export interface KeyGroupLabel {
  readonly owner: Owner;
  readonly codes: readonly string[];
  readonly text: string;
}

export interface KeyZones {
  readonly uses: ReadonlyMap<string, KeyUse>;
  readonly labels: readonly KeyGroupLabel[];
}

/** Who sits on the left and on the right, with their robot and their help. */
export interface Person {
  readonly owner: Owner;
  readonly robot: Pick<RobotDefinition, 'keys'>;
  readonly level: AssistLevel;
}

const DIRECTIONS: Partial<Record<Action, Direction>> = {
  forward: 'up',
  back: 'down',
  left: 'left',
  right: 'right',
  'arm-up': 'up',
  'arm-down': 'down',
  'tool-up': 'up',
  'tool-down': 'down',
};

const GROUPS: readonly (readonly [text: string, ...actions: Action[]])[] = [
  ['Pick up', 'pose:pickup-block', 'pose:pickup-cone'],
  ['Carry', 'pose:carry'],
  ['Place', 'pose:place-1', 'pose:place-2', 'pose:place-cone'],
];

/** Null for an action that does nothing on this level. */
function captionOf(action: Action, { robot, level }: Person): string | null {
  const [arm, tool] = robot.keys.hand;
  /** "Lift up / down" is about the lift. */
  const part = ({ brief }: { readonly brief: string }): string => brief.split(' ')[0]!;
  if (action.startsWith('pose:')) return level === 'hard' ? null : '';
  if (action.startsWith('tool-')) return level === 'hard' && tool ? part(tool) : null;
  if (action.startsWith('arm-')) return part(arm);
  return action === 'grip' ? 'Grip' : action === 'slow' ? 'Slow' : '';
}

/** The usual key for everything that each of the two can do. A second key for the same is no news. */
export function keyZones(
  set: KeySet,
  people: Readonly<Record<Side, Person>>,
  { withPage = true } = {},
): KeyZones {
  const uses = new Map<string, KeyUse>();
  const labels: KeyGroupLabel[] = [];
  const isCrew = people.left.owner === 'driver' || people.right.owner === 'driver';
  const maps = isCrew ? crewKeys(set, people.left.owner === 'driver' ? 'left' : 'right') : set.keys;
  for (const side of ['left', 'right'] as const) {
    const person = people[side];
    const { owner } = person;
    const map: KeyMap = maps[side];
    const usual = new Map(
      Object.entries(map)
        .reverse()
        .map(([code, action]) => [action, code]),
    );
    for (const [action, code] of usual) {
      const caption = captionOf(action, person);
      const direction = DIRECTIONS[action];
      if (caption !== null) uses.set(code, { owner, caption, ...(direction && { direction }) });
    }
    for (const [text, ...actions] of GROUPS) {
      const codes = Object.keys(map).filter((code) => actions.includes(map[code]!));
      if (codes.length > 0 && person.level !== 'hard') labels.push({ owner, codes, text });
    }
    if (!withPage) continue;
    uses.set(set.page[side].camera, { owner, caption: 'Camera' });
    uses.set(set.page[side].rescue, { owner, caption: 'Rescue' });
  }
  return { uses, labels };
}
