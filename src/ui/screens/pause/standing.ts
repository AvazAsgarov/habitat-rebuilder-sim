/** The two lines at the top of the pause: who plays with what, and how the match stands. */
import { SIDES, TEAM_AT } from '../../../control';
import type { SessionStatus } from '../../../modes/types';
import { otherTeam } from '../../../spec/field';
import { penaltiesOf } from '../../logic/bill';
import { robotOf } from '../../logic/catalogue';
import { runFacts } from '../../logic/drill';
import { formatClock, formatPoints } from '../../logic/format';
import { LEVEL_NAMES, SKILL_NAMES } from '../../logic/names';
import { choiceOf } from '../../logic/people';
import { SIDE_NAMES } from '../../logic/team-words';
import { el } from '../../parts/dom';
import type { UiData } from '../../types';
import type { Paused } from './index';

/** "Tree Lifter, Easy. Bot match against the Rookie bot." Of two friends each has a robot. */
export function playedWith(
  data: Pick<UiData, 'robots'>,
  { settings, mode, isCrew, rival }: Paused,
): (string | HTMLElement)[] {
  const robot = (robotId: string): HTMLElement => el('strong', {}, robotOf(data, robotId).name);
  if (mode?.opponent === 'friend') {
    return SIDES.flatMap((side) => {
      const chosen = choiceOf({ ...settings, crew: isCrew }, side);
      const who = `${SIDE_NAMES[TEAM_AT[side]]}: `;
      return [who, robot(chosen.robotId), `, ${LEVEL_NAMES[chosen.level]}. `];
    });
  }
  const bot = rival?.name ?? `the ${SKILL_NAMES[settings.botSkill]} bot`;
  const against = mode?.opponent ? ` against ${bot}` : '';
  const together = isCrew ? ', one robot together' : '';
  const match = `${mode?.title ?? ''}${against}${together}`;
  return [robot(settings.robotId), `, ${LEVEL_NAMES[settings.level]}. ${match}.`];
}

const fact = (name: string, value: string): HTMLElement =>
  el('span', {}, `${name} `, el('strong', {}, value));

/** The time that is left, and the points of both sides or the steps of a drill. */
export function standing(
  { mode, rival }: Pick<Paused, 'mode' | 'rival'>,
  status: SessionStatus | null,
): HTMLElement[] {
  const left = status?.remaining ?? null;
  const time = left === null ? [] : [el('span', {}, el('strong', {}, formatClock(left)), ' left')];
  if (mode?.drill) {
    const steps = runFacts(status?.drill, mode.drill.measure);
    return [...time, ...steps.map(([name, value]) => fact(name, value))];
  }
  const own = status?.scores[status.robot.team];
  const other = status?.scores[otherTeam(status.robot.team)];
  const points = (name: string, value = 0): HTMLElement => fact(name, formatPoints(value));
  if (mode?.opponent === 'friend') {
    return [
      ...time,
      points(SIDE_NAMES.blue, own?.total),
      ...(other ? [points(SIDE_NAMES.red, other.total)] : []),
    ];
  }
  return own && other
    ? [
        ...time,
        points('You', own.total),
        points(rival?.name ?? 'Bot', other.total),
        points('Your penalties', penaltiesOf(own)),
      ]
    : [...time, points('Score', own?.total), points('Penalties', own && penaltiesOf(own))];
}
