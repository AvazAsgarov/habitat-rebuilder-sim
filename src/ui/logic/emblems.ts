/** The sign of every team in a tournament: the tree that it is named after, as a cut-out. */

/** One 48-unit grid; the ground is at 46. */
export const EMBLEMS: Readonly<Record<string, string>> = {
  birch:
    'M24 3c7 0 11 9 11 18s-4 14-9 14v11h-4V35c-5 0-9-5-9-14S17 3 24 3zM22 38v2h4v-2zM22 42v1h4v-1z',
  willow:
    'M24 4c11 0 18 9 19 21 0 7 0 12-2 14-2 1-3-1-3-4-1 4-2 6-4 6s-3-3-3-7c-1 3-2 4-4 4v8h-6v-8c-2 0-3-1-4-4 0 4-1 7-3 7s-3-2-4-6c0 3-1 5-3 4-2-2-2-7-2-14C6 13 13 4 24 4z',
  maple: 'M24 2l5 8 7-3-1 8 9 3-5 6 4 6-9 1 1 7-9-4v12h-4V34l-9 4 1-7-9-1 4-6-5-6 9-3-1-8 7 3z',
  pine: 'M24 2l10 12h-5l9 11h-6l10 13H27v8h-6v-8H6l10-13h-6l9-11h-5z',
  cedar:
    'M24 3c5 0 8 3 10 6H14c2-3 5-6 10-6zM10 13h28c3 2 4 4 4 7H6c0-3 1-5 4-7zM7 24h34c3 2 4 5 4 8H27v14h-6V32H3c0-3 1-6 4-8z',
  cypress: 'M24 1c6 9 9 19 9 28 0 6-3 10-7 11v6h-4v-6c-4-1-7-5-7-11 0-9 3-19 9-28z',
  acacia:
    'M24 6c12 0 20 5 22 11 0 2-4 3-9 3l-10 9v17h-6V29l-10-9c-5 0-9-1-9-3C4 11 12 6 24 6zM18 21l6 5 6-5z',
  oak: 'M24 4c4-2 10 0 11 5 6 0 9 5 7 9 4 4 2 11-4 12-2 4-7 5-10 3l1 13H19l1-13c-3 2-8 1-10-3-6-1-8-8-4-12-2-4 1-9 7-9 1-5 7-7 11-5z',
  redwood: 'M24 1l5 10h-2l5 9h-2l5 9h-2l4 8H28v9h-8v-9h-9l4-8h-2l5-9h-2l5-9h-2z',
};
