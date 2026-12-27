# Phase 7, "Think like a team": implementation plan

Finished with v0.7 on 2026-12-27. History: the documents under [docs/design](../design) say how it is today.

**Goal:** students compare plans with numbers, practise the last half minute, and learn the rules by judging a match themselves.

**Architecture:** all three modes use what exists. The strategy lab lets the bot play the same field with different plans, faster than real time, in workers next to the page. The last 30 seconds is a drill that starts from a prepared situation. Be the referee shows a match between two bots and compares the student's calls with the referee's log.

**Read first:** [design](../design/simulator-design.md), [rules](../competition/rules.md), [phase 4 plan](2026-12-24-phase-4-training-ground.md), [phase 5 plan](2026-12-24-phase-5-var.md).

## Decisions

| Question | Decision | Why |
|---|---|---|
| Which plans does the lab compare? | One tree after the other. All blocks first, then all cones. Nearest piece first | They differ in what is worth something when time runs out |
| How does the lab show it? | Points over three minutes for each plan: the middle of several matches and the range around it, and what is lost if the match ended now | One match is luck |
| Who plays the plans? | The champion bot with the student's robot, alone or against a rival | Same hands for every plan, so the plan is the only difference |
| What if a robot cannot do a plan? | It does what is closest. Tree Lifter cannot set a cone on two blocks, so for it "all blocks first" means one block on every place first | A plan that ends without cones would compare nothing |
| When is a plan better? | When it was ahead on so many fields that luck would do that in less than 1 of 20 tries. All plans play the same fields | The ranges overlap nearly always, also when one plan wins every time |
| How long does it take? | The first answer in under a minute on the notebook we measure on, with a curve that grows while it runs. Then the bot plays on, so that the answer gets sure | Waiting without seeing anything feels broken |
| Which situations does "Last 30 seconds" have? | Eight prepared ones and one from a seed: a loose piece at the container, one cone missing, four loose pieces, a piece that leans on a wall, and so on. Each has a best decision that can be explained | Risk is a decision, not a reflex |
| How is it scored? | Points won or lost in 30 seconds, compared with leaving everything as it is | What is lost if you do nothing is part of the decision |
| What earns the stars there? | One for any points won, two for the second best choice, three for the best. What a choice brings is measured for every robot and speed | A guess would be wrong for one of the robots |
| What does the start show? | Signs over the field with what a place costs now and what one more piece would earn | It has to be clear in two seconds, and it must not give the answer |
| Which situation comes next? | The one with the fewest stars, then new ones from a seed. The student can also choose | Practice where it is missing |
| Where does the ramp run begin now? | Behind the start line, with the full load in the hand | Three quarters of the time went into fetching, and the nursery rush trains that |
| Where do the mistakes to judge come from? | Two bots that are made careless on purpose. The real referee's log is the answer | Endless matches, and the answer is always right |
| How does the student call? | One key stops the match, then the team and the rule are chosen from the list, with the clock stopped | Knowing the rule matters, not typing fast |
| When is a call right? | Same rule and team, from half a second before it counted until three seconds after it could last be seen | A real referee needs a moment too. A robot on the wrong side can still be called while it is there |
| What if a real referee could see it in another way? | The call counts for nothing, and the desk says so | Nobody should learn a border that we have only guessed |
| Does a match to judge run in real time? | No. It is computed ahead, and the page plays it like a replay behind that | The answer has to be known when the call comes, and quiet parts can go by faster |
| What happens after each call? | The clip with the reason, from phase 5 | A wrong call is the best moment to learn |

## Contracts

- `BotOptions.plan?: 'tree-by-tree' | 'blocks-first' | 'nearest-first'` and `BotOptions.careless?: readonly RuleId[]`.
- `src/modes/lab`: `runPlan(choice, plan, seed)` gives points for every second. It is a pure run of a session without a picture. `SessionOptions.pilot` puts a bot on the player's robot for it.
- `Measure.unit` gets `'points'`. A drill can bring its own first situation with `createSetup`.
- `DrillDefinition.situations`: the prepared ones with their seeds, the situation of any seed, and `explain`: every choice with its points, and why the best one is the best.
- `RobotStart.arm` and `RobotStart.before`: the ready position in which a robot starts, and what it does before the clock starts. `startHolding(pieces, robot)` uses both: a robot that begins with one to three pieces in its hand.
- `Violation = { rule, team, time, since?, until, isOpen?, isOurs? }`: something to call, and until when it can be seen. `since`: it could be seen from then on, long before the referee counted it. `isOpen`: hard to say, so it never counts. `isOurs`: it is open only because the official rules are, and our referee has counted it.
- `Call = { rule, team, time }` and `judgeCalls(calls, log, time)`: a verdict for each call, and what was missed. A pure function.
- `ModeDefinition.isJudged`: two bots play, nobody drives, and the worker runs ahead of the page.

## Tasks

1. **Plans for the bot,** then the lab without a screen, checked with numbers.
2. **The lab's screen:** curves, the best plan for this robot, and why.
3. **Last 30 seconds:** situations as data, the drill, its explanation.
4. **Careless bots,** the calls and their judgement.
5. **The referee's screen,** with the clips of phase 5.
6. **The learning path** gets the new skills.
7. **Documents, site, release v0.7.0.**

## Tests

- [x] The same seed and plan give the same curve, in the page and in Node.
- [x] The last point of a curve is the result of that match.
- [x] Every prepared situation is stable: nothing moves or counts by itself, and doing nothing gives exactly the points it says.
- [x] In every situation the explained best decision really gives the most points when the exact driver does it.
- [x] Every robot of both teams begins the ramp run with its full load in the hand, and the hand still holds it a second later.
- [x] Every penalty rule comes up at least once in ten matches to judge.
- [x] A call for the wrong team, too late, twice, or for nothing is counted as what it is.

## What could bite a player

| Situation | Expected |
|---|---|
| Leaving the lab while it runs | The work stops at once and the computer is quiet |
| Two violations at the same time | Both can be called |
| A penalty of the final state | It is judged after the end, from a still picture |
| A slow computer | Fewer matches for each plan, and the screen says how many it was |
