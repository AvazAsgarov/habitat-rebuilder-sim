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
- The bars of a lift give back more energy than a wall puts into them ([#113](https://github.com/AvazAsgarov/habitat-rebuilder-sim/issues/113)). Tree Lifter and Roller Tube bounced at a wall because of it. Now the driver program stops that, but the bars are still wrong.
- Very rarely a wall or a container throws a robot away that presses its full hand against it and moves its arm. We tried it on purpose: Roller Tube 2 of 1,212 times, Tree Lifter 4 of 1,708 times, Class Bot Plus 1 of 868 times. One of them left the field. The bars of the lift probably have a part in it ([#113](https://github.com/AvazAsgarov/habitat-rebuilder-sim/issues/113)).
- Nothing on a robot breaks in a crash yet ([#53](https://github.com/AvazAsgarov/habitat-rebuilder-sim/issues/53)).
- A robot that comes very slanted can still get stuck between the bumper and the side wall. With modelled players who steer late and sometimes the wrong way, that was 0 of 288 tries at calm and normal pace, 6 of 144 at full pace and 19 of 432 in slow mode. A player at full pace who holds `W` and never steers got stuck in 6 of 24 tries with Class Bot Plus.

**In the rules**

- A push through one piece between two robots is seen. A push through two pieces in a row is not, so the pusher pays nothing. The pushed robot pays nothing either.
- The robot that did not start a meeting may push itself free. The referee cannot see when it is free, so it may push too far until the two were apart for half a second.

**In the bot**

- It cannot pick up a piece that has fallen over. On its own side such a piece costs points until the end.
- It does not see that a wall can keep its hand from a piece, and it may try the same piece again and again. The automatic driver of `npm run measure` had the same fault and does better now ([#67](https://github.com/AvazAsgarov/habitat-rebuilder-sim/issues/67)).
- A robot that only pushes it all the time spoils its match ([#65](https://github.com/AvazAsgarov/habitat-rebuilder-sim/issues/65)). It loses points itself, too: it ended lower than the bot in 28 of 36 matches. This is what the Champion bot gets, as an average of 6 matches with the lowest and the highest, measured on commit d5e6d0b:

  | Champion bot | Class Bot Plus | Tree Lifter | Roller Tube |
  |---|---|---|---|
  | Alone on the field | 583 (560 to 600) | 1055 (880 to 1120) | 908 (740 to 990) |
  | A robot pushes it all the time | -230 (-1240 to 360) | -115 (-750 to 550) | -93 (-180 to 80) |
  | A robot rams it again and again | -703 (-1270 to -200) | -290 (-810 to 100) | -315 (-1510 to 190) |

  Six matches are few, and they differ a lot. But since foam gives way, the same bot does worse in 21 of these 36 matches and better in 14. Two tests in `src/control/bot/foes.test.ts` ask for more and are marked as expected to fail: they turn red as soon as the bot can do it.
- It pushes back only when the other robot started it. Even so it got 15 penalties for hits in these 36 matches. In 54 matches against a bot that plays its own match it got one.
- The robots that push and ram in these matches drive without our help programs, and they never let go. In 11 of the 36 matches such a robot fell over. In those that we replayed it had climbed up on the bot. The bot itself did not fall.
- Between a wall and another robot it turns round with short moves. In about half of the tight places there is no way out without a touch. Then it waits, at worst for two minutes, or asks for a rescue, at most once a minute.
- A robot that rams it at the start can shove four pieces onto its side before it has moved. That costs it 300 points. It could avoid this: we replayed the first 8 seconds of 90 matches with 60 different drives, and in every match at least three quarters of them avoided the 300. The surest is to drive straight on to its own containers. Then the Champion bot played on up to 60 seconds. In every match at least one of the 60 drives ended above 0, but against a robot that pushes only about every fourth one did. The bot cannot tell the good drives from the bad ones yet.

**In the measurements**

- The automatic driver still spoils a match now and then. It crosses the bumper at full pace, also with a whole tree in the claw. In 3 of 16 matches of the learner with Tree Lifter the cone fell off there. A careful student slows down.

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

1. **Play** a whole match in Chrome with every robot on the final build, and look at the pieces under the robot from close by.
2. **Hang the whole films on the release.** They are made ([how](design/films.md)), and the site takes them from the release by itself ([#66](https://github.com/AvazAsgarov/habitat-rebuilder-sim/issues/66)). Nobody could try that with a real release yet: click the trailer in the README afterwards.
3. **Release:** version 0.3.0 in `package.json`, date in the changelog, `integrate/v0.3` into `v0.3`, then into `main` (pull request 28), release notes, public page. Open the draft pull request from `v0.4` first.

## Next: phase 4, the training ground

Short drills with stars, and a picture that shows the dents in the foam. On the branch `v0.4-drills` two drills run from start to result with all three robots: precise placing and the ramp run. Missing before a release: the lines and rulers on the field ([#14](https://github.com/AvazAsgarov/habitat-rebuilder-sim/issues/14)), the task on the match display, saving the best run ([#11](https://github.com/AvazAsgarov/habitat-rebuilder-sim/issues/11)), nursery rush and the learning path. The plan on that branch has the details.

On `v0.5-referee-memory` the referee can be saved and loaded in the middle of a match, also while two robots touch. Going back in a match (phase 5) needs that. [The plans](plans) say what was decided for every phase and how it is tested.
