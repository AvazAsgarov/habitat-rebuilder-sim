# Status

Updated: 2026-12-26. Read this first; [AGENTS.md](../AGENTS.md) says how to work here.

**Phase 5 (v0.5, VAR) is released** and on [the public page](https://avazasgarov.github.io/habitat-rebuilder-sim/). Phase 6, two players, is being built on the branch `v0.6`. [The milestones](https://github.com/AvazAsgarov/habitat-rebuilder-sim/milestones) show the open issues of every phase.

## What works

| Part | State |
|---|---|
| Field, pieces, bumper, containers | Official sizes, checked by tests |
| Three robots: Class Bot Plus, Tree Lifter, Roller Tube | The same tests run for all of them: cross the bumper with a full load, turn fast with it, build a whole tree in a container and a second one beside it |
| Choosing a robot | A page for each robot with its catch, its keys and what a team has to program. Another one compares them with numbers an automatic driver measured |
| Referee | Every rule has a test that triggers it and one that comes close. It judges two robots and who started a meeting. Reviewed four times by someone who did not write it |
| Solo match, free practice | Complete, with countdown, pause, result and your best score for each robot |
| Full match against a bot | Three levels, any of the three robots, a result for both teams and your record against each level. After a defeat it says why the bot had more trees |
| Blue or red | One player can take either side in every mode |
| Two players on one keyboard | Against each other, with half of the picture each, or one robot together: one drives, the other one has the arm and the claw. A keyboard check before the first match. Played to the end by a script, not yet by two people |
| Replay, and five seconds back | Every penalty, finished tree, fallen tree and new leader of a match so far, with the rule, four speeds and single pictures. A close-up camera shows the spot where things touched. Going back works in free practice and in the solo match. Reviewed by someone who did not build it |
| How the robot drives | Three speeds. The robot keeps its speed on the bumper, turns square to it by itself at calm and normal speed, and a hint helps when it does not get across. Two more help a robot that hangs on a fallen cone or that other pieces hold. [Reasons and numbers](design/physics-notes.md#how-the-robot-follows-the-keys) |
| Drills: Precision, Ramp run, Nursery rush | Each shows one number, one to three stars for every robot, and your best run. In the ramp run that run drives along as a robot of glass |
| Learning path | Twelve steps from the way over the bumper to a win against Champion. Whatever a match shows counts, whichever mode it was. The home screen starts the next step, and the result says when one is done |
| Breakdowns | A setting, off at first. A hard crash breaks a chain or the hand of either robot, a rescue repairs it. Whole matches of the automatic drivers and every way over the bumper stay without a warning |
| Cameras | Four, with a calm walk from one to the next, and a free one in your hand. Two players have a half each. From the driver's place a small picture shows the hand at the container |
| Speed | 60 pictures per second for every robot, in a full match and in a replay with the close-up camera. Measured on an Intel Core Ultra 7 laptop with integrated graphics, at 1920 x 1080 and high quality. The graphics chip needs 8 to 9 ms for a picture, and 16.7 ms are allowed. Two halves run at 60 as well, on every quality level ([measured](design/physics-notes.md#drawing)) |

## Known gaps

**In the physics**

- Friction and foam are estimates. They need a measurement with real pieces on a real mat.
- The chains hang lower than the bumper is high, and the simulator lets them pass through it. [A real robot needs a guard there](robots/robots.md#the-shared-chassis).
- The current of the motors is computed, but the fuse never blows and the battery never gets weak.
- When Roller Tube comes down on a block that lies 2 cm beside its middle, it can push itself away. Seen in 1 of 110 tries.
- With three to five loose pieces at the foot of the bumper, a robot sometimes hangs on them for a second or more. The new bars and the lighter foam did not help: it is about as often as in version 0.5.0, in 129 of 1,776 tries against 109. For each robot that is 45 of 592 against 36 with Class Bot Plus, 34 against 33 with Tree Lifter, and 50 against 40 with Roller Tube. After five seconds 130 robots were still not over, and 140 in version 0.5.0. We found nothing in the model that is wrong there.
- Three or four fallen cones under the frame can carry the whole robot. Then no wheel has grip, and only a rescue helps. A real team would have to lift it too. [Why](design/physics-notes.md#what-a-fallen-cone-does-to-a-robot).
- A standing cone can fall under the frame and brake a robot for a moment, more than a real one would ([#20](https://github.com/AvazAsgarov/habitat-rebuilder-sim/issues/20)). Twelve cones in one block take 4 to 5 % of the speed at full power on average, and 44 % in the worst of 288 tries. In version 0.5.0 it was half on average. Five cones in a row once took 55 %.
- With breakdowns on, the limits for a warning and for harm are estimates. Nobody has crashed a real robot from this kit to measure them ([why these numbers](design/physics-notes.md#what-a-hard-hit-breaks)).
- Nobody has measured how far the bars of a real lift bend. [Our number](design/physics-notes.md#the-bars-of-a-lift) is an estimate for thin aluminium. The rotor inside the lift motor is missing in the simulator. On a real robot it makes the hand harder to push up or down.
- A robot that hits the bumper 15 degrees askew with a low hand can come back with up to 0.7 m/s: Roller Tube at 3 of 61 heights of its hand, Class Bot Plus at one. In version 0.5 Roller Tube came back with up to 0.5 m/s at these heights. [How we tried it](design/physics-notes.md#the-bars-of-a-lift).
- Very rarely a robot still jumps ([#170](https://github.com/AvazAsgarov/habitat-rebuilder-sim/issues/170)). That happened in 4 of 600 matches of 90 seconds with rough driving, each time with a Roller Tube on the field. Two robots touched, and within one step one of them moved by 4 to 13 cm and leaned by 19 to 49 degrees. Then it fell back on its wheels. The engine does that when it corrects positions, and we do not know why yet. No robot was thrown away in these 600 matches. Version 0.5.0 threw away two in 200 of them. The fault that did that can still happen at the first touch of a piece ([#171](https://github.com/AvazAsgarov/habitat-rebuilder-sim/issues/171)), so [a net](design/physics-notes.md#when-the-engine-goes-wrong) stops it: no part of a robot gets faster than 5 m/s. It was needed for one step in 5 of the 600 matches.
- When a robot is set down on stacks of three blocks, the blocks can sink into the mat for a moment, up to 1 cm. That happens about twice as often as in version 0.5.
- A robot that comes very slanted can still get stuck between the bumper and the side wall. With modelled players who steer late and sometimes the wrong way, that was 0 of 288 tries at calm and normal pace, 6 of 144 at full pace and 19 of 432 in slow mode. A player at full pace who holds `W` and never steers got stuck in 6 of 24 tries with Class Bot Plus.

**In the rules**

- A push through one piece between two robots is seen. A push through two pieces in a row is not, so the pusher pays nothing. The pushed robot pays nothing either. And when a robot shoves the other one through a piece, backs off and does it again within a second, that counts once.
- The simulator never disqualifies anybody, because it cannot see what somebody wants. From the second hit on it warns that a real referee might.
- A team may choose the way its robot looks at the start. Here it always looks the same way.
- What a robot still holds at 0:00 costs 50 points for each piece, unless it stands in the nursery. The rules of 2027 do not say it. We took it from the rules of 2026 and 2023 ([reading 13](competition/rule-interpretations.md)). Ask the organisers before you plan your last trip.
- The robot that did not start a meeting may push itself free. The referee cannot see when it is free, so it may push too far until the two were apart for half a second.

**In the drills**

- A lucky try can earn three stars in Precision. The learner got them in 4 of 144 runs with Class Bot Plus, in 17 with Tree Lifter and in 31 with Roller Tube. With Roller Tube it also got the second star in more than a third of its runs. The foam falls 1 to 3 mm to one side when the tube opens, and that decides more than the aim. In the other two drills the learner never got three stars in 864 runs.
- In the ramp run luck helps with Tree Lifter. It carries a whole tree, and at Normal and Full our driver holds the slow key over the bumper. So the stars there are easier than at Calm. Whoever does not hold the key lost a piece in 22 of 96 runs. In all the others the time was good enough for three stars.
- A driver who aims exactly and does what the display says never knocked a tree over in Precision. That was in 36 tries, over all robots, speeds and both sides. With Class Bot Plus and Tree Lifter it always earned two or three stars. With Roller Tube it got at least two stars in 10 of 12 tries and one star in the other two. The tests check this at Calm only.
- The stars come from automatic drivers, and no real beginner has tried them yet. A modelled beginner earns the first star of the ramp run at Calm and Normal, whichever way it turns. At Full it turns too far with every tap and can need 20 seconds, so there it gets the star only when it comes home backwards.
- Behind the bumper of the ramp run there is room for a turn on the spot, not for a curve. A modelled driver in a curve never came home at Normal or Full, and at Normal it could cross the border. The display asks for a turn on the spot, but only once the robot is behind the line.

**With two players**

- We checked the keys for two on the wiring of one laptop, worked out on paper. Nobody has tried them yet with four hands on a real keyboard. When both hold a curve and one of them also presses a key for a ready position, such a keyboard can lose it with either set of keys ([why keys get lost](design/simulator-design.md#two-people-one-keyboard)).

**In the bot**

- It cannot pick up a piece that has fallen over. On its own side such a piece costs points until the end.
- It does not see that a wall can keep its hand from a piece, and it may try the same piece again and again. The automatic driver of `npm run measure` had the same fault and does better now ([#67](https://github.com/AvazAsgarov/habitat-rebuilder-sim/issues/67)).
- A robot that only pushes it all the time spoils its match ([#65](https://github.com/AvazAsgarov/habitat-rebuilder-sim/issues/65)). It loses points itself, too: it ended lower than the bot in 29 of 36 matches. This is what the Champion bot gets, as an average of 6 matches with the lowest and the highest, measured on commit f2d6d99:

  | Champion bot | Class Bot Plus | Tree Lifter | Roller Tube |
  |---|---|---|---|
  | Alone on the field | 583 (560 to 600) | 1055 (880 to 1120) | 908 (740 to 990) |
  | A robot pushes it all the time | -230 (-1240 to 360) | -115 (-750 to 550) | -93 (-180 to 80) |
  | A robot rams it again and again | -653 (-1270 to -200) | -273 (-810 to 100) | -207 (-820 to 190) |

  Six matches are few, and they differ a lot. But since foam gives way, the same bot does worse in 21 of these 36 matches and better in 14. Two tests in `src/control/bot/foes.test.ts` ask for more and are marked as expected to fail: they turn red as soon as the bot can do it.
- It pushes back only when the other robot started it. Even so it got 16 penalties for hits in these 36 matches. In 54 matches against a bot that plays its own match it got one.
- The robots that push and ram in these matches drive without our help programs, and they never let go. In 11 of the 36 matches such a robot fell over. In those that we replayed it had climbed up on the bot. The bot itself did not fall.
- Between a wall and another robot it turns round with short moves. In about half of the tight places there is no way out without a touch. Then it waits, at worst for two minutes, or asks for a rescue, at most once a minute.
- A robot that rams it at the start can shove four pieces onto its side before it has moved. That costs it 300 points. It could avoid this: we replayed the first 8 seconds of 90 matches with 60 different drives, and in every match at least three quarters of them avoided the 300. The surest is to drive straight on to its own containers. Then the Champion bot played on up to 60 seconds. In every match at least one of the 60 drives ended above 0, but against a robot that pushes only about every fourth one did. The bot cannot tell the good drives from the bad ones yet.

**In the measurements**

- The automatic driver still spoils a match now and then. The learner with Tree Lifter dropped pieces in 3 of 20 matches, although it holds the slow key over the bumper. In the match that we looked at closely it had gripped the lowest block askew, and that block slid out on the bumper.

**On the screen**

- From the driver's place the robot hides the container in the large picture. The small picture beside it shows it, but it is a camera that no team has in a real match.
- The hall around the field is empty: no people, no tables, no other teams. Its final look belongs to phase 8.
- Holding the right Shift key for 8 seconds can open a Windows question about Filter Keys. The left one does not.

**On other computers**

- Tried in Chrome only. Firefox, Safari and slower laptops are untested.
- Without a graphics card the picture is slow, and the match then runs in slow motion. The keys still react at once.
- Phones and tablets cannot play yet: there are no touch controls. They get a page that says so, with the film and a button that copies the link. When you press a key on a tablet with a keyboard, the game starts.

## Now: phase 6, two players

Two people play at one keyboard. That part is on the branch `v0.6` ([pull request 122](https://github.com/AvazAsgarov/habitat-rebuilder-sim/pull/122)), and a first review of it is being worked in. Still on branches of their own: [the bars of the lifts and the foam](https://github.com/AvazAsgarov/habitat-rebuilder-sim/pull/141), [a bot that keeps its head when it is pushed](https://github.com/AvazAsgarov/habitat-rebuilder-sim/pull/144), [the learning path and its advice](https://github.com/AvazAsgarov/habitat-rebuilder-sim/pull/143) and [a page for phones](https://github.com/AvazAsgarov/habitat-rebuilder-sim/pull/125). After them the robots, the drills and the bot are measured anew.

Phase 7 (think like a team) and phase 8 (tournament day) have begun on the branches `v0.7` and `v0.8`. [The plans](plans) say what is decided for every phase and how it is tested.
