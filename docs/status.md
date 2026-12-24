# Status

Updated: 2026-12-24. Read this first; [AGENTS.md](../AGENTS.md) says how to work here.

**Phase 3 (v0.3, the opponent) is built, joined and reviewed, but not released.** Work paused on 2026-12-24. Everything is on the branch `integrate/v0.3`. [The public page](https://avazasgarov.github.io/habitat-rebuilder-sim/) still shows version 0.2. [What is left for 0.3](#left-for-version-03) says where to go on, and [the milestones](https://github.com/AvazAsgarov/habitat-rebuilder-sim/milestones) show the open issues of every phase.

## What works

| Part | State |
|---|---|
| Field, pieces, bumper, containers | Official sizes, checked by tests |
| Three robots: Class Bot Plus, Tree Lifter, Roller Tube | The same tests run for all of them: cross the bumper with a full load, turn fast with it, build a whole tree in a container and a second one beside it |
| Choosing a robot | A page for each robot, and one that compares them with numbers an automatic driver measured |
| Referee | Every rule has a test that triggers it and one that comes close. It judges two robots and who started a meeting. Reviewed four times by someone who did not write it |
| Solo match, free practice | Complete, with countdown, pause, result and your best score for each robot |
| Full match against a bot | Three levels, any of the three robots, a result for both teams and your record against each level |
| How the robot drives | Three speeds. The robot keeps its speed on the bumper, turns square to it by itself at calm and normal speed, and a hint helps when it does not get across. [Reasons and numbers](design/physics-notes.md#how-the-robot-follows-the-keys) |
| Breakdowns | A setting, off at first. A hard crash breaks a chain or the hand of either robot, a rescue repairs it. Whole matches of the automatic drivers and every way over the bumper stay without a warning |
| Cameras | Four, with a calm walk from one to the next, and a free one in your hand |
| Speed | On an Intel Core Ultra 7 laptop with integrated graphics, at 1920 x 1080 and high quality, one picture takes 14 to 16 ms. 60 pictures per second allow 16.7 ms, so Roller Tube is close to the limit |

## Known gaps

**In the physics**

- Friction and foam are estimates. They need a measurement with real pieces on a real mat.
- The chains hang lower than the bumper is high, and the simulator lets them pass through it. [A real robot needs a guard there](robots/robots.md#the-shared-chassis).
- The current of the motors is computed, but the fuse never blows and the battery never gets weak.
- When Roller Tube comes down on a block that lies 2 cm beside its middle, it can push itself away. Seen in 1 of 110 tries.
- With three to five loose pieces at the foot of the bumper, a robot sometimes hangs on them for a second or more: Tree Lifter in 4 of 96 tries, Roller Tube in 3, Class Bot Plus in 1.
- Foam does not dent. A robot that drives onto a fallen cone climbs it as if it was stone ([#52](https://github.com/AvazAsgarov/habitat-rebuilder-sim/issues/52)).
- Standing cones still brake a robot a little too much ([#20](https://github.com/AvazAsgarov/habitat-rebuilder-sim/issues/20)).
- With three to five loose pieces at the foot of the bumper a robot sometimes hangs there for a second or more: 8 of 288 tries, most of them with Tree Lifter.
- With breakdowns on, the limits for a warning and for harm are estimates. Nobody has crashed a real robot from this kit to measure them ([why these numbers](design/physics-notes.md#what-a-hard-hit-breaks)).
- The recording of a match does not say yet what was broken. A later replay would show a whole robot.
- A robot that comes very slanted can still get stuck between the bumper and the side wall, when the player holds the turn key towards the wall. With modelled players that was 2 of 48 tries at calm pace and 6 of 49 at normal. At full pace nothing helps the player: 5 of 25 with Class Bot Plus.

**In the rules**

- A push through one piece between two robots is seen. A push through two pieces in a row is not, so the pusher pays nothing. The pushed robot pays nothing either.
- The robot that did not start a meeting may push itself free. The referee cannot see when it is free, so it may push too far until the two were apart for half a second.

**In the drills**

- The match display still shows points, the field shows no lines and no rulers, and the page "Results" lists drills with 0 points. [The plan](plans/2026-12-24-phase-4-training-ground.md#where-it-stands) has the list.
- Tree Lifter and Roller Tube set down a whole tree at once, so a lucky try can come close to three stars in Precision. The learner never got them in 8 runs with each robot, but was only 1 mm away with these two.
- The stars are measured at the calm speed. At Normal or Full the stars of the ramp run are easier to get.
- The stars come from an automatic learner, and no real beginner has tried them yet. In the ramp run it drives straighter than a beginner does, so the first star may be too hard.

**In the bot**

- It cannot pick up a piece that has fallen over. On its own side such a piece costs points until the end.
- Pushing it still pays. Champion gets 570 to 1120 points alone on the field. When a robot pushes it all the time, it ends at -145 points with Class Bot Plus, 27 with Tree Lifter and -128 with Roller Tube. When a robot rams it again and again, at -208, 222 and 100. These are averages of 6 matches, measured on commit 1412f75. The other robot loses more in all of them.
- It pushes back only when the other robot started it. Even so it got 5 penalties for hits in these 36 matches.
- Between a wall and another robot it turns round with short moves. In about half of the tight places there is no way out without a touch. Then it waits, at worst for two minutes, or asks for a rescue, at most once a minute.
- A robot that rams it at the start can shove four pieces onto its side before it has moved. That costs it 300 points.

**On the screen**

- In the "behind" camera the arm hides part of a container when the robot stands close to it.
- The small orange gears of the servos stand still while the racks move, on all three robots. The gears of the arm and the lift turn ([#26](https://github.com/AvazAsgarov/habitat-rebuilder-sim/issues/26)).
- The hall around the field is empty: no people, no tables, no other teams. Its final look belongs to phase 8.
- Holding the right Shift key for 8 seconds can open a Windows question about Filter Keys. The left one does not.

**On other computers**

- Tried in Chrome only. Firefox, Safari and slower laptops are untested.
- Without a graphics card the picture is slow, and the match then runs in slow motion. The keys still react at once.
- Phones and tablets cannot play yet: there are no touch controls.

## Left for version 0.3

In this order:

1. **Two things that are not good enough yet.**
   - The test `src/control/bot/foes.test.ts` is red on purpose. It asks that the bot still earns points when a robot pushes or rams it all the time, and the bot does not. It gets trapped between the wall and the pusher. Make the bot better, not the test softer ([#65](https://github.com/AvazAsgarov/habitat-rebuilder-sim/issues/65)).
   - In one of its eight measured matches Roller Tube tried the same cone 56 times and got only 280 points (exact driver, match 4 of `npm run measure`). Is it the driver, who should take another cone, or the new shapes of the robot? Measure again after the answer ([#67](https://github.com/AvazAsgarov/habitat-rebuilder-sim/issues/67)).
2. **Play** a whole match in Chrome with every robot on the final build, and look at the pieces under the robot from close by.
3. **Film.** `npm run films` makes the trailer and the loops from the final build, in one to two hours. [How it works](design/films.md). The new text of the README waits on the branch `v0.3-readme`; it goes in together with the loops, because it shows them. The tutorial film "The first tree" was never filmed.
4. **Put the whole films on the public page.** They are too big for the repository. Plan: upload them to the release, and let the workflow copy them into the page when it publishes ([#66](https://github.com/AvazAsgarov/habitat-rebuilder-sim/issues/66)).
5. **Release:** version 0.3.0 in `package.json`, date in the changelog, `integrate/v0.3` into `v0.3`, then into `main` (pull request 28), release notes, public page. Open the draft pull request from `v0.4` first.

## Next: phase 4, the training ground

Short drills with stars, and foam that dents. Three drills can be played on the branch `v0.4`: Precision, Ramp run and Nursery rush. [The plan](plans/2026-12-24-phase-4-training-ground.md#where-it-stands) says what works, what is missing and in which order to go on.

On `v0.5-referee-memory` the referee can be saved and loaded in the middle of a match, also while two robots touch. Going back in a match (phase 5) needs that. [The plans](plans) say what was decided for every phase and how it is tested.
