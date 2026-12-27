# Phase 6, "Two players": implementation plan

Finished with v0.6 on 2026-12-27. History: the documents under [docs/design](../design) say how it is today.

**Goal:** two students play on one laptop: against each other, or as the driver and the operator of one robot, which the official rules allow.

**Architecture:** a match has seats. A seat is a team and the part of the robot it commands: all of it, only the wheels, or only the arm and the claw. The keyboard sends one input for each seat. The picture is split when the two sit in different robots.

**Read first:** [design](../design/simulator-design.md), [rule B-DRIVERS](../competition/rules.md), [phase 5 plan](2026-12-24-phase-5-var.md).

## Decisions

| Question | Decision | Why |
|---|---|---|
| Who has which keys? | Left hand side: W A S D, left Shift, Space, 1 to 6. Right hand side: arrows, `/` for slow, Enter, 7 to 0 and the two keys beside them. [All keys and the reasons](../design/simulator-design.md#two-people-one-keyboard) | Two people fit next to each other, and the digits lie in the same order |
| Why is slow on the right not the right Shift? | Windows does not say when the first of two Shift keys goes up, and holding the right one turns on its filter keys | One robot would stay slow because of the other player |
| Many laptop keyboards miss a key when several are down. What then? | A keyboard check before the first match for two: both press what they need, the page shows what arrives and names other keys when some are lost | Losing a match to the keyboard is unfair and hard to understand |
| One picture or two? | Versus: two halves, each with its own camera and display. Driver and operator: one picture | Nobody can place a cone seen from the other side of the field |
| The robot hides its container from the driver's place. Move the camera? | No: a small picture of the hand opens in the corner | A camera that moves by itself feels random, and a real driver stands still, too |
| What does the second half cost? | Quality steps down by itself as now. Shadows are drawn once for both | The target stays 60 pictures a second on the notebook we measure on |
| Who drives and who operates? | Chosen before the match, with a button to swap after it | Both jobs should be learned |
| May the two help different robots? | Versus: each team chooses its robot and its level of help | A beginner can play against an older student |
| Results | Versus shows both teams side by side and saves the result as a match between friends, without names | No personal data |
| Who may go back in time? | A crew, as one player can. Two friends against each other cannot | Going back would take points from the other one |
| Whose mistakes does the replay show? | Both teams', and either player can choose their own | Both want to know why they lost points |

## Contracts

The types are in the code already, in `src/modes/types.ts`, `src/progress/types.ts`, `src/app/protocol.ts` and `src/render/types.ts`.

- **Two robots:** the mode `friend-match` has `opponent: 'friend'`. The friend's robot, help and speed are a `FriendOpponent` in the options. A bot is a `BotOpponent`, and `isBot` tells them apart.
- **One robot:** `SessionOptions.crew` says that two people share it. It is a choice in every mode without a friend and without a judge, so a crew can practise, play alone or play against a bot.
- **Hands:** the page sends one `Hands` for each robot that a person drives. A crew is one pair of hands: the page joins the wheels of the left person with the arm of the right one. So a crew can do exactly what one player can, and the physics does not know the difference.
- **Status:** `SessionStatus.robot` is the robot on the left, `friend` the one on the right. `seenBy(status, team)` tells the same moment to the other one, so a display or a camera needs to know only `robot`.
- **Picture:** `GameView.load(setup, players)`. Two teams make two halves, the first one on the left.
- **Results:** a match with a friend or a crew is kept in the list. It is never a best result and proves no step of the learning path, because those are about one person.

## First the open ends

Versions 0.3 to 0.5 left some work for this phase. It comes before the first task, in this order. The first two change the physics, so afterwards the robots and the stars have to be measured again. That is why both are done before anything is built on top.

1. **The bars of the lifts** gave back more energy than they took ([#113](https://github.com/AvazAsgarov/habitat-rebuilder-sim/issues/113)). Done: they [hang on springs now](../design/physics-notes.md#the-bars-of-a-lift) and have no motor. The driver program still turns the motors down at a wall when something throws the robot back, but it hardly ever has to.
2. **Loose foam braked a robot too hard** ([#20](https://github.com/AvazAsgarov/habitat-rebuilder-sim/issues/20)). Done: a piece now [counts the same](../design/physics-notes.md#how-heavy-is-a-piece-at-a-robot) in everything it touches. The first try on the branch `v0.3-lighter-foam` was not used.
3. **The bot loses its head** when a robot pushes or rams it all the time ([#65](https://github.com/AvazAsgarov/habitat-rebuilder-sim/issues/65)). Two people will do that to each other as well, and then the penalties have to be fair. Done in part: the bot keeps its head now, and only the robot that started pays for a hit. But the bot [still loses points](../status.md#known-gaps) when it is pushed all the time.
4. **Going back and the replay for two seats** ([#109](https://github.com/AvazAsgarov/habitat-rebuilder-sim/issues/109)). This belongs to task 1. A crew goes back like one player, friends do not, and the replay knows both.
5. **Smaller things:** a hint to lift the hand at the bumper ([#117](https://github.com/AvazAsgarov/habitat-rebuilder-sim/issues/117)), and the dent in the foam ([#100](https://github.com/AvazAsgarov/habitat-rebuilder-sim/issues/100)).

## Tasks

1. **Seats:** contracts, session, a driver whose wheels and arm come from two people.
2. **Keys and keyboard check.**
3. **Two halves:** cameras, display and effects for each half, speed measured on every quality level. How it works: [cameras](../design/simulator-design.md#driving), [drawing](../design/physics-notes.md#drawing).
4. **Choosing a match for two,** its display and its result.
5. **Driver and operator:** a mode with its own help text: what to tell each other, and when.
6. **Documents, site, release v0.6.0.**

## Tests

- [x] The driver cannot move the arm, the operator cannot move the wheels, and together they can do exactly what one player can.
- [x] All keys of both seats at the same time reach the right robot. No key belongs to both.
- [x] A match for two gives the same events as two matches with the same commands, as long as the robots do not meet.
- [x] Pausing, losing the window's focus and going back stop both players.
- [x] Both halves show their own robot, penalties and pieces, at 1366 x 768 too.

## What could bite a player

| Situation | Expected |
|---|---|
| One player asks for a rescue | Only that robot is lifted, and only that team pays |
| Enter or Space on a button after the match | The robot does nothing, the button works |
| A very wide or very narrow window | The halves stay readable, or the page asks for a wider window |
| Sticky keys: Shift pressed five times | The page warns before the first match and says how to turn it off |
