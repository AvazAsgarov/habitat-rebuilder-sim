/**
 * What the match display tells a player, one thing at a time: a card at the side for points that
 * they lost, a quiet line for the bot's penalties, a banner below the scoreboard for the rest.
 */
import type { Moment, Scores, SessionStatus } from '../../modes/types';
import type { RuleEvent } from '../../rules/types';
import type { Team } from '../../spec/field';
import { createLossWatch } from '../logic/lasting-losses';
import { leaderOf } from '../logic/leader';
import {
  leadTitle,
  lossTitle,
  SIDE_NAMES,
  sideOf,
  withName,
  type Sides,
} from '../logic/team-words';
import { el } from './dom';
import { createNewsDesk } from './news-desk';
import { botLine, lossCard, penaltyCard } from './penalty-card';

type Headline =
  | { readonly type: 'card'; readonly card: HTMLElement }
  | { readonly type: 'banner'; readonly text: string; readonly place: Team | 'clock' | 'step' };

export function createMatchNews() {
  const cards = el('div', { class: 'cards', role: 'log', 'aria-label': 'Lost points' });
  const banner = el('p', { class: 'banner', hidden: true });
  let player: Team = 'blue';
  let isFriends = false;
  let isDuel = false;
  let rival: string | null = null;
  let scores: Scores = {};
  const losses = createLossWatch();

  const desk = createNewsDesk<Headline>({
    isTrue: ({ kind, content }) =>
      kind !== 'lead' || (content.type === 'banner' && content.place === leaderOf(scores)),
    show({ content }) {
      if (content.type === 'card') return cards.replaceChildren(content.card);
      banner.textContent = content.text;
      banner.dataset.place = content.place;
      banner.hidden = false;
    },
    leave() {
      cards.firstElementChild?.classList.add('is-leaving');
      banner.classList.add('is-leaving');
    },
    empty() {
      cards.replaceChildren();
      banner.hidden = true;
      banner.classList.remove('is-leaving');
    },
  });

  const showLoss = ({ rule, points }: Moment): void => {
    const title = rule && lossTitle(rule);
    if (!title) return;
    const card = lossCard({ rule, points }, title, isDuel ? player : null);
    desk.add({ kind: 'own-loss', points, content: { type: 'card', card } });
  };

  function addMoment(moment: Moment): void {
    const { kind, team } = moment;
    if (team === player) losses.add(moment);
    if (!isDuel) return;
    if (kind === 'lead') {
      const text = withName(leadTitle(sideOf(team, { team: player, isFriends })), rival);
      desk.add({ kind, points: 0, content: { type: 'banner', text, place: team } });
    } else if (kind === 'last-seconds') {
      const content = { type: 'banner', text: 'Last 30 seconds', place: 'clock' } as const;
      desk.add({ kind, points: 0, content });
    }
  }

  return {
    cards,
    banner,
    /** `isDuel`: also what the two teams do to each other. `rival`: the name of the other one. */
    start({ team, ...duel }: Sides & { readonly isDuel: boolean; readonly rival?: string | null }) {
      desk.clear();
      losses.clear();
      cards.hidden = false;
      player = team;
      ({ isFriends, isDuel, rival = null } = duel);
      scores = {};
    },
    update(status: SessionStatus) {
      player = status.robot.team;
      scores = status.scores;
      losses.take(status.elapsed, status.phase !== 'running').forEach(showLoss);
      desk.check();
    },
    addEvents(events: readonly RuleEvent[]) {
      for (const event of events) {
        const own = event.team === player;
        const card = own
          ? penaltyCard(event, isDuel)
          : botLine(event, withName(SIDE_NAMES.bot, rival));
        desk.add({
          kind: own ? 'own-loss' : 'bot-penalty',
          points: own ? event.points : 0,
          content: { type: 'card', card },
        });
      }
    },
    /** What the player has set out to do is done. */
    addStep(text: string) {
      const content = { type: 'banner', text, place: 'step' } as const;
      desk.add({ kind: 'step', points: 0, content });
    },
    addMoments: (moments: readonly Moment[]) => moments.forEach(addMoment),
    pause: desk.pause,
    resume: desk.resume,
    stop: desk.clear,
    /** The player went back, and what waits here has never happened. */
    forget() {
      desk.clear();
      losses.clear();
    },
  };
}
