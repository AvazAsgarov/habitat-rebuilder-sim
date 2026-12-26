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
| Be the referee | Ten matches between two bots that break rules on purpose. The student calls them, the scene of the replay answers, and the result says which rules were seen. The laptop of the row "Speed" shows it with 60 pictures per second at 1366 x 768, and computes a match about three times as fast as it is played. Not yet reviewed by someone who did not build it |
| The rules | One page with the tree and every penalty, drawn from the numbers that the referee uses, and eight questions that the official rules leave open. A penalty that rests on a decision of ours says so on its card. No beginner has read it yet |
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
- With three to five loose pieces at the foot of the bumper, a robot sometimes hangs on them for a second or more: Class Bot Plus in 26 of 592 tries, Roller Tube in 40, Tree Lifter in 33. The new bars and the lighter foam hardly changed that: version 0.5 has 36, 40 and 33 in the same tries. We found nothing in the model that is wrong there.
- Three or four fallen cones under the frame can carry the whole robot. Then no wheel has grip, and only a rescue helps. A real team would have to lift it too. [Why](design/physics-notes.md#what-a-fallen-cone-does-to-a-robot).
- A standing cone can fall under the frame and brake a robot for a moment, more than a real one would ([#20](https://github.com/AvazAsgarov/habitat-rebuilder-sim/issues/20)). Twelve cones in one block take 9 to 11 % of the speed at full power on average, and 45 % in the worst of 96 tries. In version 0.5 it was half on average.
- With breakdowns on, the limits for a warning and for harm are estimates. Nobody has crashed a real robot from this kit to measure them ([why these numbers](design/physics-notes.md#what-a-hard-hit-breaks)).
- Nobody has measured how far the bars of a real lift bend. [Our number](design/physics-notes.md#the-bars-of-a-lift) is an estimate for thin aluminium. The rotor inside the lift motor is missing in the simulator. On a real robot it makes the hand harder to push up or down.
- A robot that hits the bumper 15 degrees askew with a low hand can come back with up to 0.7 m/s: Roller Tube at 3 of 61 heights of its hand, Class Bot Plus at one. In version 0.5 Roller Tube came back with up to 0.5 m/s at these heights. [How we tried it](design/physics-notes.md#the-bars-of-a-lift).
- Very rarely a robot still jumps. In 200 matches of 90 seconds with rough driving that was one robot: when the other one drove into it, it was lifted and pushed 12 cm to the side within one step, leaned by 49 degrees and fell back on its wheels. The engine does that when it corrects positions, and we do not know why yet. In the same 200 matches of version 0.5.0 two robots were thrown away for good. The fault that did that can still happen at the first touch of a piece, so [a net](design/physics-notes.md#when-the-engine-goes-wrong) stops it: no part of a robot gets faster than 5 m/s. It was needed for one step in 2 of the 200 matches.
- When a robot is set down on stacks of three blocks, the blocks can sink into the mat for a moment, up to 1 cm. That happens about twice as often as in version 0.5.
- A robot that comes very slanted can still get stuck between the bumper and the side wall. With modelled players who steer late and sometimes the wrong way, that was 0 of 288 tries at calm and normal pace, 6 of 144 at full pace and 19 of 432 in slow mode. A player at full pace who holds `W` and never steers got stuck in 6 of 24 tries with Class Bot Plus.

**In the rules**

- A push through one piece between two robots is seen. A push through two pieces in a row is not, so the pusher pays nothing. The pushed robot pays nothing either. And when a robot shoves the other one through a piece, backs off and does it again within a second, that counts once.
- The simulator never disqualifies anybody, because it cannot see what somebody wants. From the second hit on it warns that a real referee might.
- What a robot still holds at 0:00 costs 50 points for each piece, unless it stands in the nursery. The rules of 2027 do not say it. We took it from the rules of 2026 and 2023 ([reading 13](competition/rule-interpretations.md)). Ask the organisers before you plan your last trip.
- The robot that did not start a meeting may push itself free. The referee cannot see when it is free, so it may push too far until the two were apart for half a second.
- Inside its own Starting Plot a team may turn its robot by hand at any time. Our free rescue there puts it upright and keeps its direction if there is room for that. You choose the direction only before a match.

**In the drills**

- A lucky try can earn three stars in Precision. The learner got them in 13 of 288 runs with Tree Lifter and Roller Tube, and in 4 of 144 with Class Bot Plus. In the other two drills it did so once in 864 runs.
- A driver who aims exactly and does what the display says never knocked a tree over in Precision. That was in 36 tries, over all robots, speeds and both sides. With Class Bot Plus and Tree Lifter it always earned two or three stars. With Roller Tube it got the second star in 5 of 12 tries only. When its tube opens, the foam falls 1 to 3 mm to one side, and that star asks for 31 mm of room. The exact driver that the stars are measured with misses it as well, in 5 of 12 runs. The tests check this at Calm only.
- The stars come from automatic drivers, and no real beginner has tried them yet. A modelled beginner earns the first star of the ramp run at Calm and Normal, whichever way it turns. At Full it turns too far with every tap and can need 20 seconds, so there it gets the star only when it comes home backwards.
- Behind the bumper of the ramp run there is room for a turn on the spot, not for a curve. A modelled driver in a curve never came home at Normal or Full, and at Normal it could cross the border. The display asks for a turn on the spot, but only once the robot is behind the line.

**In "Be the referee"**

- The mistakes of the bots are clear ones. A real match has more that is hard to see, and a real referee sees it from one side only.
- A careless bot finds the time for a mistake between two jobs. So there are breaks without anything to call, the longest one of 35 seconds. The key for faster makes them shorter.
- On a computer that needs longer than three minutes to compute a match, the picture has to wait in between.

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

**In the strategy lab**

- It knows three plans, and a bot drives them. Nobody can try a plan of their own there, and nobody has checked yet whether the best plan of the bot is also the best plan of a student.
- The page is sure only after six matches with each plan. Our quiet notebook had one after 42 seconds and three after 44. When other programs kept it busy, three took about two minutes. Whoever has a slow computer has to press "More matches", perhaps several times. We have not tried one.
- On a notebook that other programs keep busy, the page stuttered for the first ten seconds of a comparison, while nine matches began at once. After that, and on a quiet notebook all the time, it kept about 60 pictures a second.
- Only one match with each plan can be watched, and only until the next comparison begins.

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

- On a slow computer the field still takes its time to appear behind the menu: about 5 seconds in Chrome with the processor slowed down six times. Meanwhile the menu can take up to half a second to answer a click. On every computer the first 3D page after the browser was started holds the menu up once, for about a quarter of a second.
- Tried in Chrome, Edge, Firefox and Safari's engine on GitHub's machines; on a real laptop so far only in Chrome on Windows. Nobody has tried a slower laptop yet.
- Safari deletes what a page has stored when you do not touch that page for seven days of browsing. Then your results are gone.
- Without a graphics card the picture is slow, and the match then runs in slow motion. The keys still react at once.
- Phones and tablets cannot play yet: there are no touch controls. They get a page that says so, with the film and a button that copies the link. When you press a key on a tablet with a keyboard, the game starts.

## Now: phase 6, two players

Two people play at one keyboard. That part is on the branch `v0.6` ([pull request 122](https://github.com/AvazAsgarov/habitat-rebuilder-sim/pull/122)), and a first review of it is being worked in. Still on branches of their own: [the bars of the lifts and the foam](https://github.com/AvazAsgarov/habitat-rebuilder-sim/pull/141), [a bot that keeps its head when it is pushed](https://github.com/AvazAsgarov/habitat-rebuilder-sim/pull/144), [the learning path and its advice](https://github.com/AvazAsgarov/habitat-rebuilder-sim/pull/143) and [a page for phones](https://github.com/AvazAsgarov/habitat-rebuilder-sim/pull/125). After them the robots, the drills and the bot are measured anew.

Phase 7 (think like a team) and phase 8 (tournament day) have begun on the branches `v0.7` and `v0.8`. [The plans](plans) say what is decided for every phase and how it is tested.
