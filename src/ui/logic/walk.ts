/** The place after `by` steps through a round list; behind the last one comes the first. */
export const walk = (at: number, by: number, count: number): number => (at + by + count) % count;
