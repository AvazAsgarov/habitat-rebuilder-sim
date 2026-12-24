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
  result?: MatchResult;
}

const CHANNEL = 'made-up';

/** Call it before the page opens. */
export async function makeUp(page: Page): Promise<(next: MadeUp) => Promise<void>> {
  await page.route(/worker.*\.js/, async (route) => {
    const response = await route.fetch();
    const wrap = `{
      let status = {}, isSlow = false, once = {};
      new BroadcastChannel('${CHANNEL}').onmessage = ({ data }) => {
        const { status: nextStatus, isSlow: nextSlow, ...others } = data;
        status = { ...status, ...nextStatus };
        isSlow = nextSlow ?? isSlow;
        Object.assign(once, others);
      };
      const send = self.postMessage.bind(self);
      self.postMessage = (message) => {
        if (message.type === 'update') {
          const { update } = message;
          Object.assign(update, { events: [], moments: [], result: null }, once);
          Object.assign(update.status, status);
          message.isSlow = isSlow;
          once = {};
        }
        send(message);
      };
    }`;
    await route.fulfill({ response, body: wrap + (await response.text()) });
  });
  return (next) =>
    page.evaluate(
      ([channel, data]) => {
        const sender = new BroadcastChannel(channel);
        sender.postMessage(data);
        sender.close();
      },
      [CHANNEL, next] as const,
    );
}
