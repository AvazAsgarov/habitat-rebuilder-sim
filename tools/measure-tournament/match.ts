/** One match between two teams of a tournament. */
import { playAgainst } from '../../src/modes/testing/play-bot';
import { rivalOf } from '../../src/modes/tournament';
import type { BookedMatch } from '../../src/modes/tournament/match-book';

export type TournamentJob = Pick<BookedMatch, 'teams' | 'seed'>;

export async function play({ teams, seed }: TournamentJob): Promise<BookedMatch> {
  const [red, blue] = [rivalOf(teams[0])!, rivalOf(teams[1])!];
  const { bot, foe } = await playAgainst({
    robotId: red.robotId,
    skill: red.skill,
    seed,
    foe: { robotId: blue.robotId, skill: blue.skill },
  });
  return { teams, seed, points: [bot.total, foe!.total], trees: [bot.trees, foe!.trees] };
}
