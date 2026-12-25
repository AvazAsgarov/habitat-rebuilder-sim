# Phase 6, "Two players": implementation plan

**Goal:** two students play on one laptop: against each other, or as the driver and the operator of one robot, which the official rules allow.

**Architecture:** a match has seats. A seat is a team and the part of the robot it commands: all of it, only the wheels, or only the arm and the claw. The keyboard sends one input for each seat. The picture is split when the two sit in different robots.

**Read first:** [design](../design/simulator-design.md), [rule B-DRIVERS](../competition/rules.md), [phase 5 plan](2026-12-24-phase-5-var.md).

## Decisions

| Question | Decision | Why |
|---|---|---|
| Who has which keys? | Left hand side: W A S D, left Shift, Space, 1 to 6. Right hand side: arrows, right Shift, Enter, 7 to 0 and the two keys beside them | Two people fit next to each other, and the digits lie in the same order |
| Many laptop keyboards miss a key when several are down. What then? | A keyboard check before the first match for two: both press what they need, the page shows what arrives and names other keys when some are lost | Losing a match to the keyboard is unfair and hard to understand |
| One picture or two? | Versus: two halves, each with its own camera and display. Driver and operator: one picture | Nobody can place a cone seen from the other side of the field |
| What does the second half cost? | Quality steps down by itself as now. Shadows are drawn once for both | The target stays 60 pictures a second on the notebook we measure on |
| Who drives and who operates? | Chosen before the match, with a button to swap after it | Both jobs should be learned |
| May the two help different robots? | Versus: each team chooses its robot and its level of help | A beginner can play against an older student |
| Results | Versus shows both teams side by side and saves the result as a match between friends, without names | No personal data |

## Contracts

- `Seat = { team: Team; part: 'all' | 'drive' | 'arm'; robotId; level }`, `SessionOptions.seats: readonly Seat[]`; `ModeDefinition.players: 1 | 2`.
- `ToWorker` input carries one `{ held, pressed }` for each seat. `KEYS` becomes a key map for each seat.
- `SessionStatus.robots`: what is now `robot`, for each team.
- `GameView.load(setup, players: readonly Team[])`: two teams make two halves.

## First the open ends

Versions 0.3 to 0.5 left some work for this phase. It comes before the first task, in this order. The first two change the physics, so afterwards the robots and the stars have to be measured again. That is why both are done before anything is built on top.

1. **The bars of the lifts** give back more energy than they take ([#113](https://github.com/AvazAsgarov/habitat-rebuilder-sim/issues/113)). The driver program hides it at a wall, but it is still wrong.
2. **Loose foam brakes a robot too hard** ([#20](https://github.com/AvazAsgarov/habitat-rebuilder-sim/issues/20)). The branch `v0.3-lighter-foam` has a first try. It brakes less, but two tests fail with it.
3. **The bot loses its head** when a robot pushes or rams it all the time ([#65](https://github.com/AvazAsgarov/habitat-rebuilder-sim/issues/65)). Two people will do that to each other as well, and then the penalties have to be fair.
4. **Going back and the replay for two seats** ([#109](https://github.com/AvazAsgarov/habitat-rebuilder-sim/issues/109)). This belongs to task 1.
5. **Smaller things:** a hint to lift the hand at the bumper ([#117](https://github.com/AvazAsgarov/habitat-rebuilder-sim/issues/117)), and the dent in the foam ([#100](https://github.com/AvazAsgarov/habitat-rebuilder-sim/issues/100)).

## Tasks

1. **Seats:** contracts, session, a driver whose wheels and arm come from two people.
2. **Keys and keyboard check.**
3. **Two halves:** cameras, display and effects for each half, speed measured on every quality level.
4. **Choosing a match for two,** its display and its result.
5. **Driver and operator:** a mode with its own help text: what to tell each other, and when.
6. **Documents, site, release v0.6.0.**

## Tests

- [ ] The driver cannot move the arm, the operator cannot move the wheels, and together they can do exactly what one player can.
- [ ] All keys of both seats at the same time reach the right robot. No key belongs to both.
- [ ] A match for two gives the same events as two matches with the same commands, as long as the robots do not meet.
- [ ] Pausing, losing the window's focus and going back stop both players.
- [ ] Both halves show their own robot, penalties and pieces, at 1366 x 768 too.

## What could bite a player

| Situation | Expected |
|---|---|
| One player asks for a rescue | Only that robot is lifted, and only that team pays |
| Enter or Space on a button after the match | The robot does nothing, the button works |
| A very wide or very narrow window | The halves stay readable, or the page asks for a wider window |
| Sticky keys: Shift pressed five times | The page warns before the first match and says how to turn it off |
