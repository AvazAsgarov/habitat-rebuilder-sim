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
| Tournament | Five matches against five teams that get stronger, and one table. The browser keeps it after every match, and two tabs count nothing twice. The results of the other teams come from [matches that our bots really played](design/simulator-design.md#tournament) |
| Learning path | Thirteen steps from the way over the bumper to a win against Champion and a whole tournament. Whatever a match shows counts, whichever mode it was. The home screen starts the next step, and the result says when one is done |
| Breakdowns | A setting, off at first. A hard crash breaks a chain or the hand of either robot, a rescue repairs it. Whole matches of the automatic drivers and every way over the bumper stay without a warning |
| Sound | Motors, wheels, foam, hits, claw and signals, made in the page from what the picture shows. Two players hear their robots side by side, and spectators murmur when two robots play. A setting with three steps and off, and the key `M`. [How it works](design/simulator-design.md#sound) |
| For everybody | Three sizes of text, high contrast in Windows, all pages without a mouse, points and time for a screen reader. [How it works](design/simulator-design.md#for-everybody) |
| Cameras | Four, with a calm walk from one to the next, and a free one in your hand. Two players have a half each. From the driver's place a small picture shows the hand at the container |
| Speed | 60 pictures per second for every robot, in a full match and in a replay with the close-up camera. Measured on an Intel Core Ultra 7 laptop with integrated graphics, at 1920 x 1080 and high quality. The graphics chip needs 8 to 9 ms for a picture, and 16.7 ms are allowed. Two halves run at 60 as well, on every quality level ([measured](design/physics-notes.md#drawing)) |

## Known gaps

**In the physics**

- Friction and foam are estimates. They need a measurement with real pieces on a real mat.
- The chains hang lower than the bumper is high, and the simulator lets them pass through it. [A real robot needs a guard there](robots/robots.md#the-shared-chassis).
- The current of the motors is computed, but the fuse never blows and the battery never gets weak.
- When Roller Tube comes down on a block that lies 2 cm beside its middle, it can push itself away. Seen in 1 of 110 tries.
- With three to five loose pieces at the foot of the bumper, a robot sometimes hangs on them for a second or more: Tree Lifter in 11 of 208 tries, Class Bot Plus in 13, Roller Tube in 16.
- Three or four fallen cones under the frame can carry the whole robot. Then no wheel has grip, and only a rescue helps. A real team would have to lift it too. [Why](design/physics-notes.md#what-a-fallen-cone-does-to-a-robot).
- Standing cones brake a robot too much when many of them stand close together ([#20](https://github.com/AvazAsgarov/habitat-rebuilder-sim/issues/20)). Twelve cones in one block stop every robot at a fifth of the motor power, and two of the three at half power. Real ones would brake with about 0.35 N, here the robot feels about 20 N. One to three cones take 2 to 12 % of the speed.
- With breakdowns on, the limits for a warning and for harm are estimates. Nobody has crashed a real robot from this kit to measure them ([why these numbers](design/physics-notes.md#what-a-hard-hit-breaks)).
- The bars of a lift give back more energy than a wall puts into them ([#113](https://github.com/AvazAsgarov/habitat-rebuilder-sim/issues/113)). Tree Lifter and Roller Tube bounced at a wall because of it. Now the driver program stops that, but the bars are still wrong.
- Very rarely a wall or a container throws a robot away that presses its full hand against it and moves its arm. We tried it on purpose: Roller Tube 2 of 1,212 times, Tree Lifter 4 of 1,708 times, Class Bot Plus 1 of 868 times. One of them left the field. The bars of the lift probably have a part in it ([#113](https://github.com/AvazAsgarov/habitat-rebuilder-sim/issues/113)).
- A robot that comes very slanted can still get stuck between the bumper and the side wall. With modelled players who steer late and sometimes the wrong way, that was 0 of 288 tries at calm and normal pace, 6 of 144 at full pace and 19 of 432 in slow mode. A player at full pace who holds `W` and never steers got stuck in 6 of 24 tries with Class Bot Plus.

**In the rules**

- A push through one piece between two robots is seen. A push through two pieces in a row is not, so the pusher pays nothing. The pushed robot pays nothing either.
- The robot that did not start a meeting may push itself free. The referee cannot see when it is free, so it may push too far until the two were apart for half a second.

**In the drills**

- A lucky try can earn three stars in Precision. The learner got them in 20 of 288 runs with Tree Lifter and Roller Tube, and in 9 of 144 with Class Bot Plus. In the other two drills it never did.
- A driver who aims exactly and lets go at the moment the display says it earned two or three stars in Precision in 17 of 18 tries, over all robots, speeds and both sides. Once, with Roller Tube at Full, it missed the second star by a tenth of a millimetre. The tests check this at Calm only.
- The stars come from automatic drivers, and no real beginner has tried them yet. A modelled beginner earns the first star of the ramp run at Calm and Normal, whichever way it turns. At Full it turns too far with every tap and can need 20 seconds, so there it gets the star only when it comes home backwards.
- Behind the bumper of the ramp run there is room for a turn on the spot, not for a curve. A modelled driver in a curve never came home at Normal or Full, and at Normal it could cross the border. The display asks for a turn on the spot, but only once the robot is behind the line.

**With two players**

- We checked the keys for two on the wiring of one laptop, worked out on paper. Nobody has tried them yet with four hands on a real keyboard. When both hold a curve and one of them also presses a key for a ready position, such a keyboard can lose it with either set of keys ([why keys get lost](design/simulator-design.md#two-people-one-keyboard)).

**In the tournament**

- The matches of the other teams are a trial: two for each pair of teams, played by a bot that still changes and before a fourth loose piece had a second to be picked up. They have to be measured again with the finished bot, with six for each pair.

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

- The automatic driver still spoils a match now and then. It crosses the bumper at full pace, also with a whole tree in the claw. In 3 of 16 matches of the learner with Tree Lifter the cone fell off there. A careful student slows down.

**On the screen**

- From the driver's place the robot hides the container in the large picture. The small picture beside it shows it, but it is a camera that no team has in a real match.
- The hall around the field is empty: no people, no tables, no other teams. Its final look belongs to phase 8.
- Very large text is twice the normal size only where the window has room for it: 1.7 times at 1366 x 641. Zooming in the browser makes the text less than twice as large, too, because it takes room away.
- Nobody who needs larger text, high contrast or a screen reader has tried the pages yet. We checked them with a script and with our own eyes.
- Holding the right Shift key for 8 seconds can open a Windows question about Filter Keys. The left one does not.

**In the sound**

- Nobody has compared it with a real robot from this kit. Which tones the gears make is worked out from their teeth, and some of these are guesses. How loud each part is against the others is a guess.
- Only the servos of the hand hum while they hold. The motor that holds up the arm or the lift is silent, and nobody has checked whether a real one is.

**On other computers**

- Tried in Chrome, Edge, Firefox and Safari's engine on GitHub's machines; on a real laptop so far only in Chrome on Windows. Nobody has tried a slower laptop yet.
- Safari deletes what a page has stored when you do not touch that page for seven days of browsing. Then your results are gone.
- Without a graphics card the picture is slow, and the match then runs in slow motion. The keys still react at once.
- Phones and tablets cannot play yet: there are no touch controls. They get a page that says so, with the film and a button that copies the link. When you press a key on a tablet with a keyboard, the game starts.

## Now: phase 6, two players

Two people play at one keyboard. That part is on the branch `v0.6` ([pull request 122](https://github.com/AvazAsgarov/habitat-rebuilder-sim/pull/122)), and a first review of it is being worked in. Still on branches of their own: [the bars of the lifts and the foam](https://github.com/AvazAsgarov/habitat-rebuilder-sim/pull/141), [a bot that keeps its head when it is pushed](https://github.com/AvazAsgarov/habitat-rebuilder-sim/pull/144), [the learning path and its advice](https://github.com/AvazAsgarov/habitat-rebuilder-sim/pull/143) and [a page for phones](https://github.com/AvazAsgarov/habitat-rebuilder-sim/pull/125). After them the robots, the drills and the bot are measured anew.

Phase 7 (think like a team) and phase 8 (tournament day) have begun on the branches `v0.7` and `v0.8`. [The plans](plans) say what is decided for every phase and how it is tested.
