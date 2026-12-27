# Phase 8, "Tournament day": implementation plan

Finished with v0.8 on 2026-12-27. History: the documents under [docs/design](../design) say how it is today.

**Goal:** a student plays five matches in a row as at the finals, in a hall that looks and sounds like the day itself.

**Architecture:** a tournament is a list of ordinary matches with one table over them. It never changes a match: the session, the referee and the bot stay as they are. The sounds listen to the same messages as the display. The hall is scenery, and it may not cost a match its 60 pictures a second.

**Read first:** [design](../design/simulator-design.md), [reading 14 of the rules](../competition/rule-interpretations.md), [phase 7 plan](2026-12-24-phase-7-think-like-a-team.md).

## Decisions

| Question | Decision | Why |
|---|---|---|
| How many matches? | Five, each three minutes, against five different teams | The rules say four or five games for each robot |
| Who are the other teams? | Five invented teams, named after trees. Each has a robot, a level and a plan of its own. They get stronger | Every match asks for something else, as on a real day |
| Where do their other results come from? | From matches that our bots really played, measured once and kept in a file. The seed picks them | A table with invented numbers would be a lie |
| What does the table show? | Sum, average and best of each team, and the place by sum. It says that the official way is not published | [Reading 14](../competition/rule-interpretations.md) |
| What happens between two matches? | A short page: result, table, next opponent, one piece of advice. No clock | A student learns there. Hurry teaches nothing |
| Can it be stopped? | Yes. The browser keeps it after every match. A match that was left starts again with a new nursery, and the table says so | Five matches take twenty minutes. School breaks are shorter |
| Going back in time? | No | There is none on the day |
| Two people? | A crew can play it. Two friends against each other cannot | The rules allow two drivers for one robot |
| What is the lesson at the end? | How steady the five results were, and what cost most points over all five | One good match is luck |
| Where do the sounds come from? | The page makes them itself, without sound files | Nothing to download, no licences, and a motor can follow its real load |
| Which sounds? | Motors, wheels on the mat and on the bumper, the claw, foam, a hit, countdown, start, the last ten seconds, the end, points, a penalty, the hall | Each one tells the driver something |
| How loud? | One setting with three steps and off, and a key. Nothing sounds before the first click | Schools are quiet places, and browsers demand it |
| What is in the hall? | Tables of other teams, a scoreboard that shows this match, spectators, a referee's table, light from the windows | The field alone looks like a model |
| What may the hall cost? | At most 1.5 ms a picture on the notebook we measure on. On the lowest quality it is empty | The match comes first |

## Contracts

- `src/modes/tournament`: `Tournament = { seed, robotId, crew, treeValue, rounds }`, pure functions `begin`, `start`, `nextMatch`, `add(result)`, `tableOf`, `lessonOf`. `src/progress` keeps it.
  - `treeValue` belongs to it, because results with different points for a tree cannot stand in one table.
  - Each round keeps the results of the others, too. So a new measurement never changes a tournament that has begun.
  - `start` counts how often a match has begun. That number is part of the seed, so a match that was left gets other pieces.
- `src/modes/tournament/match-book.json`: the matches of the other teams. `npm run measure:tournament` writes it, on GitHub from a branch `measure-tournament/<anything>`.
- `src/sound`: a layer beside `src/render`, with `SoundView`. A match tells it `load(setup, listeners)`, `push(scene, status, atMs)` and `celebrate(moments)`, a replay `show(scene, status, time, speed)`, and both `pause` and `setVolume`. It knows nothing about pages.
- `Settings.volume: 0 | 1 | 2 | 3`.
- `src/render/world/venue`: the hall. The quality level chooses its parts, and it knows nothing about modes: `hasSpectators(mode)` in `src/modes/people.ts` says who has an audience.

## Tasks

1. **Tournament without a screen:** teams, table, saving, results of the others.
2. **Its pages:** start, between the matches, the end.
3. **Sound.**
4. **The hall.**
5. **Documents, site, release v0.8.0.**

## Tests

- [x] The same seed gives the same teams, the same nurseries and the same table.
- [x] Every number of another team comes from a match in the file.
- [x] Closing the page after match three and opening it again goes on with match four.
- [x] Leaving a match, going back to the menu, another tab with the same tournament: nothing is counted twice or lost.
- [x] A draw in the table, a tournament with only negative points, and a robot that no longer exists.
- [x] Without sound output, with the page muted, and match after match: no error, no growing number of sounds. [The test](../../tests/e2e/sound.spec.ts) starts eight matches. A whole hour, as we had planned, nobody has tried.
- [x] The match runs at 60 pictures a second with everybody in the hall.

## What could bite a player

| Situation | Expected |
|---|---|
| The window loses its focus | The sound stops at once, too |
| Headphones and full volume | Nothing is louder than the start signal, and nothing hurts |
| A spectator behind the container | Stands still and pale enough: the pieces are always what the eye finds first |
| Changing the robot after match two | The table asks: a real team has one robot |
