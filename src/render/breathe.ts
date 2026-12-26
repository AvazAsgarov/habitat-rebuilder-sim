/** Milliseconds: time for one picture of the menu, and for the answer to a click. */
const BREATH = 20;

/** Between two portions of work the page gets a moment to draw and to answer. */
export const breathe = (): Promise<void> => new Promise((go) => setTimeout(go, BREATH));
