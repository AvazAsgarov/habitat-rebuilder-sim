# Status

Updated: 2026-12-27. Read this first; [AGENTS.md](../AGENTS.md) says how to work here.

**Phase 6 (v0.6, two players) is released** and on [the public page](https://avazasgarov.github.io/habitat-rebuilder-sim/). Phase 7, think like a team, and phase 8, tournament day, are built and come together on the branches `v0.7` and `v0.8`. [The milestones](https://github.com/AvazAsgarov/habitat-rebuilder-sim/milestones) show the open issues of every phase.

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
| How the robot drives | Three speeds. The robot keeps its speed on the bumper, turns square to it by itself at calm and normal speed, and a hint helps when it does not get across. Three more help a robot that hangs on a fallen cone, that other pieces hold, or that has fallen over. [Reasons and numbers](design/physics-notes.md#how-the-robot-follows-the-keys) |
| Drills: Precision, Ramp run, Nursery rush | Each shows one number, one to three stars for every robot, and your best run. In the ramp run that run drives along as a robot of glass, and every run begins with the full load in the claw |
| Drill: Last 30 seconds | Eight prepared situations and new ones from a seed. The result shows what every choice brings with this robot, and why the best one is the best |
| Tournament | Five matches against five teams that get stronger, and one table. The browser keeps it after every match, and two tabs count nothing twice. The results of the other teams come from [matches that our bots really played](design/simulator-design.md#tournament). A script played two tournaments to their end in a browser, alone and as a crew, most of the matches cut short. No person has done it yet |
| Be the referee | Ten matches between two bots that break rules on purpose. The student calls them, the scene of the replay answers, and the result says which rules were seen. The laptop of the row "Speed" shows it with 60 pictures per second at 1366 x 768, and computes a match about three times as fast as it is played. Not yet reviewed by someone who did not build it |
| The rules | One page with the tree and every penalty, drawn from the numbers that the referee uses, and eight questions that the official rules leave open. A penalty that rests on a decision of ours says so on its card. No beginner has read it yet |
| Learning path | Fourteen steps from the way over the bumper to a win against Champion and a whole tournament. Whatever a match shows counts, whichever mode it was. The home screen starts the next step, and the result says when one is done |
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
- What a robot still holds at 0:00 costs 50 points for each piece, unless it stands in the nursery. The rules of 2027 do not say it. We took it from the rules of 2026 and 2023 ([reading 13](competition/rule-interpretations.md)). Ask the organisers before you plan your last trip.
- The robot that did not start a meeting may push itself free. The referee cannot see when it is free, so it may push too far until the two were apart for half a second.
- Inside its own Starting Plot a team may turn its robot by hand at any time. Our free rescue there puts it upright and keeps its direction if there is room for that. You choose the direction only before a match.

**In the drills**

- A lucky try can earn three stars in Precision. The learner got them in 4 of 144 runs with Class Bot Plus, in 17 with Tree Lifter and in 31 with Roller Tube. With Roller Tube it also got the second star in more than a third of its runs. The foam falls 1 to 3 mm to one side when the tube opens, and that decides more than the aim. In the other two drills the learner never got three stars in 864 runs.
- In the ramp run luck helps with Tree Lifter. It carries a whole tree, and at Normal and Full our driver holds the slow key over the bumper. So the stars there are easier than at Calm. Whoever does not hold the key lost a piece in 22 of 96 runs. In all the others the time was good enough for three stars.
- A driver who aims exactly and does what the display says never knocked a tree over in Precision. That was in 36 tries, over all robots, speeds and both sides. With Class Bot Plus and Tree Lifter it always earned two or three stars. With Roller Tube it got at least two stars in 10 of 12 tries and one star in the other two. The tests check this at Calm only.
- The stars come from automatic drivers, and no real beginner has tried them yet. A modelled beginner earns the first star of the ramp run with every robot at every speed, whichever way it turns.
- Behind the bumper of the ramp run there is room for a turn on the spot, not for a curve. A modelled driver in a curve never came home at Normal or Full, and at Normal it could cross the border. The display asks for a turn on the spot, but only once the robot is behind the line.
- In the last 30 seconds a choice is worth what the learner reaches in three of four runs. A student who drives better can do more than one thing, and the list does not say what that would bring.

**In "Be the referee"**

- The mistakes of the bots are clear ones. A real match has more that is hard to see, and a real referee sees it from one side only.
- A careless bot finds the time for a mistake between two jobs. So there are breaks without anything to call, the longest one of 42 seconds. The key for faster makes them shorter.
- On a computer that needs longer than three minutes to compute a match, the picture has to wait in between.

**With two players**

- We checked the keys for two on the wiring of one laptop, worked out on paper. Nobody has tried them yet with four hands on a real keyboard. When both hold a curve and one of them also presses a key for a ready position, such a keyboard can lose it with either set of keys ([why keys get lost](design/simulator-design.md#two-people-one-keyboard)).

**In the tournament**

- The matches of the other teams are a trial: two for each pair of teams, played by a bot that still changes and before a fourth loose piece had a second to be picked up. They have to be measured again with the finished bot, with six for each pair.

**In the bot**

- A robot that only pushes or rams it all the time spoils its match ([#65](https://github.com/AvazAsgarov/habitat-rebuilder-sim/issues/65)). It loses points itself, too: it ended lower than the bot in 134 of 144 matches. This is what the Champion bot gets, as an average of 24 matches with the lowest and the highest:

  | Champion bot | Class Bot Plus | Tree Lifter | Roller Tube |
  |---|---|---|---|
  | Alone on the field | 559 (420 to 570) | 990 (790 to 1120) | 850 (580 to 980) |
  | A robot pushes it all the time | -140 (-1150 to 460) | -400 (-1200 to 600) | -277 (-950 to 510) |
  | A robot rams it again and again | -233 (-900 to 420) | -98 (-1170 to 510) | -269 (-1130 to 370) |

  In 97 of these 144 matches it ended below zero. The goal was to lose nothing on average, and it does not reach that. It is better than before: we let the bot of 0.5 play the same matches with the physics and the rules of 0.6. Pushed it got -441 points on average, the new one gets -272. Rammed it got -490, the new one gets -200.
- Alone on the field, Tree Lifter's Champion bot is weaker than the one of 0.5: 990 points, not 1093, in the same 24 matches. It mostly builds 7 trees, not 8. About 60 of these 103 points are the price of the [slow key at the bumper](design/simulator-design.md#the-bot). With the other two robots the difference is not bigger than chance.
- When it finds no way, it calls for a rescue after 15 seconds, and the rescue takes 5 more. So it can stand still for about 20 seconds. In the last 25 seconds of a match it does not call, because a rescue would cost more than it brings. A robot that is held there stays held until the end, together with the piece in its hand. In 16 of these 144 matches it stood for more than 20 seconds, at worst for 32 seconds.
- It pushes back only when the other robot started it. Even so it got 12 penalties for hits in these 144 matches.
- Sometimes it hits a robot that plays its own match. Against a second Champion it got a penalty for a hit in 7 of 54 matches. The bot of 0.5 got one in 2 of the same 54, with the same referee. In the match that we traced it drove into a robot that stood still. It let go of the key where its speed asked for it, but it was still getting faster and rolled farther than it expected.
- A robot that rams it at the start can shove four pieces onto its side. That costs it 300 points. The bot looks at the other robot before it drives over the bumper, but it cannot always avoid this.
- When three pieces hang in its hand and another robot pushes it, a fourth one can ride along on its frame. That is a penalty for carrying too many.
- With another robot after it, the bot thinks harder, and that takes time from the physics. We timed 6 matches of 40 seconds on our notebook. In one of them, half a second of play once took 0.6 seconds. When we played this match again three times, the same moment took between 0.3 and 0.8 seconds. The match then runs a little slower for a moment, without a jump.
- The robots that push and ram in these matches drive without our help programs, and they never let go. Some of them climb up on the bot and fall over.

**In the strategy lab**

- It knows three plans, and a bot drives them. Nobody can try a plan of their own there, and nobody has checked yet whether the best plan of the bot is also the best plan of a student.
- The page is sure only after six matches with each plan. Our quiet notebook had one after 42 seconds and three after 44. When other programs kept it busy, three took about two minutes. Whoever has a slow computer has to press "More matches", perhaps several times. We have not tried one.
- On a notebook that other programs keep busy, the page stuttered for the first ten seconds of a comparison, while nine matches began at once. After that, and on a quiet notebook all the time, it kept about 60 pictures a second.
- Only one match with each plan can be watched, and only until the next comparison begins.

**In the measurements**

- The measured matches of the bot end two seconds after the clock. The app waits until everything lies still, for three seconds at most. We compared 67 endings: 2 gave other points, 50 each.
- The automatic driver still spoils a match now and then. The learner with Tree Lifter dropped pieces in 3 of 20 matches, although it holds the slow key over the bumper. In the match that we looked at closely it had gripped the lowest block askew, and that block slid out on the bumper.

**On the screen**

- From the driver's place the robot hides the container in the large picture. The small picture beside it shows it, but it is a camera that no team has in a real match.
- The people in the hall have no faces, and they do not walk.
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

## Now: phase 8, tournament day

Five matches against five teams with one table, sound, and a hall with people in it. The parts are built and come together on the branch `v0.8`, with everything of phase 7. What is missing is the last measurement: the finished bot has to play the matches of the other teams and the matches to judge once more. After that somebody who did not build it plays a whole tournament.

Phase 9 (version 1.0) has begun: simpler code, other browsers, slow computers, and pages that everybody can read and use. [The plans](plans) say what is decided for every phase and how it is tested.
