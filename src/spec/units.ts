/** The official documents use inches, the simulator uses metres. */
export const INCH = 0.0254;
export const inches = (value: number): number => value * INCH;
export const degrees = (value: number): number => (value * Math.PI) / 180;
