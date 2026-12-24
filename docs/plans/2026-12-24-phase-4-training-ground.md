# Phase 4, "Training ground": implementation plan

**Goal:** a student practises one skill at a time in short drills, sees an exact measure of it, beats the own best, and follows a learning path from the first drive to a full match.

**Architecture:** a drill is a mode with a judge. The judge watches the same world state as the referee, tells the display what is measured now, and ends the drill with a value and one to three stars. The learning path is data: a list of skills, each with the drill or match that proves it and the target to reach.

**Read first:** [design](../design/simulator-design.md), [rules](../competition/rules.md), [phase 3 plan](2026-12-24-phase-3-the-opponent.md).

## Decisions

| Question | Decision | Why |
|---|---|---|
| How long is a drill? | One to two minutes, restart with one key | Short loops teach fastest |
| What does precision placement measure? | The room left to the wall and to the other tree, in millimetres, for every piece | A touch costs 20 points, and a millimetre can be trained |
| How many trees in precision placement? | One, beside a tree that stands there already | More than three loose pieces on the own side cost points, and one tree is a loop of half a minute |
| Does the room get tighter from round to round? | No. The same room every time, on changing ends of the container | The number itself gets harder to beat, and results stay comparable |
| Does the ramp run come back empty? | No, with the whole load | Turning and braking with a load is the skill. Placing has its own drill |
| Where does the ghost come from? | The student's own best run with the same robot, stored in the browser | Racing yourself is fair on any level |
| Who is the rival in the nursery rush? | The bot of phase 3 with the chosen level | One brain for all modes |
| How are stars given? | From fixed targets per drill and robot, set with the autopilot: one star a learner reaches, three only with practice | Targets that nobody measured are guesses |
| Is anything locked? | No. The path recommends the next step, every mode stays open | Students come with different experience |

## Contracts

Fixed before the work is split, in `src/modes/drill.ts`, `src/modes/types.ts`, `src/replay/track.ts` and `src/progress/types.ts`:

- `ModeDefinition.drill?: DrillDefinition` with `measure` (label, unit, which way is better), `targets(robotId)` for the three stars, and `createJudge(options)`.
- `DrillJudge`: `update(state, events)` after every step, `status` for the display and the picture, `outcome` as soon as the drill is over, `finish(state)` when the clock or the player ends it.
- `DrillStatus.marks`: what the picture draws, as data: a goal on the floor, a line, or the room between a piece and the nearest wall in millimetres.
- `SessionStatus.drill?`, `MatchResult.drill?` with the stars, `SavedResult.drill?: { value; stars }`.
- `Track`: the way one robot drove, packed small enough for the browser's storage. The result of a drill with a ghost carries it, the storage keeps the best one for each drill and robot, and the page hands it to the picture with `GameView.setGhost`. The physics never sees a ghost.
- `SKILLS` in `src/progress/path.ts`: id, title, why it matters, the mode that proves it, the target.

## Tasks

1. **Precision placement** (`src/modes/precision`): pieces wait next to the containers, every placement is measured, a second tree in the container makes it tight.
2. **Ramp run and ghost** (`src/modes/ramp-run`): the full load over the bumper and back against the clock and the own best run.
3. **Nursery rush** (`src/modes/nursery-rush`): a full set of pieces before the rival has one.
4. **Learning path** (`src/progress/path.ts`, `src/ui`): the skills in order, stars, the next step, drill displays and drill results.
5. **The picture** (`src/render`): rulers in millimetres at the container, start and finish on the mat, the ghost, marks that show the goal.
6. **Documents, site, release v0.4.0.**

## Tests

- [ ] Every drill can be finished with every robot by the autopilot, and can be failed.
- [x] The measured room matches the geometry to a tenth of a millimetre, for blocks, cones and leaning pieces.
- [ ] A run that cuts the course, drops a piece or needs a rescue does not count as a best run.
- [ ] The ghost follows exactly the run that was recorded, and a stored ghost survives a reload.
- [ ] The path moves on only when a target is reached, and shows the right next step for old and new players.
- [ ] Stars: the learner autopilot gets at least one, the expert three, for every robot, or the reason is written down.
- [ ] A full browser storage or a broken entry never stops the game.

## What could bite a player

| Situation | Expected |
|---|---|
| Restarting quickly many times | The drill starts again at once, nothing is left over |
| Changing the robot | Best value, ghost and targets belong to that robot |
| Dropping the last piece of a drill | The drill says so and offers a restart instead of waiting forever |
| A new version changes the physics | Old best runs say which version they come from |
