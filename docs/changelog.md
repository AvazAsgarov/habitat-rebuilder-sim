# Changelog

All notable changes, newest first. Versions follow [the phases](design/simulator-design.md#phases).

## 1.0.0 Everything we planned, 2026-12-27

No new mode. What was there is easier to begin, fairer and faster.

**Better**

- The first three steps of the learning path lead you by the hand. Each step first says what it wants, also where there is no countdown. Then it names one move at a time, with its keys: to the first piece over the bumper, to the first block in a container, and to the first tree. It looks at what stands in the container and what is in the hand, and it knows the building order of each robot.
- Whoever crosses the bumper with an empty hand reads what is missing: "Now with a piece."
- Precision marked two steps of the learning path, "Place a block" and "Finish a tree", as done for everybody who started it, also without a key press. Now only your own block and your own tree count there. What the path has already marked stays marked.
- A hand that closes on nothing says so: "Missed. Put the ring on the block." The display also says when the hand was still too high, and when a piece fell out of it.
- A piece that lies loose on your own side has a line of its own. It costs 50, and pieces near the wheels like to ride along over the bumper.
- A screen reader first hears what has just happened, such as points or what going back costs, and the next move after that. Before, the next move could push such news away.
- The last 30 seconds say what the task is: "Decide what brings most." Its result counts in one way. Before, the sentence below the points named prices, and the list gains.
- The nursery rush counts the same four steps on the board and in the result: "You had 2 of 4: the third piece was missing."
- Precision says where the smallest room is measured: "to a wall or the other tree".
- On your first visit, the first match begins one second sooner, and three seconds sooner on a slow line. What it needs is on its way while you read the menu.
- You see the field as soon as you see the menu. Until the 3D view is there, a still picture of it stands there, and nothing jumps when your robot appears.
- On a slow computer the menu answers a click much sooner while the field is still being built.
- The card of a penalty is low and wide now. You see more of the field below it, and it still says why you lost points.
- A loose piece counts in "Penalties" on the board of a match without an opponent, too. The board said "Penalties 0" while the score was at −50. In every match, the points that you earned minus the penalties are now the score.
- The result says what you earned and what you lost: "150 earned, 100 lost". When all your mistakes together cost as much as a tree, the advice is about the costliest one, not about the next tree.
- The yellow button on the home screen shows the `Enter` sign only while `Enter` really presses it.
- Robot, Keys, Results and Settings are in view in every window now. With "Two trees in one container" as the next step, windows such as 1366 x 641 or 1280 x 720 cut them off.
- On your first visit the title screen says what the game is about.
- Crossing the border has one name everywhere. The card says where it happened.
- The settings say what larger text costs: penalty cards cover more of the field.
- With large text or in a small window no card and no list lies on the hint or on the keys any more. The penalty list, with `L`, shows the last five penalties and counts the others.
- A cone that lies on the mat looks as if it lies. The dark spot below it was round, so it seemed to stand on its tip. Now the spot has the shape of what touches the floor: long below a lying cone, short below a block on its edge.
- A robot that races towards the driver stays in the picture. At Full speed it could sink behind the keys for a second.
- The line that says why a match is slow keeps its words while you read it.
- In the last 30 seconds, pieces that lie close together share one sign: "3 × −50". In a small window with large text their signs covered the pieces before, and one of them stood at a container.
- The strategy lab shows only scores that a match really had. Between two matches in the middle it counted halfway, and said "−15 points" with "−25" for penalties. Now the line and the row of each plan are one match, the one in the middle, and "Watch" opens this match.
- "Faster" in Be the referee is a switch now: `→` or a click turns it on, the next one off, and the button is yellow while it is on. Before, you had to hold the key, and nothing said so. It stays on after a call.
- After a break in Be the referee, the first `Space` stops the match on a slow computer, too. For up to two seconds the closed menu still took it.
- After the keyboard check, the first `Space` on the page for two says "Ready". After a click it opened the check again.
- Two players begin the same: both with the robot, the speed and the help that the first one plays with alone. Before, Blue could have Full speed and Red Calm, and nobody noticed. If you make a difference, the page says beside each name who has what, and the result names both speeds.
- A hand that lies against the bumper can also stop the robot from turning. The display now says so there too, and names the key that lifts the hand.
- Nobody gets three stars for luck any more. With Tree Lifter you got them in the ramp run when you ignored the advice to hold `Shift` over the bumper and the tree happened to stay. Now three stars take `Shift` only while the first wheels climb: 4.6 s at Normal and 4.0 s at Full. After a run the result says when to speed up again. The nursery rush with Tree Lifter also has harder stars at these two speeds. The stars that you have earned stay.
- The display says that a whole tree *can* fall out on the bumper. That is what happens: at Normal in one of four trips, at Full in one of six. The recipe of Tree Lifter no longer says that you never need `Shift` at Calm. There the tree fell in 6 of 96 trips. [All numbers](robots/robots.md#over-the-bumper-with-a-load).
- Whoever changes the robot speed in the middle of a drill gets each star at the speed where it is hardest. Before, a faster speed could bring an easier star.
- The page of each robot also says what a real robot needs and the simulator leaves out: a guard below the chains, a program that saves the fuse, and a full battery.
- The page of the project on GitHub loads less than 20 MB. It shows six loops, and still pictures where a loop said no more than they do.

**For contributors**

- The films know the hall, the referee's screen, the strategy lab and the table of a tournament, and they carry the sound of the simulator. [How they are made](design/films.md).
- GitHub looks for the matches that the films show: push a branch `films/<anything>`.
- All measuring tools have one start, `tools/measure/run.mjs`, and one way to share their work: `--part 2/6 --save part.json` plays a sixth, and `--join <folder>` puts all of them together. When a part is missing, that is an error.
- GitHub measures robots, drills, matches to judge and the tournament with one workflow, `measure-parts.yml`. The matches of the robots are new there: push a branch `measure-robots/<anything>`. No workflow for them names a robot or a drill any more, so none can be forgotten.
- `src/sim/frame.ts` says how the numbers of a picture lie. `src/robots/claw.ts` holds what two claws have in common. Each hint for a stuck robot has a file in `src/control/hints`.
- A name is public only when another file needs it. About 160 were public for nobody. A test names every new one.
- Gravity, the edges of the nursery and the teeth of the gears are written down once, in `src/spec`.
- `npm run measure` plays a drill with every way over the bumper where a robot asks for the slow key. The stars come from the best way on which no run failed. A test lists the two robots and speeds in Precision where a faster robot has an easier star.
- The bot takes its patience, its lanes and its distances from the automatic driver, and no longer from copies. The 120 steps of a second and the side of a team have one place each.
- Whoever changes a size in `src/spec` or in the tables of the documents now sees a red test. Before, five wrong sizes at once went unnoticed. A second test measures the bodies of a real match: field, bumper, containers, pieces and robots.
- You can play a new drill or a new robot before anybody has measured it. Before, the game stopped with an error, and so did the measuring itself. The place of the stars says "not measured yet".
- A test plays the first three steps with a driver who knows only what the display says ([`newcomer.ts`](../src/modes/testing/newcomer.ts)). It found places where the line led nowhere, for example back to a fallen cone again and again.
- A new robot passes the tests as soon as it is measured. Some of them had lists with our three robots. A new test says when an arm is too short to reach into a container.
- [The notes for contributors](../AGENTS.md#adding-things) say step by step how to add a drill and a robot and how the numbers come back from GitHub. We followed them once, from a fresh copy of the project to a measured drill and a measured robot.
- [The status page](status.md) has a link to a test, a table or a run for everything that it says works. It also says who has reviewed the project so far, and what they found.
- [The physics notes](design/physics-notes.md) begin with how the physics works today. How we found it out comes below. Every old plan says on top when it was finished, and what of it was not reached.
- A test works out whether the colours of the text stand out enough from what is behind them.
- Every question of the settings stands once, in `src/ui/logic/questions.ts`. The home screen and the pause menu ask it from there, so none of them can show an old answer.
- One thing has one name now. A `clip` is a piece of the recording and a `scene` what stands where. The levels of the bot are `SKILL_LEVELS`, how exactly the autopilot aims is its `Accuracy`, and the air beside a piece is the `gap`.
- An AI session that did not know the project followed the README and the notes in a fresh folder. It changed two sentences, added a situation and changed the price of a rule. The notes now have what it missed: [all steps of a rule change](competition/rules.md#when-a-rule-changes), where each kind of sentence stands, and how long a measurement takes.
- Whoever adds a situation no longer has to change three tests that counted them. Until it is measured, its tests name the command for it. The test of the penalties shows the row of the table that it cannot read.
- `npm run measure` says how far it is, such as "12 of 468".
- A test says when the reason of a penalty is too long for its card. With two players in a window of 960 x 400, 65 letters fit.

## 0.8.0 Tournament day, 2026-12-27

Five matches in a row, as on the day of the finals, in a hall that looks and sounds like it.

**New**

- Tournament: five matches against five other teams, and one table. The teams get stronger, and each has a robot and a way to play of its own. What they score against each other comes from 216 matches that our bots really played. One person can play it, or a crew of two on one robot.
- Between two matches you see the table, the robot of the next opponent and one thing to do better. Before the last match you also read who is within reach, above and below you. In the end you see how steady you were, and a button leads to the mode that helps you most.
- You can stop after any match and go on another day. A match that you leave begins again with other pieces, and the table says so.
- The learning path ends with a tournament, as its fourteenth step.
- Sound. Motors sing as fast as they turn and get louder when they work hard. You hear the claw, the bumper under your wheels, foam that falls, a wall and another robot, each as loud as it was hard. A servo that holds a piece hums.
- Short signals for the countdown, the last ten seconds, every placed piece, a finished tree, lost points, a penalty, a new leader and the end.
- Off, low, medium and high in the settings and in the pause menu. `M` switches the sound off and on, and in a match of two `Y`. Before your first click everything is silent, and also in a pause.
- Two players hear their robots side by side. Replays can be heard, too, and so can the match that you judge.
- A full hall when two robots play against each other: barriers, a referee, tables of other teams, a scoreboard, children on the floor in front, and people who murmur and lift their arms for a finished tree. A practice still has the hall to itself.
- Text size: normal, large or very large, in the settings and in the pause menu. The font size of your browser counts, too, and the signs over the field grow with it.

**Better**

- Every scene in a replay and after a judged match says in a word whose it is. Before, only its colour did.
- With little room, a match for two robots says in words below the scores how many trees and penalties both have. Before, that was left out.
- When one match does many steps of the path at once, the buttons of the result stay in view.
- Two players in a small window see the row that their keys change, and a window that is too narrow says what helps.
- With high contrast in Windows you see which answer is chosen, how long a bar is and which team is which.
- While you judge a match, the Tab key stays on the page.
- After a match of two friends your results say "Blue 230" and "Red 340".
- A screen reader hears your points and the last 30 seconds in a solo match, and how many pieces you carry.
- On a slow computer a match keeps up better with its clock. When it still runs in slow motion, the display says so. The clock slows down too, so you lose no time.
- After you leave the strategy lab, its memory is free again.
- When a chain is off, the display says which way the robot turns and which way to steer.
- The referee sees when a robot pushes the other one through several pieces in a row. A robot that drives back by 5 cm and pushes again pays again, also within a second.
- The bot no longer drives into a robot that stands still. It let go of the key too late, because a robot that is still getting faster rolls much farther. When two Champions play each other, a penalty for a hit is rare now: 2 in 54 matches, before 7.
- When the robot of the bot is stuck or has finished, the display says so. Before, it stood still without a word, as if the game had stopped.
- When your robot has fallen over, the display says so. It names the key for a rescue and what that costs. Before, it could say that something holds the robot.
- Robots no longer jump when they touch each other. In version 0.6.0 one did in 4 of 600 matches with rough driving.
- Be the referee: `C` follows one robot from near by. Before, it only moved the field aside.
- Be the referee: a mark belongs to the match that you judged. Nine of the ten matches are new, so a mark from version 0.7.0 counts for the first match only.
- Be the referee: when two robots drive into each other, the answer says that both teams pay.
- Be the referee: at the end you look into the containers from far above. So a gap between two trees or beside a wall is one in the picture, too.
- Be the referee: a mistake that lasted less than a second is "Hard to say". When two robots drive into each other and you call one of them, you have missed nothing.
- In a replay a piece that lies in the light no longer has dark streaks.
- The place where a limit matters now says it: what the last 30 seconds expect from you, how a real match is harder to judge, that no team has the small picture of the claw, and in Safari how long your results stay.

**For contributors**

- `src/modes/tournament` holds the teams and the table as pure functions. `npm run measure:tournament` plays the matches of the other teams. [How it works](design/simulator-design.md#tournament).
- `src/sound` is a new layer beside `src/render`. The page makes all sounds itself with the Web Audio API, without sound files and without packages. [How and why](design/simulator-design.md#sound).
- Style sheets ask for room with `@container page (width <= 71rem)` and not with a media query in pixels. [Why](design/simulator-design.md#for-everybody).
- Matches of a bot that nobody watches go through the same `Session` as those in the app. So all measured numbers have the same end: everything comes to rest first, for three seconds at most. The player for them is `src/modes/testing/play-bot.ts`.
- GitHub shares the tests out by the seconds they take, so every group needs about the same time. `tests/groups` does it, and `node tools/checks/times.ts <runs>` reads the seconds anew from finished checks.

## 0.7.0 Think like a team, 2026-12-27

Compare plans, decide in the last 30 seconds, and judge a match yourself.

**New**

- Last 30 seconds: a new drill about deciding. Half a minute is left, and one thing is worth the most. A loose piece, a missing cone, a claw that holds the wrong piece: signs over the field show what costs points now and what one more piece would earn. You decide, and you do it.
- The result shows every choice with its points for your robot, where you stand among them, and one sentence that says why the best one is the best. Sometimes that is to bring a piece back.
- Eight situations with up to three stars each. The next one is always the one where you have the fewest stars. After three stars in all of them you get new ones, as many as you like. "All situations" lets you choose.
- The learning path has a new step for it, after the first win against Rookie. What you have done stays done.
- Strategy lab: compare three plans. One tree after the other, all blocks first, or always the nearest piece? A bot plays whole matches with your robot and each plan, alone or against a rival, and you see the points grow.
- Move the slider to any second and see how many points each plan has there.
- The page says which plan earned the most, by how much and why. When it was only luck, it says that nobody can tell.
- Watch one match with each plan in the replay, from the moment you choose.
- Be the referee: two bots play and break the rules on purpose. `Space` stops the match, then you say who it was and which rule. You see at once whether you were right, with the scene from the replay. Hold `→`, and the quiet parts go by faster.
- When time is up, you judge the last picture: loose pieces, pieces still in a hand, trees at the wall, trees that touch.
- Ten matches. Together they have every kind of mistake. The result says which rules you saw and which you missed, and every scene can be watched again. The best mark of each match is kept. The small pictures of the rules have the colours of the team that you call.
- A page with all rules: the finished tree with its numbers, and every penalty with a small picture. The price says for what it counts: each piece, or each time. The page opens from Think on the home screen, from the pause and from every penalty card.
- "Not clear yet" is the second half of that page. The official rules leave eight questions open that change how you play, and there you see what we count. Is a tree worth 140 or 90? May a robot stack in the nursery? A penalty that rests on such a decision says "Rule not clear" on its card, also in the replay.
- Start direction: before a match you choose whether your robot looks at the containers or at the nursery. The official rules allow both, and toward the nursery you save the first turn. You find it in the settings. When you play against a friend, each of you chooses on the page for two. The bot and the drills start as always.

**Better**

- The page of each robot says in one line that a real robot is slower and that much of it is program. One click shows what your team has to write, and how to drive without that help.
- The home screen has three parts: Play, Train and Think. Each remembers what you chose there last. The comparison of the robots has its place under Think.
- You see it when a team touches its robot. Two hands in gloves come from above, hold it for the five seconds of a rescue and go away again. The sleeves have the colour of the team. They are there in every match, in the replay and in the matches that you judge.
- Be the referee: a rescue inside the own Starting Plot is no mistake. Whoever calls it now reads why.
- The menu is there much sooner, and you can use it while the field is still being built behind it. If you press Start before that, the match begins as soon as the field is ready.
- On a slow computer the clock and the keys now wait for the first picture of a match. Before, the display was there while the keys did nothing yet.
- Safari: the choices on the home screen and in the pause menu stand in line again, `Backspace` can no longer leave the page, and `Enter` starts what you clicked last.
- A browser that is too old for the simulator now shows what you can do. The page stayed empty before.
- The ring under the hand changes its size as calmly on a fast screen as on a slow one.

**Changed**

- The ramp run begins with the full load in the claw, right behind the start line. Before, you fetched it anew for every run, and that took three times as long as the run itself. A piece that you let go ends the run, also before the line.
- The ramp run has new stars, because its course begins somewhere else. Your best runs from before stay visible, and your next one takes their place. The most stars that you ever earned stay.

**For contributors**

- `npm run measure:lab` plays the matches of the strategy lab without a page. `npm run measure:judged` chooses the matches to judge and writes down what there is to call.
- When GitHub measures drills or judged matches and a command fails, it stops. A test compares the robots, drills and matches in these workflows with the code, so a new robot is not forgotten.
- A mode says in `group` where the home screen shows it. A page is one line in `src/ui/screens/home/index.ts`.
- A match can begin in the middle: with pieces in the containers, one to three pieces in the claw, and what was charged before. The claw takes them before the clock starts, so the physics holds them.
- A test finds a drill that has no step in the learning path.
- A drill can have several situations, each with its own stars and its own best run. `npm run measure -- --only last-seconds` plays every choice in every one of them.
- The 3D view loads after the menu. A test fails when the page loads more than 300 kB before the menu, or more than 3 MB in all.

## 0.6.0 Two players, 2026-12-27

Two people, one keyboard: against each other, or one robot with a driver and an operator.

**New**

- Two players: three minutes against a friend. Each of you has a robot, a level of help, a speed and a camera of your own.
- A crew: one drives, the other one has the arm and the claw, as the rules of the competition allow. It works in free practice, in the solo match and against a bot. Together you can do exactly what one player can. Only to go back five seconds you stop the match first.
- Keys for two that work on every layout and without a block of numbers. Some keyboards lose a key when many are down. A check before your first match finds out which ones. Then a second set of keys may help. If it does not, a second keyboard on USB does, or you share one robot and hold fewer keys at once.
- A page for the two of you. A drawn keyboard shows who has which keys. Each chooses with their own hands, and when both are ready the match starts.
- Two halves of the picture with one clock between them. Each half shows only what is about its own robot, and the mouse turns the camera of the half in which it is. After the match the half of the winner grows over the whole window. When the window is too narrow, the match waits and says so.
- The crew learns five short calls, such as "Bumper!" for "arm up". On Easy the display shows the next one, and every hint names the driver or the operator.
- A result for two: who won, what decided it and what each team lost points for. Then play again, or swap sides or jobs.
- The list of your results keeps matches of two as well, with both scores. Only matches that you play alone count for your best.
- The replay shows the mistakes of both of you, or only yours.
- Two players hold the key for a rescue for half a second. The display says so at once, and a slip onto the key costs nothing.
- The hints say when a rescue or a repair is free: while your robot is completely inside its own Starting Plot.
- What you choose against a friend changes nothing for your matches alone.
- `Tab` lies beside `Q`. In a match it does nothing, so a slip onto it does not stop the match.
- While the clock runs, the browser asks before it closes the page. `Ctrl` is beside the keys for driving, and `Ctrl` and `W` close it at once.
- In the camera "Driver" a small picture opens when your hand comes to your container. It shows from the side what the robot hides, so you see where the piece goes.
- Foam that was pressed shows its dent, in a match and in a replay.
- Play on the red side: in the settings, for every mode with one player. Everything is the other way round there, and in a real match you may have to start there.
- After a defeat one sentence says why the bot had more trees: it was faster on every trip, it carried more, or you stood still for a long time.
- The page of each robot begins with its catch, and so does the comparison. Tree Lifter and Roller Tube stack in the nursery, and nobody has said yet that this is allowed. So the comparison calls them "Best if allowed".
- The page of each robot says what your team has to program itself. Our robots do it from the start.

**Better**

- Loose cones hardly slow your robot down any more, as real foam would. Before, twelve cones in one block stopped every robot at low power, and so did a single cone between a robot and the wall beside it.
- The lifts of Tree Lifter and Roller Tube bend a little when they hit something, as thin metal does. Before, a wall could give them more energy than they brought, and some landed on their backs.
- A cone tips more easily, because its weight now sits where its shape has it, 7 mm higher than before. A whole tree in the claw of Tree Lifter falls apart on the bumper when you cross it fast. So the display says when to hold `Shift`, and the recipe of the robot does, too. At Calm speed nothing falls.
- Pressed foam no longer shoots a robot across the field. In 200 rough matches that happened twice in version 0.5.0 and not once now.
- A crash into a wall stops your robot instead of throwing it back. At full speed it now goes back 1 to 6 cm; before, it was up to 27 cm.
- With breakdowns on, a calm hit at a wall never costs you the servo of the hand. At full speed with the hand out, the two lifts always lose it.
- The display waits until the hand has let go before it says "Take the hand away". Whoever left too soon pulled the tree over.
- Three stars never ask for more than our exact driver reaches. With Roller Tube in Precision they did.
- Foam drives differently now, so nobody has to beat a best run of an older version. The list still shows those runs, with their version.
- A hand that is too low for the bumper stops the robot there. Now the display says so and names the key that lifts it. It says the same when your hand is still down in a container and you want to drive off.
- The countdown stands in the clock instead of the middle of the field, so you see the pieces and can plan. What to do now stands above the keys instead of over the containers.
- The learning path never asks for what you have shown already. A piece carried over the bumper counts in every mode, and so do a block and a tree in a drill. The first two steps have no clock.
- Every result says what to try next, also when it has finished a step. If that is only another setting, such as Normal speed or the red side, a button plays again with it.
- The home screen and the results name both robot speeds, yours and that of the bot.
- The scenes of a replay stand in the order of the match.
- The keys below the field fit in one row at the notebook size of 1366 x 768.
- On a phone the page says that you need a laptop with a keyboard, shows the film and copies the link for you. A link that you send in a chat has a picture, a title and a sentence.
- You choose the robot of the bot on the home screen, right below the bot. It was at the end of the settings.
- "Behind" goes to the side at a container, so the arm no longer lies over it. "Behind" and "Claw" keep the robot clear of the score and the keys, also in a small window.
- The small orange gears of the servos turn with the racks that they push.
- At the bumper a crossing counts only when a wheel stands on the opponent's half. To touch its edge while you pick up pieces costs nothing. The card says "Wrong half of the bumper", and the replay draws the border over it.
- Every ram costs 100 points, however soon it follows the last one. Before, 20 rams half a second apart cost 100 together. A rebound still counts once.
- What the robot still holds at 0:00 costs 50 points for each piece, like a loose one, unless the robot is back in the nursery. The rules of 2027 do not say it, but those of 2026 and 2023 did. In the last 30 seconds the counter "Carrying" shows the price.
- You may touch both tapes. The border is the far edge of the second one, 3 inches farther than before, as the field plan says.
- A piece on your side is free only when the other robot brought it while yours stood still. What your own arm knocks over the line counts now.
- Who leaves the nursery on the wrong side reads about the nursery and its green tape, not about two tapes that are not there.
- A fourth loose piece in the last second costs the 300 points too.
- The key help says that a rescue is free in your own Starting Plot.
- Too many loose pieces cost points once they lie there for a whole second. Before, a cone that was a finger's width over the line for a moment could cost 300, and no referee would have seen it.
- The tips for the first tree and for the wall now give the same distance.
- The rules reference says what the competition asks for before and at the finals, with the age of the students and the Finalist Guide.
- The speed of the bot fits its level: Rookie drives at Calm, Regular at Normal and Champion at Full.
- The bot does better when you push or ram it, but it still loses points then, and often more than it earns. It looks at your robot before it drives off, goes round it and carries on somewhere else. Shoved over the line, it drives straight back. When it works itself free at a container, it stays on its side. When it finds no way, it asks for a rescue instead of standing still for up to two minutes.
- The bot no longer drives into a robot that lies on its back.
- With a whole tree in the claw, Tree Lifter's bot slows down at the bumper, as the app tells you to. Left alone, the Champion now mostly builds seven trees, not eight.
- With nothing left to do, the bot drives back to its start. Near the end it takes no piece that it cannot bring away in time, and above the nursery it lets go of what it holds.
- After a repair the bot lifts its hand first. Before, it could push away every piece that it wanted to take.
- The bot carries blocks and cones that fell over off its side. A piece that it missed twice it leaves alone.
- A rescued robot stands where it can drive off: 30 cm away from the robot that was in its way, if there is room.
- A robot no longer stays slow when both `Shift` keys were down.
- Whoever still presses `Space` or `Enter` when the clock ends starts no new match any more. The result stays until you have seen it. A break that comes by itself waits for you in the same way.

**For contributors**

- A match has one or two players and each has their own commands, speed and rescue. `src/app/people.ts` says which key belongs to whom.
- `Referee.score` is the count of a match that is over. `Referee.scoreSoFar` leaves out what only the end can say: pieces in the hand, and a fourth loose piece of the last second.
- A robot says in `catch` what speaks against it. A result against a bot says in `work` how both robots worked.

## 0.5.0 VAR, 2026-12-25

See what went wrong, go back and do it better.

**New**

- Replay: `V` shows your last mistake again, during a match, in the pause and on the result. The picture stops at the exact moment at which the referee decided, with the rule, the points and one sentence why.
- A list of everything that counted: penalties, finished trees, trees that fell and every new leader. The three with the most points come first.
- The picture shows where and why. At the decision everything goes dark but for the things that the rule is about, and a ring closes round the point where they touch. Too many pieces are counted, and a border that was crossed lights up.
- A close-up camera for every scene. It chooses by itself a side from which the touch is not hidden. You turn it with the mouse or with `W` `A` `S` `D`, and `E` and `Q` bring it nearer and farther. It never goes through a robot or a container.
- Chains and gears run with the wheels and the rollers, in a match and in slow motion.
- A tape measure for the time, with a flag for every scene in the colour of its team. Normal, half, a quarter and one eighth speed, and single pictures.
- `Backspace` goes back five seconds in free practice and in the solo match, and again five more, down to the start. Everything waits for a second until your fingers are on the keys. From there on it is the same match, as if the lost seconds had never been.
- A match in which you went back is practice. It is never your best score, and on the learning path it proves only your first block and your first tree. The key says so before you press it. After the press a plate says it, and so does the goal of a step that needs a new match. The result says that such a step counts only without going back.

**For contributors**

- The recording shows any moment of a match, blended between two pictures, together with what the display said.
- Everything in a match can be saved and restored as plain data. A test looks into every object of a match and names what somebody forgot to save.

## 0.4.0 Training ground, 2026-12-25

Short drills that train one skill and show it as one number.

**New**

- Precision: build a tree beside a finished one in the same container. The result is the smallest room to a wall or to the other tree, in millimetres. A touch is worth 0.
- Ramp run: take the full load straight over the bumper to the line behind it, turn round and come home, as fast as you can. A lost piece, a penalty or a short cut does not count.
- Nursery rush: bring two blocks and a cone home before the bot does. It plays on the level that you choose.
- Your best run of every drill is kept for each robot and each robot speed, also after an update. Only when an update changes how the robots drive, you start afresh: the old run then says its version, until you drive a new one.
- One to three stars for every drill, robot and robot speed. They come from runs of the automatic driver: a learner is sure of the first, two need practice, and three are as good as our exact driver. In the nursery rush every win earns the first one.
- The display of a drill shows what to do now, with the key where one is needed, your steps, the one number, the stars you can still get, and how far you are ahead of or behind your best run. Points and trees stay away. A penalty still shows.
- `Backspace` starts a drill again, during the run and on its result. The key stays in view when the other keys are hidden.
- A drill ends with its number, its stars, your best run, what to do better and the next target.
- The field shows what a drill needs: white tape for the start, the turn and the goal, a checkered line for the finish. The words on the mat turn so that you can read them from every camera.
- In Precision a small rule stands between your pieces and every wall, with a line for each millimetre. Green has room enough, red is close. The smallest room always has its number. The drill starts in the camera behind the robot, where you can see them. When you let go from too high up, the result says so.
- In the ramp run your own best run drives along as a robot of glass. It never covers your robot or its hand, and it has no shadow.
- A learning path of twelve steps, from the first block to a win against Champion. The home screen says what comes next, and `Enter` starts it. The page Path shows every step as a tree that grows. What you reached before counts, and nothing is locked.
- A match that you start for a step says what to do, one move at a time and with its keys. It tells you at once when the step is done. A step that is done stays done, even if the block falls or you leave.
- When a match or a drill finishes a step, the result shows its tree and says which step it was. The first button leads to the next one. When the step is still open, the result says what was missing.
- When pieces hold your robot for three seconds, the display says which key leads back out.
- The page Results shows the best run of every drill with its number and its stars.
- The home screen shows matches on the left and drills on the right. Compare is on the page of the robot, and the robot of the bot is in the settings.
- Breakdowns, a setting that is off at first: a hard crash makes the nearest chain jump off or strips the servo of the hand. With one chain off the robot drives on, and only at full speed it pulls to one side. Without both chains of a side it only turns, and without its servo the hand builds nothing. You see it on the robot. The display says what you can still do, and what a repair with `T` costs. The result counts the hard hits and says what to do before the next match. The bot's robot breaks too, and it decides by the same rule. A drill in which something breaks does not count. [What breaks, and when](design/physics-notes.md#what-a-hard-hit-breaks).

**For contributors**

- A drill is a mode with a judge. `npm run measure` plays all drills too and writes what earns the stars.
- The automatic driver can play at every robot speed, not only at Full.
- Push a branch named `measure-drills/anything`, and GitHub measures the stars of all drills.
- The way of a robot can be packed into short text and shown again, for the ghost of an earlier run.

## 0.3.0 The opponent, 2026-12-25

A second robot on the field, and a referee who watches both.

**New**

- Full match: three minutes against a bot. It drives any of the three robots, on three levels: Rookie, Regular and Champion. It uses the same keys, motors and rules as you.
- Penalties between two robots, such as a hit, a push or crossing into the other half. The referee judges who started a meeting. [How we read the open cases](competition/rule-interpretations.md).
- Points show where they happen: a tree that is finished, a piece that falls out, a penalty with YOU or BOT on it.
- A result for two: who won, what decided it, and the one thing to try next. The camera goes slowly round your last tree, the points count up, and all of them open with a button. Your record against each level is on the home screen.
- Look around with the mouse during a match: drag to walk round the robot, scroll to come nearer. `C` brings your camera back.
- The robot in the menu is in your hand too. Turn it and zoom in to its screws.
- Robot speed: calm, normal or full. Easy starts with calm, Medium and Hard with normal. Once you choose a speed yourself, it stays. Every score says at which speed it was reached. [What the three do](design/physics-notes.md#how-the-robot-follows-the-keys).
- Hints for a robot that does not move: on the bumper, and with its frame on a fallen cone. They say how to get free.
- A button for the full screen, in the menu and in the pause menu.
- One line of help when the game runs slowly or without the graphics card. It never shows in the last 30 seconds.
- [An offline package](../README.md#run-it-yourself) for a classroom without internet.
- A trailer, and a film that shows a first tree key by key. Both play in the browser, from the README.

**Changed**

- The robot gets over the bumper in slow mode and with short taps. Before, it stood still in front of it. A robot that stands along the bumper can turn free.
- At calm and normal speed the robot turns square by itself when it drives on the bumper. When the bumper blocks that turn, your key counts again after half a second.
- Foam gives way: the frame and the wheels press into a piece and leave a dent in it. [How much](design/physics-notes.md#foam-gives-way).
- A chain links the two wheels of a side, as on the real robot. A wheel with good grip now gets the power that the other one cannot use.
- The frame is open between its bars. A piece can stand there, and it is no longer pressed under a closed plate.
- A robot that rears up at a wall no longer falls on its back. It drives back by itself until it stands, at every speed, and then goes on with little power until you let go of the key. [Why it needs that](design/physics-notes.md#how-the-robot-follows-the-keys).
- A robot that something throws back again and again stops pushing until you let go of the key. [Why](design/physics-notes.md#how-the-robot-follows-the-keys)
- At calm and normal speed a short tap is a small step, and a turn stops when you let go of the key.
- The camera walks from one view to the next. It no longer jumps, and the robot never leaves the picture.
- The home screen shows the robot large. The arrows on the plate and the arrow keys change the robot.
- The hall looks like a sports hall in the afternoon: the sun falls through the windows onto the floor.
- Start is one key away: press `Enter`. Robot, Compare, Keys, Results and Settings open beside the picture.
- The keys below the field fit in one line on a notebook screen. After your first whole match they make room, and `H` brings them back.
- Fewer and shorter texts. The page of a robot shows three numbers in place of strengths and weaknesses. All others are on the page Compare.
- Everything that starts a match fits on a small notebook screen without scrolling. So does the pause menu.
- The robots are drawn in more detail, after the pages of the maker: gears that mesh and turn, bars with their real cross-section, black bearings, cables with clips.

**Fixed**

- Pieces no longer sink into the robot: chains, gears, motors and servos are solid now.
- Loose foam in front of a robot brakes it much less.
- Among fallen cones robots lose less time, and they almost never hang for good. They are still slowed about as often. [The numbers](design/physics-notes.md#what-a-fallen-cone-does-to-a-robot).
- A robot on its back could shoot away at 100 m/s when its hand moved. The mat pushed the hand down into the floor.
- A robot with a cone stuck between two parts could drive off by itself.
- The lift of Tree Lifter no longer jumps up when the claw closes a little beside a block. It now builds 8 trees in nearly every measured match of the exact driver, 7 on average before.
- A cone no longer jams in Roller Tube. A small plate above the tube stops it.
- The automatic driver that measures the robots leaves a piece that its hand cannot reach at the wall, and takes another one after two misses. In one match it had tried the same cone 56 times.
- A very short hit between two robots is a hit too.
- A robot could wedge its frame between two containers and stay there.
- A lift or an arm that was parked for a long time sank slowly.
- A match that you stop early no longer counts as won or lost.
- In the view from above, the scoreboard and the messages covered containers. Now the field fits between the parts of the display, and the messages stand beside it.
- The camera in the menu could go into the robot. Now it stays outside, from every side.

## 0.2.0 Choose your robot, 2026-12-24

Three robots instead of one, and numbers to compare them.

**New**

- Tree Lifter: a lift that stays level and a tall claw. It stacks a whole tree in the nursery and brings it in one trip.
- Roller Tube: the same lift with an upright tube. It comes down over a cone and two blocks, two rollers pull them in, and it sets them down as a tree.
- A screen to choose the robot: it turns in the light, and the numbers of all three stand side by side.
- Measured results for every robot: points and trees in a match, seconds, trips and keys for one tree, and how exactly you have to aim. An automatic driver plays the matches, once without mistakes and once like a learner.
- A best score for each robot, mode and level of help. Every saved result says which robot it was.
- A ring on the floor shows from every height where the hand will come down. Steps for a whole tree, with the keys of the chosen robot, stand on the page Robots.

**Changed**

- The key help shows what each key does on the chosen robot, and leaves out keys that do nothing.
- On the Hard level every robot is moved by hand, joint by joint, down to the rollers of Roller Tube.
- A piece caught between two parts of a robot no longer pushes that robot across the field, and a cone no longer sinks through the mat.
- The referee is fairer. Pieces that ride on the robot count as carried, one mistake is charged once, and a tree that stands by itself keeps its points when a robot brushes it at the end.
- The referee is ready for a second robot: whoever drives into the other one pays, and a robot that is pushed over the border gets two seconds to drive back.

**For contributors**

- A new robot is a data file: its parts, its keys and its way to a finished tree. The tests for all robots then run by themselves.
- Forms for issues, a template for pull requests, and [one page](../.github/CONTRIBUTING.md#from-an-issue-to-a-release) about the way from an issue to a release.
- [The robots](robots/robots.md) explains sizes, motors and natural limits of each robot, with our predictions next to the results. [All documents](README.md) now have an index, and a test checks every link between them.

## 0.1.0 The field, 2026-12-24

The first playable version.

- The Habitat Rebuilder field with its official sizes: planting area, containers, bumper, Shared Nursery with 24 blocks and 12 cones.
- Real physics: motors, wheels that grip, foam pieces held by friction, stacks that can fall.
- First robot, Class Bot Plus: one arm, a wrist and a claw, built from REV kit parts.
- Solo match of 3 minutes with the full scoring, and free practice without a clock.
- A referee for all penalties of a single robot, with a reason and points for each, and a rescue that costs what it costs in the real match.
- Three levels of help, four cameras, four picture qualities.
- Results and settings are kept in the browser.
