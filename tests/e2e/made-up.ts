/**
 * A match in which the test decides what the referee says. The real physics runs and draws the
 * field, but every update to the page gets the scores, penalties and moments of the test. So the
 * display can be tested as a player sees it, without waiting three minutes for a match to end.
 */
import type { Page } from '@playwright/test';
import type { MatchResult, Moment, SessionStatus } from '../../src/modes/types';
import type { RuleEvent } from '../../src/rules/types';

export interface MadeUp {
  /** These two stay until something else is said. */
  status?: Partial<SessionStatus>;
  isSlow?: boolean;
  /** These come once. */
  events?: readonly RuleEvent[];
  moments?: readonly Moment[];
  /** Reaches the page at once, without a new picture. */
  result?: MatchResult;
}

const CHANNEL = 'made-up';
const REFEREE = '/made-up-referee.js';

/** Runs in the worker before the real code and changes what that code sends to the page. */
const referee = `
  let status = {}, isSlow = false, once = {}, last = null;
  new BroadcastChannel('${CHANNEL}').onmessage = ({ data }) => {
    const { status: nextStatus, isSlow: nextSlow, ...others } = data;
    status = { ...status, ...nextStatus };
    isSlow = nextSlow ?? isSlow;
    Object.assign(once, others);
    // Not with the answer to the next picture: a test with a still clock says when that is drawn.
    if (others.result && last) self.postMessage(last);
  };
  const send = self.postMessage.bind(self);
  self.postMessage = (message) => {
    if (message.type === 'update') {
      const { update } = message;
      Object.assign(update, { events: [], moments: [], result: null }, once);
      Object.assign(update.status, status);
      message.isSlow = isSlow;
      once = {};
      last = message;
    }
    send(message);
  };
`;

/**
 * With `when` the page waits by itself until this is there. On a slow machine a test sees something
 * only seconds later, and then it may have gone again.
 */
export type Say = (next: MadeUp, when?: string) => Promise<void>;

/** Call it before the page opens. */
export async function makeUp(page: Page): Promise<Say> {
  const contentType = 'text/javascript';
  await page.route(`**${REFEREE}`, (route) => route.fulfill({ contentType, body: referee }));
  // The browser loads the real worker itself: it is too big to pass through the test every time.
  await page.route(/\/worker[^/]*\.js$/, (route) => {
    const real = `${new URL(route.request().url()).pathname}?real`;
    return route.fulfill({ contentType, body: `import '${REFEREE}'; import '${real}';` });
  });
  return (next, when = 'body') =>
    page.evaluate(
      ([channel, data, wanted]) =>
        new Promise<void>((resolve) => {
          const look = (): void => {
            if (!document.querySelector(wanted)) return void requestAnimationFrame(look);
            const sender = new BroadcastChannel(channel);
            sender.postMessage(data);
            sender.close();
            resolve();
          };
          look();
        }),
      [CHANNEL, next, when] as const,
    );
}
