# Status

Updated: 2026-12-27. Read this first; [AGENTS.md](../AGENTS.md) says how to work here.

- **Version 0.7** is released and on [the public page](https://avazasgarov.github.io/habitat-rebuilder-sim/).
- **Version 0.8** is built, on the branch `v0.8`. What it still waits for stands under [Before version 1.0](#before-version-10).
- **Version 1.0** has begun: simpler code, slow computers, new films, and documents that a stranger can follow.

[The plans](plans) say what was decided for each version, and [the milestones](https://github.com/AvazAsgarov/habitat-rebuilder-sim/milestones) have the open issues.

## What works

[README.md](../README.md#what-you-can-do) shows what a player can do. This table says how we know that it works.

| Part | How we know |
|---|---|
| Field and pieces | Tests hold the sizes against the official ones |
| Robots | The same tests for all three: over the bumper with a full load, fast turns with it, a whole tree in a container and a second one beside it |
| Referee | Every rule has a test that triggers it and one that comes close and does not. Reviewed four times by somebody who did not write it |
| Bot | Each of its three levels was [measured](robots/robots.md#the-bot) with every robot |
| Two players | A script played their match to its end |
| Replay, and five seconds back | Reviewed by somebody who did not build them. A test plays on from an earlier second and finds everything that a match forgot |
| Drills | An automatic driver [measured the stars](design/simulator-design.md#stars) with every robot at every speed. In the last 30 seconds it played every choice |
| Tournament | A bot in the seat of the player drove a whole day in a browser, five matches of three minutes, and we added its table up by hand. Scripts played more, alone and as a crew, most of the matches cut short. The results of the other teams come from [matches that our bots really played](design/simulator-design.md#tournament) |
| Be the referee | Our own referee knows the right answer to every call. A script judged a match from the first call to the mark |
| Strategy lab | Plays whole matches with the real physics, and calls a plan better only when that is no luck |
| Rules page | Its numbers are those that the referee uses. A test holds each of its open questions against [our readings](competition/rule-interpretations.md) |
| Breakdowns | Off at first. Whole matches of the automatic drivers and every way over the bumper stay without a warning |
| Sound | Match after match leaves nothing behind in the memory |
| For everybody | A script goes through all pages with very large text, in a small window, without colours and with the keyboard alone |
| Speed | 60 pictures a second in matches, with two halves, and in replays, on an Intel Core Ultra 7 laptop with integrated graphics, at 1920 x 1080 and high quality. [All measurements](design/physics-notes.md#drawing) |
| Browsers | Chrome, Edge, Firefox and Safari's engine play a whole match on GitHub's machines before every release |

## Known gaps

### Before version 1.0

- The matches of the other teams in a tournament are a trial: two for each pair of teams, by a bot that has changed since. The finished bot has to play them again, six for each pair, and the matches to judge as well.
- A push through one piece between two robots is seen. A push through two pieces in a row is not, so the pusher pays nothing, and the pushed robot does not pay either. And when a robot shoves the other one through a piece, backs off and does it again within a second, that counts once.
- On a notebook that other programs keep busy, the strategy lab stuttered for the first ten seconds of a comparison.
- On a slow computer the field takes its time to appear behind the menu: about 5 seconds in Chrome with the processor slowed down six times. Meanwhile the menu can take up to half a second to answer a click.

### Limits that the page tells you

| Limit | Where you read it |
|---|---|
| Nobody is ever disqualified, because the referee cannot see what somebody wants | On the card of a second hit, and in the result |
| A piece in the hand costs 50 points at 0:00. The rules of 2027 do not say it, those of 2026 and 2023 did | Rules, "Not clear yet" |
| A robot that was pushed may push back until the two are apart. The referee cannot see when it is free | Rules, "Not clear yet" |
| The strategy lab knows three plans, and a bot drives them | On the page of the lab |
| With fewer than six matches a plan can be ahead by luck. A slow computer needs several rounds for them | On the page of the lab, with the button "More matches" |
| Two bots that break rules make clearer mistakes than people do | In the result of a judged match, when the window has room for it |
| In the last 30 seconds a choice is worth what an average driver gets from it. A better one can do more | In the result, below "All situations" |
| On a slow computer a match to judge has to wait in between | In the match: "One moment…" |
| On a slow computer, or without a graphics card, a match can run in slow motion. The clock slows down too, so nobody loses time. [What we measured](design/physics-notes.md#a-slow-computer) | In the match, and what to turn on |
| No team has the small picture of the claw in a real match | In the settings, at the camera "Driver" |
| Safari deletes your results when you do not open the page for seven days | Below the results |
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
- **A slower laptop,** and any browser but Chrome on Windows on a real one ([#16](https://github.com/AvazAsgarov/habitat-rebuilder-sim/issues/16)). So far we only [made ours four times as slow](design/physics-notes.md#a-slow-computer).

### In the physics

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
- The engine can still get a push wrong at the first touch of a piece ([#171](https://github.com/AvazAsgarov/habitat-rebuilder-sim/issues/171)). In version 0.5.0 that threw a robot away in 2 of 200 matches of 90 seconds with rough driving. Now [a net](design/physics-notes.md#when-the-engine-goes-wrong) stops it: no part of a robot gets faster than 5 m/s. The net was needed for one step in 2 of 600 such matches, and no robot was thrown away.
- When a robot is set down on stacks of three blocks, the blocks can sink into the mat for a moment, up to 1 cm. That happens about twice as often as in version 0.5.
- A robot that comes very slanted can still get stuck between the bumper and the side wall. With modelled players who steer late and sometimes the wrong way, that was 0 of 288 tries at calm and normal pace, 6 of 144 at full pace and 19 of 432 in slow mode. A player at full pace who holds `W` and never steers got stuck in 6 of 24 tries with Class Bot Plus.

### In the bot

- A robot that only pushes or rams it all the time spoils its match ([#65](https://github.com/AvazAsgarov/habitat-rebuilder-sim/issues/65)). It loses points itself, too: it ended lower than the bot in 134 of 144 matches. This is what the Champion bot gets, as an average of 24 matches with the lowest and the highest. The numbers are from version 0.6.0 and will be measured again for 0.8.0. [Alone on the field](robots/robots.md#the-bot) it does well.

  | Champion bot | Class Bot Plus | Tree Lifter | Roller Tube |
  |---|---|---|---|
  | A robot pushes it all the time | -140 (-1150 to 460) | -400 (-1200 to 600) | -277 (-950 to 510) |
  | A robot rams it again and again | -233 (-900 to 420) | -98 (-1170 to 510) | -269 (-1130 to 370) |

  In 97 of these 144 matches it ended below zero. The goal was to lose nothing on average, and it does not reach that. It is better than before: we let the bot of 0.5 play the same matches with the physics and the rules of 0.6. Pushed it got -441 points on average, the new one gets -272. Rammed it got -490, the new one gets -200.
- Alone on the field, Tree Lifter's Champion bot is weaker than the one of 0.5: 990 points, not 1093, in the same 24 matches. It mostly builds 7 trees, not 8. About 60 of these 103 points are the price of the [slow key at the bumper](design/simulator-design.md#the-bot). With the other two robots the difference is not bigger than chance.
- When it finds no way, it calls for a rescue after 15 seconds, and the rescue takes 5 more. So it can stand still for about 20 seconds. In the last 25 seconds of a match it does not call, because a rescue would cost more than it brings. A robot that is held there stays held until the end, together with the piece in its hand. In 16 of these 144 matches it stood for more than 20 seconds, at worst for 32 seconds.
- It pushes back only when the other robot started it. Even so it got 12 penalties for hits in these 144 matches.
- Two Champions can still touch each other while both drive. In 54 matches one of them got a penalty for a hit in 2, before 0.8.0 in 7.
- When another robot holds it at a wall, it may push itself free, but first it looks for a way out. In the match that we traced it stood still for 6 seconds because of that. We tried a bot that pushes at once. It got 63 ± 43 points less, so we took that out again. [The numbers](design/simulator-design.md#the-bot)
- A robot that rams it at the start can shove four pieces onto its side. That costs it 300 points. The bot looks at the other robot before it drives over the bumper, but it cannot always avoid this.
- When three pieces hang in its hand and another robot pushes it, a fourth one can ride along on its frame. That is a penalty for carrying too many.
- With another robot after it, the bot thinks harder, and that takes time from the physics. We timed 6 matches of 40 seconds on our notebook. In one of them, half a second of play once took 0.6 seconds. When we played this match again three times, the same moment took between 0.3 and 0.8 seconds. The match then runs a little slower for a moment, without a jump.
- The robots that push and ram in these matches drive without our help programs, and they never let go. Some of them climb up on the bot and fall over.
