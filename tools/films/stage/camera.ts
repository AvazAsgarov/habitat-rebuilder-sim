/** Cameras of a film: places in metres and angles in degrees, moved by hand from picture to picture. */
import { clamp, type Vec3 } from '../../../src/shared/math';

export interface Shot {
  readonly eye: Vec3;
  /** What the camera looks at. This is also what is sharp, unless `focus` says otherwise. */
  readonly at: Vec3;
  /** From the lower to the upper edge of the picture. */
  readonly fov: number;
  readonly focus?: Vec3;
  /** Radius of the opening of the lens in metres. 0 makes everything sharp. */
  readonly lens?: number;
  /** Leans the camera to the side, in degrees. */
  readonly lean?: number;
}

export type Ease = (t: number) => number;
export const linear: Ease = (t) => t;
/** Starts and stops without a jerk. */
export const smooth: Ease = (t) => t * t * t * (t * (6 * t - 15) + 10);
/** Comes in fast and settles for a long time. */
export const settle: Ease = (t) => 1 - (1 - t) ** 4;
/** Starts slowly and leaves at full speed. */
export const leave: Ease = (t) => t * t * t;

const mix = (a: number, b: number, t: number): number => a + (b - a) * t;
export const mix3 = (a: Vec3, b: Vec3, t: number): Vec3 => [
  mix(a[0], b[0], t),
  mix(a[1], b[1], t),
  mix(a[2], b[2], t),
];

export function between(a: Shot, b: Shot, t: number): Shot {
  return {
    eye: mix3(a.eye, b.eye, t),
    at: mix3(a.at, b.at, t),
    fov: mix(a.fov, b.fov, t),
    focus: mix3(a.focus ?? a.at, b.focus ?? b.at, t),
    lens: mix(a.lens ?? 0, b.lens ?? 0, t),
    lean: mix(a.lean ?? 0, b.lean ?? 0, t),
  };
}

/** One move from a to b between two moments, still before and after it. */
export const move =
  (a: Shot, b: Shot, from: number, to: number, ease: Ease = smooth) =>
  (t: number): Shot =>
    between(a, b, ease(clamp((t - from) / (to - from), 0, 1)));

/** Through several places without stopping: a soft curve, also in time. */
export function track(stops: readonly (readonly [time: number, shot: Shot])[]) {
  return (t: number): Shot => {
    let i = stops.findIndex(([time]) => time > t);
    if (i < 0) return stops[stops.length - 1]![1];
    i = Math.max(1, i);
    const pick = (k: number) => stops[clamp(k, 0, stops.length - 1)]!;
    const [p0, p1, p2, p3] = [pick(i - 2), pick(i - 1), pick(i), pick(i + 1)];
    const u = clamp((t - p1[0]) / (p2[0] - p1[0]), 0, 1);
    const curve = (read: (shot: Shot) => number): number => {
      const [a, b, c, d] = [read(p0[1]), read(p1[1]), read(p2[1]), read(p3[1])];
      const span = p2[0] - p1[0];
      const slope = (from: number, to: number, time: number): number =>
        time > 0 ? ((to - from) / time) * span : 0;
      const m1 = i === 1 ? 0 : slope(a, c, p2[0] - p0[0]);
      const m2 = i === stops.length - 1 ? 0 : slope(b, d, p3[0] - p1[0]);
      return (
        (2 * u ** 3 - 3 * u ** 2 + 1) * b +
        (u ** 3 - 2 * u ** 2 + u) * m1 +
        (3 * u ** 2 - 2 * u ** 3) * c +
        (u ** 3 - u ** 2) * m2
      );
    };
    const point = (read: (shot: Shot) => Vec3): Vec3 => [
      curve((shot) => read(shot)[0]),
      curve((shot) => read(shot)[1]),
      curve((shot) => read(shot)[2]),
    ];
    return {
      eye: point((shot) => shot.eye),
      at: point((shot) => shot.at),
      fov: curve((shot) => shot.fov),
      focus: point((shot) => shot.focus ?? shot.at),
      lens: Math.max(
        0,
        curve((shot) => shot.lens ?? 0),
      ),
      lean: curve((shot) => shot.lean ?? 0),
    };
  };
}
