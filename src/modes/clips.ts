/** The scenes of a match that are worth a second look: the same match always gives the same ones. */
import { clamp, type Vec3 } from '../shared/math';
import { TEAMS, type Team } from '../spec/field';
import type { RuleId } from '../spec/rules';
import { REACH_SECONDS } from './rescues';
import type { Moment, Scores } from './types';

export type ClipKind =
  /** During play, or of the final state and never put right. */
  | 'penalty'
  /** A finished tree. */
  | 'tree'
  /** A finished tree that is none any more. */
  | 'fall'
  /** A new leader, by something that is no clip of its own, such as a second block. */
  | 'lead';

export interface Clip {
  readonly kind: ClipKind;
  readonly team: Team;
  /** What the points are for. A leader has none if it only went ahead because the other one lost. */
  readonly rule: RuleId | null;
  readonly points: number;
  /** How many penalties of this rule came together, such as two pieces that fell off a tree. */
  readonly count: number;
  /**
   * Where the scene stops, in seconds on the clock of the recording: the step in which it was
   * decided. Of several that came together it is the last one. A loose piece has to land first, and
   * hands have to reach the robot: only then the picture shows all that the scene speaks about.
   */
  readonly time: number;
  /** The step in which the first of them was decided. */
  readonly first: number;
  /** The scene around it. It never leaves the recording. */
  readonly from: number;
  readonly to: number;
  readonly at: Vec3 | null;
  /** What it is about, as indexes in WorldSetup.pieces. Several penalties follow each other. */
  readonly pieces: readonly number[];
  /** Of a crossing: it was the other half of the bumper, or the lane beside the nursery. */
  readonly onBumper?: true;
  readonly inLane?: true;
  /** Of a hit: it was a push without a crash. */
  readonly byPush?: true;
  /** The team that went ahead by it. */
  readonly leader?: Team;
}

/** First and last moment of a recording, in seconds. */
export interface Span {
  readonly start: number;
  readonly end: number;
}

/** What can be watched again: the scenes, and everything that changed the scores. */
export interface Review extends Span {
  readonly clips: readonly Clip[];
  readonly moments: readonly Moment[];
}

/** Enough to see it coming, and to see what became of it. */
const BEFORE_SECONDS = 3;
const AFTER_SECONDS = 2;
/** Penalties of the final state within this time are one scene. */
const TOGETHER_SECONDS = 1;
/** Not every step of the physics is recorded. */
const SMALL = 0.02;
/** Forgives rounding when times are compared. */
const ROUNDING = 1e-6;

/**
 * Every penalty, every finished tree, every tree that fell and every new leader is in exactly one
 * clip, in the order of the match. `landed` says when the pieces of a scene have fallen.
 */
export function clipsOf(
  moments: readonly Moment[],
  span: Span,
  landed: (pieces: readonly number[], time: number) => number = (_, time) => time,
): Clip[] {
  const news = withoutPutRight(moments);
  const leaders = new Map(
    news
      .filter(({ kind }) => kind === 'lead')
      .map((lead): [Moment, Team] => [reasonFor(lead, news), lead.team]),
  );
  const clips: Clip[] = [];
  for (const moment of news) {
    const leader = leaders.get(moment);
    const kind = kindOf(moment) ?? (leader ? 'lead' : null);
    if (!kind) continue;
    const clip = clipFor(kind, moment, leader);
    const known = clips.findIndex((other) => isOneScene(other, clip, moment));
    if (known < 0) clips.push(clip);
    else clips[known] = join(clips[known]!, clip);
  }
  const stopped = clips
    .flatMap((clip) => cutTo(span, clip))
    .map((clip) => {
      if (clip.kind !== 'penalty') return clip;
      const { rule, pieces } = clip;
      if (rule !== 'P-LOOSE' && rule !== 'P-TOUCH') return clip;
      const time =
        rule === 'P-LOOSE'
          ? landed(pieces, clip.time)
          : Math.min(clip.time + REACH_SECONDS, span.end);
      return { ...clip, time, to: Math.min(time + AFTER_SECONDS, span.end) };
    });
  return stopped.sort((one, other) => one.time - other.time);
}

/**
 * The points of a team at a moment of the recording. The display of a match waits until a change has
 * lasted, but beside the picture of a decision its points have to be there.
 */
export const totalAt = (moments: readonly Moment[], team: Team, time: number): number =>
  moments
    .filter((moment) => moment.team === team && moment.since <= time + ROUNDING)
    .reduce((sum, { points }) => sum + points, 0);

/** The scores of a recorded status, with the points of `totalAt`. */
export function scoresAt(scores: Scores, moments: readonly Moment[], time: number): Scores {
  const teams = TEAMS.flatMap((team) => {
    const score = scores[team];
    return score ? [[team, { ...score, total: totalAt(moments, team, time) }]] : [];
  });
  return Object.fromEntries(teams) as Scores;
}

/** What went wrong last: a penalty of this team, or a tree that it lost. Null asks for either team. */
export const lastMistake = (clips: readonly Clip[], team: Team | null): Clip | null =>
  clips
    .filter((clip) => clip.kind === 'penalty' || clip.kind === 'fall')
    .filter((clip) => team === null || clip.team === team)
    .reduce<Clip | null>((last, clip) => (last && last.time >= clip.time ? last : clip), null);

/** What moved the score most, the first of several. */
export const biggest = (clips: readonly Clip[]): Clip | null =>
  clips.reduce<Clip | null>(
    (best, clip) => (best && Math.abs(best.points) >= Math.abs(clip.points) ? best : clip),
    null,
  );

const isPenalty = ({ rule }: Moment): boolean => rule?.startsWith('P-') ?? false;

function kindOf(moment: Moment): ClipKind | null {
  if (moment.kind !== 'gain' && moment.kind !== 'loss') {
    return moment.kind === 'penalty' ? 'penalty' : null;
  }
  if (moment.rule === 'S-TREE') return moment.kind === 'gain' ? 'tree' : 'fall';
  return moment.kind === 'loss' && isPenalty(moment) ? 'penalty' : null;
}

/**
 * A loose piece that was picked up again costs nothing at the end, so it is no penalty. It has to be
 * the same piece: another one that fell beside it still costs its points.
 */
function withoutPutRight(moments: readonly Moment[]): Moment[] {
  const news: Moment[] = [];
  for (const moment of moments) {
    const mended =
      moment.kind === 'gain' && isPenalty(moment)
        ? news.findIndex((one) => one.kind === 'loss' && isSameMistake(one, moment))
        : -1;
    if (mended >= 0) news.splice(mended, 1);
    news.push(moment);
  }
  return news;
}

/** The same thing got better or worse. Another piece, or another two that touch, is another matter. */
export const isSameMistake = (one: Moment, other: Moment): boolean =>
  one.team === other.team &&
  one.rule === other.rule &&
  one.pieces.length === other.pieces.length &&
  one.pieces.every((id) => other.pieces.includes(id));

/** Of all that changed together with the leader, what helped it most; else the news itself. */
function reasonFor(lead: Moment, news: readonly Moment[]): Moment {
  const help = ({ team, points }: Moment): number => (team === lead.team ? points : -points);
  return news
    .filter((moment) => moment.time === lead.time && help(moment) > 0)
    .reduce((best, moment) => (help(moment) > help(best) ? moment : best), lead);
}

function clipFor(kind: ClipKind, moment: Moment, leader: Team | undefined): Clip {
  const { team, rule, points, since: time, at, pieces, onBumper, inLane, byPush } = moment;
  const own = team === leader;
  return {
    kind,
    ...(kind === 'lead' && !own
      ? { team: leader!, rule: null, points: 0 }
      : { team, rule, points }),
    count: 1,
    time,
    first: time,
    from: time - BEFORE_SECONDS,
    to: time + AFTER_SECONDS,
    at,
    pieces,
    ...(onBumper && { onBumper }),
    ...(inLane && { inLane }),
    ...(byPush && { byPush }),
    ...(leader && { leader }),
  };
}

/** A penalty during play is always a scene of its own: a second hit is a second mistake. */
const isOneScene = (one: Clip, other: Clip, { kind }: Moment): boolean =>
  kind === 'loss' &&
  one.kind === 'penalty' &&
  other.kind === 'penalty' &&
  one.team === other.team &&
  one.rule === other.rule &&
  Math.max(one.time, other.time) - Math.min(one.first, other.first) < TOGETHER_SECONDS;

const join = (one: Clip, other: Clip): Clip => ({
  ...one,
  ...(other.leader && { leader: other.leader }),
  points: one.points + other.points,
  count: one.count + 1,
  time: Math.max(one.time, other.time),
  first: Math.min(one.first, other.first),
  from: Math.min(one.from, other.from),
  to: Math.max(one.to, other.to),
  pieces: [...one.pieces, ...other.pieces],
});

/** Nothing to see there any more if the recording has forgotten the moment itself. */
function cutTo({ start, end }: Span, clip: Clip): Clip[] {
  if (clip.time < start - SMALL || clip.time > end + SMALL) return [];
  const within = (time: number): number => clamp(time, start, end);
  const { time, first, from, to } = clip;
  return [
    { ...clip, time: within(time), first: within(first), from: within(from), to: within(to) },
  ];
}
