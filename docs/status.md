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
| How the robot drives | Three speeds. The robot keeps its speed on the bumper, turns square to it by itself at calm and normal speed, and a hint helps when it does not get across. Another one helps a robot that hangs on a fallen cone. [Reasons and numbers](design/physics-notes.md#how-the-robot-follows-the-keys) |
| Cameras | Four, with a calm walk from one to the next, and a free one in your hand |
| Speed | On an Intel Core Ultra 7 laptop with integrated graphics, at 1920 x 1080 and high quality, one picture takes 14 to 16 ms. 60 pictures per second allow 16.7 ms, so Roller Tube is close to the limit |

## Known gaps

**In the physics**

- Friction and foam are estimates. They need a measurement with real pieces on a real mat.
- The chains hang lower than the bumper is high, and the simulator lets them pass through it. [A real robot needs a guard there](robots/robots.md#the-shared-chassis).
- The current of the motors is computed, but the fuse never blows and the battery never gets weak.
- When Roller Tube comes down on a block that lies 2 cm beside its middle, it can push itself away. Seen in 1 of 110 tries.
- With three to five loose pieces at the foot of the bumper, a robot sometimes hangs on them for a second or more: Tree Lifter in 11 of 208 tries, Class Bot Plus in 13, Roller Tube in 16.
- Three or four fallen cones under the frame can carry the whole robot. Then no wheel has grip, and only a rescue helps. A real team would have to lift it too. [Why](design/physics-notes.md#what-a-fallen-cone-does-to-a-robot).
- Foam gives way, but the picture does not show the dent yet ([#52](https://github.com/AvazAsgarov/habitat-rebuilder-sim/issues/52)).
- Standing cones brake a robot too much when many of them stand close together ([#20](https://github.com/AvazAsgarov/habitat-rebuilder-sim/issues/20)). Twelve cones in one block stop every robot at a fifth of the motor power, and two of the three at half power. Real ones would brake with about 0.35 N, here the robot feels about 20 N. One to three cones take 2 to 12 % of the speed.
- Nothing on a robot breaks in a crash yet ([#53](https://github.com/AvazAsgarov/habitat-rebuilder-sim/issues/53)).
- A robot that comes very slanted can still get stuck between the bumper and the side wall. With modelled players who steer late and sometimes the wrong way, that was 0 of 288 tries at calm and normal pace, 6 of 144 at full pace and 19 of 432 in slow mode. A player at full pace who holds `W` and never steers got stuck in 6 of 24 tries with Class Bot Plus.

**In the rules**

- A push through one piece between two robots is seen. A push through two pieces in a row is not, so the pusher pays nothing. The pushed robot pays nothing either.
- The robot that did not start a meeting may push itself free. The referee cannot see when it is free, so it may push too far until the two were apart for half a second.

**In the bot**

- It cannot pick up a piece that has fallen over. On its own side such a piece costs points until the end.
- It does not see that a wall can keep its hand from a piece, and it may try the same piece again and again. The automatic driver of `npm run measure` had the same fault and does better now ([#67](https://github.com/AvazAsgarov/habitat-rebuilder-sim/issues/67)).
- A robot that only pushes it all the time spoils its match ([#65](https://github.com/AvazAsgarov/habitat-rebuilder-sim/issues/65)). It loses points itself, too, so it does not win that way. Champion gets 570 to 1120 points alone on the field. When a robot pushes it all the time, it ends at -145 points with Class Bot Plus, 27 with Tree Lifter and -128 with Roller Tube. When a robot rams it again and again, at -208, 222 and 100. These are averages of 6 matches, measured on commit 1412f75. The other robot lost more in all of them. Two tests in `src/control/bot/foes.test.ts` ask for more and are marked as expected to fail: they turn red as soon as the bot can do it.
- It pushes back only when the other robot started it. Even so it got 5 penalties for hits in these 36 matches.
- Between a wall and another robot it turns round with short moves. In about half of the tight places there is no way out without a touch. Then it waits, at worst for two minutes, or asks for a rescue, at most once a minute.
- A robot that rams it at the start can shove four pieces onto its side before it has moved. That costs it 300 points. It could avoid this: we replayed the first 8 seconds of 90 matches with 60 different drives, and in every match at least three quarters of them avoided the 300. The surest is to drive straight on to its own containers. Then the Champion bot played on up to 60 seconds. In every match at least one of the 60 drives ended above 0, but against a robot that pushes only about every fourth one did. The bot cannot tell the good drives from the bad ones yet.

**In the measurements**

- The automatic driver still spoils a match now and then. In 1 of 16 matches with Tree Lifter it crossed the border at the bumper and was lifted out twice: 540 points, not 1120.

**On the screen**

- In the "behind" camera the arm hides part of a container when the robot stands close to it.
- In the view from above, in a window that is higher than wide, a penalty card lies over one or two containers of the opponent while it shows.
- The small orange gears of the servos stand still while the racks move, on all three robots. The gears of the arm and the lift turn ([#26](https://github.com/AvazAsgarov/habitat-rebuilder-sim/issues/26)).
- The hall around the field is empty: no people, no tables, no other teams. Its final look belongs to phase 8.
- Holding the right Shift key for 8 seconds can open a Windows question about Filter Keys. The left one does not.

**On other computers**

- Tried in Chrome only. Firefox, Safari and slower laptops are untested.
- Without a graphics card the picture is slow, and the match then runs in slow motion. The keys still react at once.
- Phones and tablets cannot play yet: there are no touch controls.

## Left for version 0.3

In this order:

1. **One thing that is not good enough yet.**
   - The table of the three robots is older than the last work on the automatic driver. In match 4 it tried the same cone 56 times with Roller Tube and got 280 points. That is mended ([#67](https://github.com/AvazAsgarov/habitat-rebuilder-sim/issues/67)). Run `npm run measure` again when the foam gives way, because that changes the matches too.
2. **Play** a whole match in Chrome with every robot on the final build, and look at the pieces under the robot from close by.
3. **Film**, after the last change to robots, light and screens. `npm run films` makes the trailer, the tutorial and the loops from the final build, in one to two hours. [How it works](design/films.md). The new text of the README waits on the branch `v0.3-readme`. It goes in together with the loops, because it shows them.
4. **Hang the whole films on the release.** The site takes them from there by itself ([#66](https://github.com/AvazAsgarov/habitat-rebuilder-sim/issues/66)). Nobody could try that with a real release yet: click the trailer in the README afterwards.
5. **Release:** version 0.3.0 in `package.json`, date in the changelog, `integrate/v0.3` into `v0.3`, then into `main` (pull request 28), release notes, public page. Open the draft pull request from `v0.4` first.

## Next: phase 4, the training ground

Short drills with stars, and a picture that shows the dents in the foam. On the branch `v0.4-drills` two drills run from start to result with all three robots: precise placing and the ramp run. Missing before a release: the lines and rulers on the field ([#14](https://github.com/AvazAsgarov/habitat-rebuilder-sim/issues/14)), the task on the match display, saving the best run ([#11](https://github.com/AvazAsgarov/habitat-rebuilder-sim/issues/11)), nursery rush and the learning path. The plan on that branch has the details.

On `v0.5-referee-memory` the referee can be saved and loaded in the middle of a match, also while two robots touch. Going back in a match (phase 5) needs that. [The plans](plans) say what was decided for every phase and how it is tested.
