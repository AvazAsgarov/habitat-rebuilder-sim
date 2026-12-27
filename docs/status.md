# Status

Updated: 2026-12-27. Read this first; [AGENTS.md](../AGENTS.md) says how to work here.

- **Version 0.8** is released and on [the public page](https://avazasgarov.github.io/habitat-rebuilder-sim/).
- **Version 1.0** has begun, on the branch `v1.0`: simpler code, slow computers, new films, and documents that a stranger can follow. What it still waits for stands under [Before version 1.0](#before-version-10).

[The plans](plans) say what was decided for each version, and [the milestones](https://github.com/AvazAsgarov/habitat-rebuilder-sim/milestones) have the open issues.

## What works

[README.md](../README.md#what-you-can-do) shows what a player can do. This table says how we know that it works, with a link to the test, the table or the run.

| Part | How we know |
|---|---|
| Field and pieces | [One test](../tests/official-sizes.test.ts) holds every size, weight and friction in the code against [the materials](competition/materials.md) and [the field](competition/field.md), where each has its source. [Another](../tests/built-sizes.test.ts) measures what the engine built for a real match |
| Robots | The same tests for all three: [over the bumper](../src/sim/bumper.test.ts) with a full load, [fast turns](../src/sim/load.test.ts) with it, and [a whole tree](../src/sim/tree.test.ts) with a second one beside it |
| Referee | Every rule has a test that triggers it and one that comes close and does not: [during play](../src/rules/play-penalties.test.ts), [hits](../src/rules/hit.test.ts), [at the end](../src/rules/final-penalties.test.ts) |
| Bot | Each of its three levels played whole matches with every robot. [The table](robots/robots.md#the-bot) |
| Two players | [A test](../src/modes/two-people.test.ts) of the match and [one of the page](../tests/e2e/two-players.spec.ts). A script played a whole match of two friends, and as a crew ([#122](https://github.com/AvazAsgarov/habitat-rebuilder-sim/pull/122)) |
| Replay, and five seconds back | [A test](../src/modes/rewind.test.ts) goes back, plays on, and finds everything that a match forgot. [Another one](../tests/e2e/replay.spec.ts) uses the replay in a browser |
| The first three steps | [A test](../src/app/first-steps.test.ts) plays them with every robot. Its driver knows only what the display says, crosses empty once, misses once and loses a piece, and still gets to the first tree |
| Drills | An automatic driver [measured the stars](design/simulator-design.md#stars) with every robot at every speed: [the numbers](../src/modes/measured-drills.json). In the last 30 seconds it played every choice |
| Tournament | A bot in the seat of the player drove a whole day in a browser, and we added its table up by hand ([#216](https://github.com/AvazAsgarov/habitat-rebuilder-sim/pull/216), with the five results). The results of the other teams come from [216 matches that our bots really played](design/simulator-design.md#tournament) |
| Be the referee | [A script](../tests/e2e/judge.spec.ts) judges a match from the first call to the mark. Two whole matches were judged beside a list of the true mistakes, and the marks were right ([#216](https://github.com/AvazAsgarov/habitat-rebuilder-sim/pull/216)) |
| Strategy lab | It plays whole matches with the real physics: [the same plan on the same field ends the same](../src/modes/lab/run-plan.test.ts). It calls a plan better [only when that is no luck](../src/modes/lab/verdict.test.ts) |
| Rules page | Its prices are [those of our rules](../tests/penalties.test.ts), and each of its open questions is held against [our readings](competition/rule-interpretations.md) by [a test](../tests/readings.test.ts) |
| Breakdowns | Off at first. [The automatic driver](../src/modes/breakdowns-expert.test.ts) plays whole matches without a warning. [How hard each hit was](design/physics-notes.md#what-a-robot-feels-in-a-crash) |
| Sound | [A test](../tests/e2e/sound.spec.ts) plays match after match: what sounded once is thrown away |
| For everybody | [A script](../tests/e2e/access.spec.ts) goes through all pages with very large text, in a small window, without colours and with the keyboard alone |
| Speed | 60 pictures a second in matches, with two halves, and in replays, on an Intel Core Ultra 7 laptop with integrated graphics, at 1920 x 1080 and high quality. [All measurements](design/physics-notes.md#the-speed-of-the-picture) |
| Browsers | Chrome, Edge, Firefox and Safari's engine played a whole match to its end on GitHub's machines: [the run of version 0.8](https://github.com/AvazAsgarov/habitat-rebuilder-sim/actions/runs/52062997652) |

**Who has reviewed it?** No other person yet. Separate AI sessions, which had not written the part, looked for faults in it. What they found is repaired or stands under the [known gaps](#known-gaps). The largest faults were these:

| Part | What was wrong | Repaired in |
|---|---|---|
| Referee | One mistake cost three times. A robot could push the other one without paying. Only some of the rams cost anything | [#21](https://github.com/AvazAsgarov/habitat-rebuilder-sim/pull/21), [#32](https://github.com/AvazAsgarov/habitat-rebuilder-sim/pull/32), [#162](https://github.com/AvazAsgarov/habitat-rebuilder-sim/pull/162) |
| Replay | A scene stopped before its last penalty, and the numbers on the counted pieces covered each other | [#101](https://github.com/AvazAsgarov/habitat-rebuilder-sim/pull/101), [#107](https://github.com/AvazAsgarov/habitat-rebuilder-sim/pull/107), [#111](https://github.com/AvazAsgarov/habitat-rebuilder-sim/pull/111) |
| Drills and path | The course of the ramp run led beginners over the border. The first step told somebody who had done it right that it was wrong | [#89](https://github.com/AvazAsgarov/habitat-rebuilder-sim/pull/89), [#91](https://github.com/AvazAsgarov/habitat-rebuilder-sim/pull/91), [#105](https://github.com/AvazAsgarov/habitat-rebuilder-sim/pull/105), [#108](https://github.com/AvazAsgarov/habitat-rebuilder-sim/pull/108) |
| Two players | A claw could press a button of the keyboard check | [#152](https://github.com/AvazAsgarov/habitat-rebuilder-sim/pull/152) |
| Last 30 seconds | A piece on the other side was the cheapest way out | [#203](https://github.com/AvazAsgarov/habitat-rebuilder-sim/pull/203) |

What no person has tried yet stands [below](#not-tried-yet).

## Known gaps

### Before version 1.0

- With two players in a very low window, 900 x 360, the card of a second hit covers some of the keys below it. At 960 x 400 it does not.

### Limits that the page tells you

| Limit | Where you read it |
|---|---|
| Nobody is ever disqualified, because the referee cannot see what somebody wants | On the card of a second hit, and in the result |
| A piece in the hand costs 50 points at 0:00. The rules of 2027 do not say it, those of 2026 and 2023 did | Rules, "Not clear yet" |
| A robot that was pushed may push back until the two are apart. The referee cannot see when it is free | Rules, "Not clear yet" |
| The strategy lab knows three plans, and a bot drives them | On the page of the lab |
| With fewer than six matches a plan can be ahead by luck. A slow computer needs several rounds for them | On the page of the lab, with the button "More matches" |
| When other programs keep the computer busy, the picture of the strategy lab can stop when a comparison begins: in 15 tries at worst for 5 seconds. [What we measured](design/physics-notes.md#a-slow-computer) | On the page of the lab, while the bot plays |
| Two bots that break rules make clearer mistakes than people do | In the result of a judged match, when the window has room for it |
| In the last 30 seconds a choice is worth what an average driver gets from it. A better one can do more | In the result, below "All situations" |
| On a slow computer a match to judge has to wait in between | In the match: "One moment…" |
| On a slow computer, or without a graphics card, a match can run in slow motion. The clock slows down too, so nobody loses time. [What we measured](design/physics-notes.md#a-slow-computer) | In the match, and what to turn on |
| On a slow computer the robot behind the menu comes later than the menu, and until then a click can be answered late. [What we measured](design/simulator-design.md#how-it-is-put-together) | Behind the menu: a still picture of the field, without a robot |
| No team has the small picture of the claw in a real match | In the settings, at the camera "Driver" |
| Safari deletes your results when you do not open the page for seven days | Below the results |
| With larger text, or in a very small window, a penalty card hides a part of the field for 4.5 seconds | In the settings, at "Text size" |
| Phones and tablets have no keys to drive with. With a keyboard they can play | On a page of their own |

### Needs a real robot or real pieces

- In Precision a lucky try can earn three stars. The learner got them in 4 of 144 runs with Class Bot Plus, in 17 with Tree Lifter and in 31 with Roller Tube. With Roller Tube it also got the second star in more than a third of its runs: the foam falls 1 to 3 mm to one side when the tube opens, and that decides more than the aim. Only real foam and a real tube can say whether it is so.
- Nobody has compared [the sound](design/simulator-design.md#sound) with a real robot. How loud each part is against the others is a guess, and so are some of the tones. The motor that holds up an arm or a lift is silent here. Perhaps a real one hums.

### Not tried yet

You can close one of these gaps. Try it, and [tell us](https://github.com/AvazAsgarov/habitat-rebuilder-sim/issues/new/choose) what happened.

- **A real beginner** on the drills, the learning path and the rules page. All stars come from automatic drivers.
- **Two people** on one keyboard. We worked out on paper [which keys get lost](design/simulator-design.md#two-people-one-keyboard), for the wiring of one laptop.
- **A whole tournament** by a person.
- **Larger text, high contrast or a screen reader,** by somebody who needs them.
- **A slower laptop,** and any browser but Chrome on Windows on a real one ([#16](https://github.com/AvazAsgarov/habitat-rebuilder-sim/issues/16)). So far we only [made ours slower](design/physics-notes.md#a-slow-computer). A laptop with an Intel N100 should play everything. One with two weak cores, such as a Celeron N4020, should play alone at its real speed, and against Champion in slow motion.

### In the physics

- Friction and foam are estimates. They need a measurement with real pieces on a real mat.
- The chains hang lower than the bumper is high, and the simulator lets them pass through it. [A real robot needs a guard there](robots/robots.md#the-shared-chassis), and the page of each robot says so.
- The current of the motors is computed, but the fuse never blows and the battery never gets weak. The page of each robot says that, too.
- With three to five loose pieces at the foot of the bumper, a robot sometimes hangs on them for a second or more: in 129 of 1,776 tries, 34 to 50 with each robot. We found nothing in the model that is wrong there.
- Three or four fallen cones under the frame can carry the whole robot. Then no wheel has grip, and only a rescue helps. A real team would have to lift it too. [Why](design/physics-notes.md#what-a-fallen-cone-does-to-a-robot).
- A standing cone can fall under the frame and brake a robot for a moment, more than a real one would ([#20](https://github.com/AvazAsgarov/habitat-rebuilder-sim/issues/20)). Twelve cones in one block take 4 to 5 % of the speed at full power on average, and 44 % in the worst of 288 tries. Five cones in a row once took 55 %.
- With breakdowns on, the limits for a warning and for harm are estimates. Nobody has crashed a real robot from this kit to measure them ([why these numbers](design/physics-notes.md#what-a-hard-hit-breaks)).
- Nobody has measured how far the bars of a real lift bend. [Our number](design/physics-notes.md#the-bars-of-a-lift) is an estimate for thin aluminium. The rotor inside the lift motor is missing in the simulator. On a real robot it makes the hand harder to push up or down.
- A robot that hits the bumper 15 degrees askew with a low hand can come back with up to 0.7 m/s: Roller Tube at 3 of 61 heights of its hand, Class Bot Plus at one. [How we tried it](design/physics-notes.md#a-crash-with-a-lift).
- The engine can still get a push wrong at the first touch of a piece ([#171](https://github.com/AvazAsgarov/habitat-rebuilder-sim/issues/171)). [A net](design/physics-notes.md#when-the-engine-goes-wrong) stops it: no part of a robot gets faster than 5 m/s. The net was needed for one step in 2 of 600 matches with rough driving. Each time a hand jumped up from a block, and the frame of the robot did not. We know the cause, but our first repair did not work.
- A robot that comes very slanted can still get stuck between the bumper and the side wall. With modelled players who steer late and sometimes the wrong way, that was 0 of 288 tries at calm and normal pace, 6 of 144 at full pace and 19 of 432 in slow mode. A player at full pace who holds `W` and never steers got stuck in 6 of 24 tries with Class Bot Plus.

### In the bot

- A robot that pushes or rams it all the time spoils its match ([#65](https://github.com/AvazAsgarov/habitat-rebuilder-sim/issues/65)). Both lose points: the other robot ended lower than the bot in 136 of 144 matches. The penalty cards and the result tell the player so. This is what the Champion bot gets, as an average of 24 matches with the lowest and the highest, measured for 0.8.0. [Alone on the field](robots/robots.md#the-bot) it does well.

  | Champion bot | Class Bot Plus | Tree Lifter | Roller Tube |
  |---|---|---|---|
  | A robot pushes it all the time | -177 (-1450 to 380) | -245 (-1050 to 790) | -277 (-1140 to 650) |
  | A robot rams it again and again | -96 (-1220 to 510) | -120 (-920 to 640) | -107 (-910 to 650) |

  In 85 of these 144 matches it ended below zero. The goal was to lose nothing on average, and it does not reach that. A robot that rams it at the start can shove four pieces onto its side, and that costs 300 points. A fourth piece can also ride along on its frame. The robots that push and ram here drive without our help programs, and they never let go.
- It can stand still for about 20 seconds when it finds no way: it calls for a rescue after 15 seconds, and the rescue takes 5 more. In the last 25 seconds it does not call, because a rescue would cost more than it brings. In 10 of these 144 matches it stood for more than 20 seconds, at worst for 35 seconds. When another robot holds it at a wall, it may push itself free, but it [looks for a way out first](design/simulator-design.md#the-bot), once for 6 seconds. When the other robot stops for good beside it, even a rescue may not help, because the team can put it down on the same spot. After 5 seconds the display says why it stands.
- It pushes back only when the other robot started it. Even so it got 15 penalties for hits in these 144 matches. Two Champions can also touch each other while both drive: in 54 matches one of them got a penalty for a hit in 2. The display names every hit.
- With another robot after it, the bot thinks harder, and a slow computer may not keep up for a moment. With version 0.6.0 on our notebook, half a second of play once took up to 0.8 seconds, in one of 6 matches. The match then runs a little slower, without a jump, and the display says so.
