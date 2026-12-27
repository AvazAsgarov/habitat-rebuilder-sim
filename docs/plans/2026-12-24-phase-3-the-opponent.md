# Phase 3, "The opponent": implementation plan

Finished with v0.3 on 2026-12-25. History: the documents under [docs/design](../design) say how it is today.

**Goal:** a student plays a full 3-minute match against a bot on one of three levels, sees both scores move, and learns from the result why the match was won or lost.

**Architecture:** the bot is one more driver. It sees the same world state as a player, returns the same `RobotCommand`, and its robot has the same motors and the same referee. The session runs both robots; everything a screen celebrates comes out of the session as a list of moments, so picture, menu and later the replays all tell the same story.

**Read first:** [design](../design/simulator-design.md), [rules](../competition/rules.md), [rule interpretations](../competition/rule-interpretations.md), [phase 2 plan](2026-12-24-phase-2-choose-your-robot.md).

## Decisions

| Question | Decision | Why |
|---|---|---|
| What are the levels called? | Rookie, Regular, Champion | Easy, medium and hard already say how much the robot helps its driver |
| How do the levels differ? | In aim, reaction time, driving speed and care, never in physics or points | A bot that cheats teaches nothing |
| Which robot does the bot drive? | The student chooses: the same as mine, or any other | Playing against another design is one more way to compare them |
| Which side? | The student is blue, the bot is red | The menus and cameras already show blue. Changing sides comes with two players |
| Does the bot steal or block? | It takes the best free piece and keeps out of the way. It never rams, and it never enters the blue side | Interfering on purpose means disqualification |
| When are points celebrated? | When the referee's present score changes: a block placed, a tree finished, a tree lost | The score on screen is always the score if the match ended now |
| What after repeated hits? | From the second P-HIT of a robot on, the player's card and the result say that a real referee might disqualify | The simulator cannot judge intent |

## Contracts

Fixed before the work is split, in `src/modes/types.ts` and `src/control/bot`:

- `BotSkill = 'rookie' | 'regular' | 'champion'`.
- `Bot.update(state: WorldState, dt: number): BotOrder`, with `BotOrder = { command: RobotCommand; rescue: boolean }`.
- `ModeDefinition.opponent?: 'bot'`; `SessionOptions.opponent?: { robotId; skill }`.
- `SessionUpdate.moments: readonly Moment[]`. A moment is `{ kind: 'gain' | 'loss' | 'penalty' | 'lead' | 'clock'; team; points; rule?; at?; time }`.
- `MatchResult.opponent?: { team; robotId; skill; score; log }`.
- `Settings.botSkill`, `Settings.botRobot: 'same' | robot id`.

## Tasks

1. **The bot** (`src/control/bot`): three levels on top of the autopilot, keeps clear of the other robot, gives way, asks for a rescue when stuck, finishes with a clean side.
2. **The match** (`src/modes/bot-match`, session, `src/app`): two robots, moments, a result with both teams, saved results with the opponent.
3. **The picture** (`src/render`): red and blue robots that nobody mixes up, points that rise where they were earned, a finished tree that is worth looking at, both robots at 60 pictures per second.
4. **The screens** (`src/ui`): choosing the opponent, a scoreboard for two, animated scores, the last 30 seconds, a result that explains itself.
5. **Documents, site, release v0.3.0.**

## Tests

- [x] Each level plays a whole match with each robot, as red, without crashing or leaving the field. [The table](../robots/robots.md#the-bot)
- [x] The same seed gives the same match. [Test](../../src/modes/bot-match/moves.test.ts)
- [x] Champion scores more than Regular, Regular more than Rookie, on average over several seeds. [The table](../robots/robots.md#the-bot)
- [ ] Against a student's robot that stands in the way, drives around or pushes, no bot rams it, and no bot stays stuck. **Not reached:** against robots that push and ram all the time, the bot still gets a penalty for a hit now and then, and can stand still for 20 seconds. [The numbers](../status.md#in-the-bot)
- [ ] The bot never crosses into the blue side by driving and never carries more than three pieces. **Partly:** it plans no crossing and no fourth piece, and [a test](../../src/control/bot/escape.test.ts) checks the border where it rocks itself free. But when another robot shoves it, a fourth piece can ride along on its frame.
- [x] Every rule for two robots (P-HIT, P-CROSS, P-FIELD) charges the right team in a real match. [Test](../../src/modes/duel.test.ts)
- [x] Every change of the score appears exactly once as a moment, with the right team, points and place. [Test](../../src/modes/moments.test.ts)
- [x] The result says who won, by how much, and what decided it. A draw is a draw. [Test](../../src/modes/outcome.test.ts)
- [x] Two robots and 36 pieces run in real time with room to spare. [Test](../../src/modes/performance.test.ts)
- [x] Old saved results and settings still load. [Test](../../src/progress/progress.test.ts)

## What could bite a player

| Situation | Expected |
|---|---|
| The bot is in the way in the nursery | It gives way within about two seconds |
| The student parks in front of a red container | The bot uses another one, and never rams |
| Both want the same piece | Nobody is thrown around; the bot looks for another piece when it is late |
| The bot is much better or worse than the student | The next level is suggested after the match, never forced |
| The last seconds | The clock and the open risks are clear without covering the field |
