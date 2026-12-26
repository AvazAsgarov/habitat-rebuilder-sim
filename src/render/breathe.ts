/** Milliseconds: time for one picture of the menu, and for the answer to a click. */
const BREATH = 20;

/** Between two portions of work the page gets a moment to draw and to answer. */
export const breathe = (): Promise<void> => new Promise((go) => setTimeout(go, BREATH));

/** Milliseconds of work without a pause. Nobody notices an answer that comes this much later. */
const PORTION = 30;

/** For a long list of small work: call it after each piece, and it takes a break when it is time. */
export function portions(): () => Promise<void> {
  let start = performance.now();
  return async () => {
    if (performance.now() - start < PORTION) return;
    await breathe();
    start = performance.now();
  };
}
