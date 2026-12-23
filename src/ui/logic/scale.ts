/** A round scale for a few scores. It always contains zero. */
export interface Scale {
  readonly from: number;
  readonly to: number;
  /** Distance between two numbers on the scale. */
  readonly step: number;
}

const STEPS = [50, 100, 200, 500, 1000];
const MOST_NUMBERS = 6;

export function scaleFor(points: readonly number[]): Scale {
  const low = Math.min(0, ...points);
  const high = Math.max(0, ...points);
  const ends = (step: number): [number, number] => [
    Math.floor(low / step) * step,
    Math.max(Math.ceil(high / step), low < 0 ? 0 : 1) * step,
  ];
  const fits = (candidate: number): boolean => {
    const [from, to] = ends(candidate);
    return (to - from) / candidate <= MOST_NUMBERS;
  };
  const step = STEPS.find(fits) ?? STEPS.at(-1)!;
  const [from, to] = ends(step);
  return { from: from + 0, to, step };
}
