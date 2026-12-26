# Simulator design

Status: approved on 2026-12-24.

## Why this exists

A student team is preparing for the GENIUS Olympiad 2027 robotics game, Habitat Rebuilder. Their robot does not exist yet, and they have not chosen what kind of robot to build. The simulator lets them practise the real game from home today: the real field, the real pieces, the real penalties, and robots that can be built from the REV kit. It should feel like a game and work as a learning platform: a student who loses points understands which rule was broken, why, and how to avoid it next time.

It is also an open-source project that anyone preparing for the same game can use.

## Goals

1. **True to the rules.** Every size, count, point and penalty comes from [the rules reference](../competition/rules.md) and [the field geometry](../competition/field.md), and is defined in one place in the code.
2. **Real physics.** Robots move because motors turn wheels that grip the floor. Pieces are held by contact and friction, stacks can fall, and the bumper can stop a badly designed robot.
3. **Learning.** Every penalty names its rule and its cost and can be watched again. Progress is kept.
4. **Open a link and play.** No install, no account. Runs in the browser on a laptop with integrated graphics at 60 frames per second.
5. **Easy to extend.** A new mode, robot or controller is a new folder that plugs into a list, without edits to the others.

## Not goals

- Not an official GENIUS product. No GENIUS logo or poster art in the repository, and the page says "unofficial".
- No accounts, online multiplayer or server before version 1.0.
- No student names or other personal data anywhere.
- No bots that cheat. They use the same robots, motors and rules as the player.

## Approaches considered

| Approach | For | Against |
|---|---|---|
| **A. Web app: TypeScript, three.js, WebAssembly physics** (chosen) | Opens from a link, free hosting on GitHub Pages, plain-text code that is easy to review, test and extend | Graphics must be tuned for integrated GPUs |
| B. Game engine (Godot or Unity) exported to the web | Rich editor and effects out of the box | Large download, slow start, scene files that are hard to review, weaker automated tests |
| C. Python with MuJoCo on the desktop | The most exact physics | Needs an install on every laptop, cannot be opened from a link, plain look |

## How it is put together

Each layer only knows the ones above it in this list.

| Layer | Job |
|---|---|
| `spec` | The official numbers: field, pieces, points, penalties, kit parts. SI units, each with its source |
| `robots` | Robot definitions as data: chassis, mechanism, motors, ready positions, what each key does, how it builds a tree |
| `sim` | The physical world: field, pieces, robots, motors. Fixed time step, no graphics, runs in Node for tests. Can save and restore its complete state |
| `rules` | The referee: watches the world and issues scored events, each with a rule ID |
| `control` | Anything that drives a robot: keyboard, bot, and later gamepad, touch and student code. All of them produce the same command |
| `replay` | Records the picture and the display of every match, 60 times a second. Where a player may go back, it also keeps a complete state every second |
| `progress` | Results and learning path in the browser's local storage |
| `modes` | One folder per mode: how it starts, what counts as success, what it teaches |
| `render` | The 3D scene, how each robot looks, cameras, effects |
| `sound` | Everything that can be heard: motors, wheels, foam, hits, signals, the hall |
| `ui` | Menus, match display, penalty cards, results |

Because the physical world never touches graphics, the same match can run without a screen. That is how rules are tested, bots are tuned and strategies are compared.

**What loads first.** The menu. It is there and answers before the field is, because the 3D view is two thirds of the code and has to be built on the graphics card. The page loads it right after the menu, builds it in portions with short breaks, so that a click is answered in between, and shows it when its first picture is done. Whoever presses Start earlier sees "Setting up the field". So nothing that the menu needs may import from `src/render`, only its types. `tests/first-load.test.ts` builds the page and adds up what comes first.

**How a match begins.** The display, the clock and the keys come together with the first picture of the match, however long a slow computer needs for it. The physics waits too: its clock starts with the first input. A key that is held at that moment drives from the first step, and one that was only tapped before does nothing. When the same robots start again there is nothing to wait for: the graphics card has drawn them already, and the new match begins at once. Its countdown is there even before the next picture, because without a graphics card a single picture can take 0.3 seconds.

**Tools:** TypeScript, Vite, three.js for drawing, Jolt for physics in a separate worker, Vitest and Playwright for tests. Jolt was chosen by measurement against MuJoCo and Rapier; the results, the settings and the places where we differ from reality on purpose are in [the physics notes](physics-notes.md).

## The robots

All three come from [the REV kit](../robots/rev-kit.md), share the high-clearance chassis that passes the bumper, and start inside the 20-inch cube. Tree Lifter and Roller Tube also share their lift, so a comparison shows the difference between the hands and nothing else. In the menu the arrows go from one to the next.

| Robot | How it works |
|---|---|
| **Class Bot Plus** | One arm, a wrist and a claw. One piece per trip |
| **Tree Lifter** | A level lift and a tall claw. Stacks a whole tree in the nursery and carries it in one trip |
| **Roller Tube** | A level lift and an upright tube. Two rollers at its mouth pull pieces in from below. One trip |

The robots are built from real motor and part data and are not adjusted to make a prediction come true. [The robots](../robots/robots.md#measured) has our predictions from before any of them had driven, what an automatic driver then reached, and the mechanisms, motors, sizes and limits.

Comparing prediction and result is a lesson in itself, and comparing the robots is the point: what the students learn here feeds their choice of a real robot.

## Driving

- One player can start on either side, blue at first. The choice is in the settings. The cameras, the hints, the bill and the replay follow it, and blue always stands on the left of the screen, as on the field. Results count the same on both sides, and the best run of a drill drives along as its mirror image.
- W A S D or the arrow keys drive. For two players see [below](#two-people-one-keyboard).
- One key moves the arm to a ready position: pick up a block, pick up a cone, carry, first block, second block, cone. One key grips and releases.
- On the hardest level the presets are off and every joint is driven by hand.
- Cameras: driver's spot outside the field (as in the real match), behind the robot, from above, and at the claw. A drag or the wheel takes the camera into the hand, from exactly where it is: any side, any height, any distance. `C` gives it back. The way from one camera to the next is a walk round the robot, so the eye never loses it.
- From the driver's place the robot stands before its container exactly while it sets something down, as in the real match. So a small picture opens in the lower corner as soon as the hand comes to a container of the own team, and shows hand and container from the side. The large picture stays still: a camera that moves by itself takes away the feeling for where things are. A test checks for every robot and both teams that at least half of the piece and of the container is to be seen there.
- The camera behind the robot goes to the side at a container and comes nearer. For blue it stands on the right of the robot and for red on the left, towards the middle of the field, where no wall is in its way.
- The robot always stands in the part of the picture that score and keys leave free. The line above the keys always keeps its room, so nothing moves when it comes or goes.
- With two players the window has two halves, and each player has a camera, a landing ring and flying points of their own. The mouse moves the camera of the half in which it is. A half is nearly square, so there the cameras stand a little farther away and look at the robot first and then at the container.
- From above, the whole field fits into the part of the picture that the display leaves free. Messages stand beside the field there. In a narrow window they stand above and below it.
- In the menu a drag turns the robot, and the wheel comes as near as a single screw. The camera never goes into the robot.
- A robot that is stuck can be rescued with one key. That costs the real P-TOUCH penalty; the referee table below says where the robot continues. A robot that is completely inside its own Starting Plot may be touched for nothing, and the hints say "free here" there.
- With the setting "Breakdowns" a hard crash breaks a chain or the servo of the hand. A softer one is a warning. The robot can still be driven with what works, and the rescue key repairs it for the usual price. The display says what is lost, what that means at the chosen speed and help, and what a repair costs: one missing chain is not worth 50 points, a broken hand is. Both robots break in the same way, and the bot decides by the same rule. The setting is off at first, so no beginner meets it by surprise. The result says how many hard hits there were and what a team does before the next match: a team plays up to five matches in one day with the same robot. [Limits and reasons](physics-notes.md#what-a-hard-hit-breaks).

<picture><source media="(prefers-reduced-motion: reduce)" srcset="../media/cameras.jpg"><img src="../media/cameras.webp" alt="The same moment from the place of the driver, from behind the robot, from above and from the claw" width="100%"></picture>

### Two people, one keyboard

Two students can play on one laptop, in two ways:

- **Against each other.** Each has a robot, a level of help, a speed and a camera of their own. The first player sits on the left and is blue. The other one is red. These choices are kept apart from those of a player alone, so swapping sides changes nothing for the next match alone.
- **As a crew.** One drives, the other one has the arm and the claw. [The rules allow two controllers](../competition/rules.md). It is a choice in free practice, in the solo match and in the match against a bot. The two can swap their jobs.

There are two sets of keys:

| | On the left | On the right, Arrows | On the right, Letters |
|---|---|---|---|
| Drive | `W` `A` `S` `D` | arrow keys | `I` `J` `K` `L` |
| Drive slowly | left `Shift` or `Z` | `/` | `'` |
| Grip and let go | `Space` | `Enter` | `P` |
| Ready positions | `1` to `6` | `7` `8` `9` `0` `-` `=` | the same |
| Arm down and up by hand | `Q` `E` | `[` `]` | the same |
| Hand down and up by hand | `F` `R` | `;` `'` | `.` `/` |
| Camera | `C` | `O` | left arrow |
| Rescue, held for half a second | `T` | `M` | `B` |

`H` shows the keys, `V` opens the replay and `Esc` stops the match, for both. The list of penalties is on `L`, and with the letters on `G`. `Y` switches the sound. In a crew the operator's drive keys move the arm and the hand, because the fingers lie there anyway.

The reasons:

- The keys of the left player are those of a single player, so nobody has to learn them again.
- The keys are places on the keyboard and not letters. They stay where they are on an Azerbaijani, Turkish or Russian layout. No key belongs to the block of numbers, which small laptops do not have.
- Only one of the two `Shift` keys is used. When both are down and the first one goes up, Windows does not say so. One robot would then stay slow because of the other player. The right `Shift` also turns on the filter keys of Windows when it is held for eight seconds.
- `Shift` pressed five times turns on the sticky keys of Windows. Whoever taps it often takes `Z`.
- A rescue costs points, and with two people there are many keys to hit by mistake. So each of them holds the key for half a second. The display says "Hold for a rescue, −50" at once, and whoever lets go earlier pays nothing. The match counts the time in its own steps, so a recording stays exact. Only a key that goes down while the robot can drive counts: not one that was down before the start, during a rescue, or before the crew went back in time. One player alone presses the key once, as before.
- A finger that holds a key could stay on a neighbour for half a second. So on the right no key that anybody holds touches the rescue, also not the arm and the hand on Hard. Only the long space key does. On the left the rescue stays on `T`, as for one player. On Hard `R` and `F` turn the hand there, and they touch it. Keys of the page may lie beside a rescue, as `G` does with the letters, because they are only tapped. A test measures all of this on the drawn keyboard.
- Alone you switch the sound with `M`. For two that key is the rescue with the arrows, and with the letters it lies beside `J` and `K`. So while two play it is `Y`, which lies beside no key that anybody holds.
- With the letters the arrows drive nothing, but everybody knows them as driving keys. So only the camera, which costs nothing, is on one of them.
- `Backspace` lies beside `=`, which places the cone. So a crew goes back in time only from the pause: `Esc` first, then `Backspace`.
- `Ctrl` or `Alt`, held by mistake, takes no key from the other one: driving, camera, rescue and the keys of the page go on. Three keys are beyond any page: with `Ctrl` the browser keeps `W`, `T` and `N` for itself. `Ctrl` and `W` close the page, so the browser asks first while the clock runs. `Ctrl` and `T` open another tab, and there the match stops by itself. `N` has no job for two.
- When one of them stops the match or the window loses its focus, both robots stop, and nobody holds a key any more.

**Keys that get lost.** Many keyboards report only some keys when several are down. It depends on how the keys are wired, and no page can find out without trying. So before their first match both hold the keys of a slow curve and of the claw at the same time. The page shows what arrives, names what got lost and offers the other set. Arrows and letters are wired in different ways. `src/control/key-check.test.ts` tries both sets on the wiring of a real laptop, as the Linux kernel lists it: the arrows lose a key there, the letters do not.

Other keyboards report six keys at once and `Shift`, whichever keys these are. Two friends hold seven and `Shift` there, so both sets lose one. A crew holds at most five, so it loses none. The page says so when both sets have failed: a second keyboard on USB helps, or one robot together. Friends and crews hold different keys, so each has a check of its own, for each set of keys. The page remembers which ones were done. Whoever plays on Hard has no ready positions, and holds the key that lifts the arm instead.

The check asks for `Space`, `Enter` and the arrows, and on a page these press a button. So there is one rule for the whole check: a button answers a key only if somebody has come to it with `Tab`. As soon as two keys are down at once, the two are trying them, and the buttons are quiet until the next `Tab`. The mouse always works.

**What counts.** A match of two people is in the list of results, but it is never a best score and proves no step of the learning path: those are about one person. A crew can go back five seconds, as one player can. Two friends cannot, because it would take points from the other one. The replay knows the mistakes of both, and each can look at their own. Away from the close-up a scene is seen through the camera that its own player has chosen. Between two scenes it is the camera of the one whose mistakes are shown.

A crew is one pair of hands: the page joins the keys of both. So two people can do exactly what one can, and the physics does not know the difference. Two friends play the match that each would have alone, as long as their robots do not meet. `src/app/crew.test.ts` plays one match twice, by one player and through the keys of two. `src/modes/two-people.test.ts` compares two friends with two single players.

**Choosing.** Both sit in front of the same page, so nobody has to wait for the mouse: the left one chooses with the driving keys, the right one with theirs, and each says "ready" with the key for the claw. The page shows the keys as a drawn keyboard in the colours of the two, because a list of keys says nothing about where the hands lie.

**Two halves.** The clock stands in the middle, for both. Beside it are the points and the trees of each team, and each half shows only what is about its own robot: pieces, warnings, penalties, keys. Cards stand at the outer edges, because the robots meet in the middle. A window below 900 pixels has no room for that. The match then waits in the pause menu, which asks for a wider window.

**What a crew says out loud.** Five calls are enough, and each one lets the other person do something that would go wrong a moment earlier:

| Who | Call | Then the other one |
|---|---|---|
| Operator | Stop! | stands still |
| Operator | Got it! | drives off |
| Driver | Bumper! | brings the arm up |
| Driver | In place! | goes down and lets go |
| Operator | Free! | backs away |

With the help on Easy the display shows the call that comes next. Every other hint names the person who has to do it. The calls are our own idea, not a part of the rules.

**The result for two** names the winner, what decided the match and what each team lost points for.

**The last keys of a match.** `Space` and `Enter` move a claw, and on a page they press a button. Whoever still plays when the clock ends would start the next match before anybody has seen the result. So the buttons listen only when the page has been on the screen for a second and all keys have been quiet for a second. A new page is on the screen only some pictures after it was drawn first, and without a graphics card that took more than a second. So the time begins with the fourth picture. After three seconds nobody has to wait any more. What counts is the moment at which a key went down, because a busy computer hears of it later. A key that is held never presses a button. The same is true for a break that comes by itself, and it starts anew when somebody comes back to a window in which nobody has used the page yet. In a match of two it is true for every break, because only one of them has asked for it. A page that you ask for yourself waits only for a quarter of a second, and not for its picture: the home screen, or a break when you play alone. On the home screen the arrow keys work at once, because they only choose a robot.

## The referee

The match display shows two numbers: penalties so far, and the score if the match ended now. Rules that the official text leaves open are listed with our reading in [rule interpretations](../competition/rule-interpretations.md).

**Whose side is it?** The official tape only divides the planting area, so the simulator uses these zones:

| Zone | Belongs to |
|---|---|
| Planting area and bumper, left of the line between the two tapes | blue |
| Planting area and bumper, right of that line | red |
| Side lane and Starting Plot on the left / right of the nursery | blue / red |
| Shared Nursery, tape included | nobody |

**How the pieces start.** Blocks lie flat and cones stand upright, at random places inside the nursery's tape, at least 2 cm apart. That is how the published 2027 practice videos show them. Drills can also start with fallen cones.

| Rule | How the simulator decides | When it can count again |
|---|---|---|
| S-BLOCK1, S-BLOCK2, S-CONE | At the end, the piece is not in the closed hand of its own robot, stands upright within 10 degrees, and rests on the container floor, on one block, or on two stacked blocks. A robot that only touches it changes nothing | |
| S-TREE | Two blocks and a cone, all upright in one stack. At most two stacks per container earn points | |
| P-WALL | At the end, a piece in a container touches its wall. Each piece counts once | |
| P-TREE | At the end, a piece of a tree that earns points touches a piece that is not part of it. A piece that may have fallen from the only tree in the container is free. Each pair counts once | |
| P-LOOSE | At the end, a piece lies on the team's side, outside a container and not held by the robot. Pieces that came while its robot stood still are free | |
| P-CROSS | Any part of the drivetrain is over the opponent's tape or lane, or a wheel stands on the opponent's half of the bumper, and its own wheels brought it there. A robot that was moved there has 2 seconds to drive back | after it has left and is 10 cm back from its deepest point |
| P-CARRY | More than 3 pieces are held for a quarter of a second. Held means: carried by any part of the robot, or resting on a piece that is, and by nothing else. A piece that scrapes over the ground is not held, the pieces above it are | after the robot has let go of enough pieces |
| P-FIELD | More than 3 loose pieces lie on the team's side for a whole second. Pieces that came while its robot stood still are free | after the number has been 3 or less for a whole second |
| P-HIT | The robots touch, and in the last 0.1 seconds before that the parts that meet were closing faster than 0.15 m/s. The robot that brings more of that speed is charged; if both bring about the same, both are. A robot is charged too when it moves the other one 5 cm, unless the other one started it | after 1 second without contact |
| P-TOUCH | The player asks for a rescue. After 5 seconds the robot stands upright at the nearest free spot on its own side, before the obstacle. It keeps what it holds. It is not a ride home | each rescue |

The official text gives no numbers for most of this. These are ours, from `src/rules/limits.ts`:

| Limit | Value | Why this value |
|---|---|---|
| A piece is upright | within 10 degrees | our estimate of what a referee calls upright |
| A piece stands on a block | gap of at most 3 mm at the lowest point of its base | the physics lets resting pieces sink into each other by about 0.5 mm; the rest is reserve |
| A piece is between the fingers | at most 20 mm from the middle of the closed hand, seen from above | the pads reach 21 mm to each side, so a piece they touch from outside is farther away |
| Too many pieces carried | for 0.25 s | a piece that bounces past does not count |
| Too many pieces loose | for 1 s | a referee has to look over a whole side and count |
| Border | more than 1 mm over the line, at the bumper the middle of a wheel; the next crossing counts once the robot is 10 cm back from its deepest point | hides rounding, and a robot that trembles on the line pays once. 10 cm are a hand's width |
| Hit | closing at more than 0.15 m/s, the highest value in the last 0.1 s before the touch | a tenth of full speed. The physics brakes two robots a few steps before their contact shows |
| About the same speed | the slower robot brings at least 80 % of the speed of the faster one | our estimate: nobody can see a smaller difference |
| Push | 5 cm | more than a robot shifts by accident, less than any real shove |
| Pause between two hits | 1 s without contact | one long shove is one mistake |
| Free to leave | 0.5 s without contact | until then, whoever did not start it may push itself free |
| A claw closes on the other robot | it touches within 0.5 s after the order | then its robot has started it |
| Who moves a robot | its own keys have to explain half of its way in the last second | over a second, hammering on the keys adds up to nothing. At each single moment it would look like driving |
| Rolling on | 0.5 s | measured: from full speed our robots stand still after 0.42 to 0.47 s |
| Turning | a robot's middle may swing round a point 14 cm away | that is how far the front axle is, about which it turns |
| What a drive can do | 1.5 m/s and 6.5 radians per second; less when the driver asks for less | measured: 1.43 m/s and 6.3 radians per second. Movement beyond that comes from the other robot |
| Way back after being pushed over the border | 2 s from the moment when its wheels work, and the front axle at most 5 cm deeper | enough to stop, turn the wheels round and leave |

The simulator cannot judge intent, so it never disqualifies. From a robot's second hit on, it warns that a real referee might: on the card of the player's own hit, and in the result for both teams.

**When the score on screen changes.** The referee counts 20 times a second, and that number trembles: an opening claw still touches a block for a moment, or a fallen cone bounces against a tree. So a gain shows once it has lasted for a quarter of a second, and a loss after half a second. Everything that happens to one stack in that time is one change. A tree set down in one go shows as one +140, and a tree that falls over as one loss. Penalties during play show at once, together with everything else that has changed for that team. The number on screen may be late, but the referee really gave it: a block that lands against the wall never shows its 10 points without the 20 that the wall costs. At the end of a match nothing waits any longer, and the result is always the referee's own count.

**What the field shows when points change.** The number appears at the place where it happened, and each place tells one story. A tree that falls ends its own plus at once, and everything the fall costs adds up in one number. Bigger numbers mean more points. A loss that is put right, such as a piece picked up again, is struck through with a tick. It is not a plus, because nobody earns points by dropping a piece first. A penalty card says YOU or BOT, so it can be read without its colour. If too much happens at once, the player's own news comes first.

**What decided a match.** The result compares both teams by trees, single blocks and penalties, where all penalties together are one cause. The fewest causes that make up the whole margin decided the match: without them the winner would not have won. Below that, it lists everything that differed, each penalty by itself. The sentence on the screen leaves out a cause below a quarter of the margin, such as 20 points for a wall after a defeat by 580. After a defeat it always names the player's own penalties from 100 points on. After a win they decided nothing, so only the advice speaks of them. A match against the bot that somebody stops early has no winner and does not count.

**Why the bot had more trees.** After a defeat by trees, one sentence compares how both robots worked. During a match against a bot the session counts for each of them the trips over the bumper with a load, the pieces that it brought, when the last ones came, and how long it stood still. The sentence names the first of these causes that fits: nothing was brought, pieces did not become trees, less on every trip, a long time of standing, a slower trip, or fewer trips. For a slower trip it names both robot speeds, because that is often the reason. `src/ui/logic/work.ts` has the order and the limits.

**What to try next.** The result gives one order, never a list. A mistake that cost at least as much as a finished tree comes first, and so does one that alone lost the match. After a defeat the next is what makes up for the cause above, such as "Try Normal speed". Otherwise it is one more tree, up to what our automatic drivers reach with the same robot. Nobody is told to place a first block who has placed one before. Whoever can hardly get more is sent to the red side, where everything is the other way round, or to another robot. If the advice is only another setting, a button plays the next match with it. Advice fits the place: only who was rescued on the bumper reads how to cross it. When a match has finished a step of the learning path, the advice is one short line below it.

**The end of a match.** The page of the result stays narrow. Beside it, the camera goes slowly round the last tree of the player, or round the robot. After a match of two people, the half of the winner grows over the whole window, and the camera goes round the winner's last tree. The total counts up, and then the winner is stamped on. Whoever asked the system for less motion sees a still picture and the total at once. The bill with every point opens with a button.

**What the display says during a match.** One thing at a time. Points that the player lost come at once, the costliest first, in red. The bot's penalties are one quiet line. A tree that fell is announced after a second, because a tree may only tremble. A slow computer brings one line of help, never two.

**The countdown** takes the place of the clock. So the pieces are in view while everybody plans the first way.

**The keys below the field.** What to do now stands right above them, away from the containers. The keys stand there until the first match was played to the end, on a notebook screen in one row. A stopped match and free practice do not count. After that only `H` is left, and it brings them back. The browser remembers the choice.

**Going back in a match.** The referee has to remember things: a crash that has been counted, or since when a robot carries too much. All of that is plain data. `save()` returns a copy of it and `restore()` brings it back, so a match can go on from an earlier moment and is counted in the same way as the first time. Always save the referee together with the world. Its memory contains match times, so with a memory from second 100 it would take a new crash at second 50 for the old one. A rule keeps nothing outside its memory; [the physics notes](physics-notes.md#measured-in-the-finished-simulator) say how large it gets.

The score, the news that wait until they are sure, the driver and the hints work in the same way. Going back leads to the last kept second that is at least five seconds old. Then the world stands still for one second, so that the player finds the keys. The keys that are down count, and the speed stays as it was chosen last. A match in which somebody went back is practice: it is never a best score, and on the learning path it proves only the first block and the first tree. The player reads the price before the first press, on the key itself, and again right after it. A step that this match can no longer do says so and asks for a new match, and the result names the step that was lost. Nothing asks "are you sure?", because going back has to be as quick as the mistake. `isOpenAfter` in `src/progress/path.ts` is the one place that knows which steps stay open. Whoever adds something that a match has to remember gives it a `save()` and a `restore()`. `src/modes/rewind.test.ts` looks into every object of a match and names what was forgotten.

**The replay.** It opens on the player's last mistake, because that is the question in the player's head. Two seconds before the decision it starts to play, and at the decision it stops. When several pieces count together it stops at the last one, and a loose piece first falls to the floor. A card names the points, the rule and the reason, in the words of the card during play. Whoever plays on sees what became of it. The clock and the score on top are those of that moment. Closing brings back the pause or the result, and the match stands where it stood.

The list holds every penalty, every finished tree, every tree that fell and every new leader, in the order of the match. Each of them is in one scene only: a tree that brings the lead is one scene, and so are two pieces of the same rule within a second. What the referee only counts at the end, such as a piece at a wall, is in the list if nobody put it right. In a drill only penalties are listed, because nobody counts points there. [The plan](../plans/2026-12-24-phase-5-var.md#the-replay-screen) has the keys.

**The spot in a replay.** At the decision the picture shows where and why, before anybody has read the card.

- **Light.** Everything steps back into the dark, except the things that the rule is about. What the rule counts has a yellow line round it, like the card of a referee. What it touches has a white one. A finished tree and a new leader are green. The lines also show through whatever stands in front.
- **Ring.** It closes round the point where two things touch: piece and wall, piece and floor, robot and robot. This point is worked out from the shapes that the physics uses. The referee gives only a place nearby. Where nothing touches, there is no ring.
- **Border.** For a robot on the wrong side, a line lies on the border that it crossed, and a clear sheet stands on it. The line climbs over the bumper, where no tape shows whose half is whose. The ring is on the part of the robot that is farthest over, at the bumper on the wheel that stands there.
- **Numbers.** Too many pieces in a hand or on one side are counted: 1, 2, 3, 4. The number stands over its piece. Where pieces are close together, as in a full hand, the numbers stand beside them with a thin line to each piece. No number covers another number, a counted piece or the card of the replay, as long as the picture has room.
- **Close-up.** The first camera of every scene looks at the spot from nearby. For 144 places round it the picture counts what is hidden from there: the spot, the things that touch, and the air before them. The best place wins. If several are as good, it takes the one where left and right are as the drivers see them. The spot stands in the middle of what the plates of the replay leave free. Pieces that are counted, and all pieces of several penalties in one scene, have to be in the picture, and clear of the scores, the card and the keys. The camera goes back only as far as that needs, and prefers a side from which they fill the width of the picture.
- **Looking around.** The mouse, or `W` `A` `S` `D` with `Q` and `E`, leads this camera round the spot. It goes past robots, pieces and containers, never through them. `C` changes to the four cameras of the match. If something stands in the way there, the picture cuts instead of flying through it.
- **Slow motion.** Everything is drawn between two saved pictures, chains and gears included, so also one eighth of the speed is smooth. A chain runs exactly as far as its wheel turns.
- **What belongs to live play stays away:** points that fly up, and the line that helps to aim.

## Modes

| Mode | What the student does | What it teaches |
|---|---|---|
| Free practice | No clock, no opponent | The controls |
| Full match | 3 minutes against a bot (three levels) or a friend | The real thing |
| Precision | Builds a tree beside a finished one in the same container, sees the room in millimetres | Avoiding the -20s |
| Ramp run | Takes the chosen robot's full load over the bumper and back, races their own ghost | Driving with a load |
| Nursery rush | Collects a full set before the rival does | Picking up fast |
| VAR and highlights | Watches a penalty or a great moment again from any angle, with the rule and the points | Why it happened |
| Rewind and fix | Goes back 5 seconds before a mistake and tries again | Correcting at once |
| Driver and operator | One drives, one runs the arm. A choice in practice, in the solo match and against a bot | Teamwork: the rules allow two controllers |
| Last 30 seconds | Starts from a prepared situation and has to finish well | Risk: a loose piece costs 50 |
| Be the referee | Watches a match and calls the violations | Knowing the rules by sight |
| Strategy lab | Runs the three building orders and compares points over time | Which plan suits which robot |
| Tournament day | Plays 5 matches in a row, as at the finals | Steady results |

**Where the home screen shows them.** Under three words: Play, Train and Think. Each has at most four entries in two rows, so the menu never gets higher, however many ways to play there are, and everything stays in view on a small notebook. Most entries are chosen, and Start begins them. An entry with a yellow arrow opens a page of its own. The arrow keys go through all of them. Each word remembers what was chosen there last, so Start always begins what you see. The yellow button and the way to two players stay outside: nobody should have to look for them.

A learning path ties them together: thirteen skills, from the way over the bumper to a win against Champion and a whole tournament. Each has a target in one mode. The large button on the home screen starts the next one, and the page Path shows them all as trees that grow piece by piece. A match that is started for a step shows one line under the clock: what to do now, and with which keys. A warning goes before it. When a block or a tree is what the step asks for, a banner says at that moment that it is done, and it stays done. The result of a solo match then shows the step above the points, because a beginner's first block often ends below zero, and that is no failure. A result that finishes a step leads to the next one. A result that leaves it open says what was missing. `lacks` in `src/progress/path.ts` is the one list of that: a step is done when nothing is on it, and the page puts it into words. Going back is on it for every step that needs a match without that. What is done follows from the results in the browser and from the steps that were reached in the middle of a match, also in one that was started for something else. So nobody who has carried a piece over the bumper is asked to do it. A match of two people proves nothing, because the path is about one person. Nothing is locked. [The plan of phase 4](../plans/2026-12-24-phase-4-training-ground.md#the-learning-path) has the order and the reasons.

### Drills

A drill has one number that can get better. It ends as soon as that number is final or can no longer be reached, says why in one sentence, and never leaves a student waiting for a piece that no robot can pick up. With the setting "Breakdowns" it also ends when a crash breaks something: such a run does not count, in any drill.

**Precision** measures the smallest room that any piece of the new tree had, when it came to rest, to a wall or to the tree that stood there before.

- One tree stands in the container from the start. The best place for the second has the same 32 mm of room on all four sides, so being wrong in any direction costs something. The seed decides which end of the container is free.
- Only three pieces wait on the mat. A fourth on the team's own side would cost points, and one tree is a short loop.
- While a load hangs over the container, the rulers show the room that it will have once it stands. Most hands swing on their way down, and the rulers already count that.
- The display says one move at a time, with its key: go down, let go, take the hand away. "Let go" comes only when the hand is down. It used to come together with the rulers, while the hand was still 19 cm up. Whoever obeyed dropped the tree. Now a test plays a driver who does what the display says, in the moment it says it, and has to earn two stars with every robot.
- A piece that was let go from more than 3 cm up is a mistake of its own. Then the result names the height and not the side with the least room.
- At the start the robot looks aside, at the blocks. If it looked straight ahead, its arm and the display would cover the container and the tree.
- A touch is worth 0 and ends the drill, as it would cost 20 points in a match.
- Every run starts in the camera behind the robot. From the driver's spot the rulers are too small to read, and the task is about them. `C` changes the camera as always, and the camera that was chosen for the matches stays the same.

**Ramp run** measures the seconds from the start line in the lane beside the nursery, straight over the bumper to the turn line 30 cm behind it, and home over the start line.

- The load rides along both ways. Bringing it back teaches the same as setting it down, and placing is another drill.
- The turn line lies straight ahead on purpose. It used to lie on the way along the containers, 55 cm from the border. A driver who stops there a quarter of a second after seeing it rolls on for 70 cm at full speed, over the border. Straight ahead those 70 cm end before the containers.
- The clock stops when the robot is home and its hand points there, to 45 degrees. In a match it has to turn round, too, before it can take the next piece. So driving home backwards is a second way and no secret short cut. Whoever does it reads "Home over the bumper!" on the way, and at home that the robot has to turn round.
- Behind the turn line the display says "Turn round on the spot!". There is no room for a curve between the wall and the border. A modelled driver who holds the keys for driving and turning together came home in 3 of 25 runs, all at Calm and with a curve away from the border. The others missed the finish line, never reached it or lost a block. Three crossed the border: at Normal, when they had stopped first and then curved towards it.
- The clock starts when the middle of the robot crosses the line with the whole load, so picking up takes no time away. It counts to the moment between two physics steps.
- A lost piece, a penalty, a rescue, or a way back before the turn line ends the run without a time.
- The own best run drives along as a ghost. It starts when the student crosses the start line.

**Nursery rush** measures the seconds until the student has a full set at home: two blocks and a cone, the pieces of one tree. The bot has the same task on the chosen level. If it is first, the run has no time.

- It is the beginning of every real match, up to the first tree: the right pieces, in the right order, from the near side of the nursery, and home over the bumper.
- Home is the planting area behind the bumper. A piece counts there once it stands upright, wherever that is, or once the robot has brought it across in its hand. A robot that carries one piece drives three times, one that carries three drives once.
- A step is done for every useful piece in the hand or at home, and the last one when all three are at home. The bot is counted in the same way, so the student sees it coming.
- A piece that falls over takes its step back. There are enough others.
- A penalty or a rescue ends the run. Ramming the bot must never be a way to win.
- The bot does nothing special here. It plays its match and builds its first tree.

**The best run** of every drill, robot and robot speed stays in the browser, with its stars, the time of each step, the way of the robot and the version of the simulator. A new version keeps them, as long as the robots drive as before. When the physics, a robot or a course changes, `EDITION` in `src/replay/edition.ts` gets a new number. Then the old runs stay visible and say their version, but the first new run that counts takes their place. The most stars ever earned stay. When the browser has little room, the ghosts go before the numbers.

**The display of a drill** is made for one glance. A line above the keys says what to do now. Every sentence stands for at least 0.3 seconds, because nobody can read one that flickers. In the middle is the number, on the left the steps, on the right the stars that this run can still earn: a star goes out as soon as its target is missed. A running time is rounded up to tenths, so it never looks better than it is. Below the number stands how far the run is ahead of or behind the best one. It compares the way that is done, not only the times: when had the best run done as much of this step as the robot has now? In the ramp run half of the way home is a turn on the spot, so a radian of turning counts as much as 50 cm of driving. That is worked out five times a second (`src/app/race.ts`). A drill without a ghost compares the times of the steps. A best run from before the physics changed is shown but not raced, because the robots drove differently then.

`Backspace` starts a drill again. It lies far from the driving keys. After a run that counts it waits until the pieces rest and the stars are counted, so nobody loses a finished run. A run that does not count can start again at once. In the pause menu and in a match the key does nothing.

**Stars** come from measurements, never from a guess. `npm run measure` lets [the automatic driver](../robots/robots.md#measured) play each drill with each robot at each robot speed on both sides of the field and writes all results into `src/modes/measured-drills.json`. One star is what the learner reaches in seven of eight runs, so everybody who has understood the drill gets it. Three stars are what the exact driver reaches in three of four. Two stars lie halfway between the good runs of the learner, one in four, and three stars. So two stars need practice, and luck does not earn them. The same rule holds for every drill, robot and robot speed. In the ramp run the first star gives 1.6 times that time, because the learner knows the way and a beginner stops to think. A modelled beginner proves it: it sees everything a quarter of a second late, stops at the turn and turns in taps. Every robot speed has its own stars, so changing the speed earns nothing by itself: a faster robot has to be driven better. Whoever changes it in the middle of a run is measured by the fastest one. In the nursery rush the rival is a Rookie with the same robot, and every win is worth the first star, whatever the time: being first is what the drill asks for.

### What the field shows in a drill

Everything lies there as a coach would lay it on a real mat: tape, a printed word, a small rule. Nothing glows. The official tapes are blue, red and green, so ours are white and black, and nobody takes them for a part of the game.

![Precision: the claw holds a whole tree over a container beside a finished one. Small green rules show the room on each side, 30 mm at the smallest](../media/precision.jpg)

- **Lines.** What counts is the thin black line in the middle of the tape. It lies exactly where the judge measures. The word stands beside it, on the side of the bumper, and turns to whoever looks. So TURN comes before its line: whoever stops at the word has not gone too far.
- **Goals.** Four corners of tape. Around a piece they lie just outside its place, so the piece never covers them, and in a large area just inside.
- **Rules.** They begin at the piece and end at the wall, exactly between the two points that were measured. A wall in front of them lets them through faintly, a piece or a robot hides them.
- **Numbers.** The smallest room always has one, and a thin line leads to it when there is no place beside the rule. The others get one only where it fits. No number covers a piece near the container or the hand. They are rounded down, so the picture never promises more room than there is.
- **The ghost.** It stands where the best run was at the same time after the start line, with the arm where it was then. The run is recorded without the pieces, so the ghost holds none. It has a hole around the hand and the body of the own robot, and fades when it comes close to the camera.

![Ramp run: the robot is over the finish line, the best run is still at the bumper as a robot of glass, and the board says 0.7 s ahead](../media/ramp-run.jpg)

Both come from the same moment as the robot in the picture, which is up to 30 ms behind the physics. Otherwise the ghost would seem to win or lose a few centimetres.

## Tournament

Five matches against five other teams, as on the day of the finals. A tournament never changes a match: the session, the referee and the bot are the same as in a full match. It only decides who comes next, which pieces lie in the nurseries, and what is written in the table.

**The other teams** are named after trees. Each has a robot, a level and a way to play that fits both. Two are Rookies, two are Regulars, one is a Champion. They get stronger from match to match, by the points that each was measured to reach with its robot. So a Champion with a slow robot can come before a Regular with a fast one: the robot counts as much as the driver. The seed of the tournament decides who comes and what lies in each nursery. Wherever a match, its result or its replay would say "the bot", it says the name of the team.

**Their results are real.** While you play, the other four teams play each other, two against two. They are not on your screen, so their points come from [a file with matches that our bots really played](../../src/modes/tournament/match-book.json). Every line has the two teams, the seed and the points, so anybody can play the same match again. The first team is red, and two teams change sides from match to match. `npm run measure:tournament` writes the file. The points of the team that you meet come from your own match.

**The table** shows the sum, the average and the best match of each team. The sum gives the place. Teams with the same sum share a place. The page says that nobody has published how the real competition adds up its games ([reading 14](../competition/rule-interpretations.md)).

**One robot.** A real team brings one robot, so the robot and the crew of the first match stay to the end. Whoever chooses another robot later is asked: go on with the first one, or begin a new tournament.

**Stopping is allowed.** The browser keeps the tournament after every match. A match that was left does not count. It begins again with other pieces, so nobody can try the same nursery twice, and the page says how often that happened. When two tabs play the same match, the first result counts, and the other tab says that its result does not.

**The last step of the learning path** is a tournament that one person has played to its end, whatever the place. Its five matches also count for the other steps, as every match does.

**Between two matches** there is no clock. The page shows what happened, the table, the two other matches of this round, the robot of the next opponent, and one piece of advice: the rule that has cost most points so far. Before the last match it says instead how many points are missing to the team above, and how far the team below is. After the last match it shows how far the five results lie apart, what the average would be without the worst one, and a button to the mode that trains what cost most. Whoever won most matches and still stands in the lower half reads why: points decide here, not wins.

## Sound

The page makes every sound itself, with numbers. There are no sound files, so there is nothing to download and no licence to ask for. And a motor can do what no recording can: follow its real speed.

**It hears what you see.** The sound is worked out from the same positions as the picture: how fast a wheel turns, how fast a claw closes, how suddenly a block stops. So your robot, the bot, a friend and a replay all sound by the same rules, and nothing can be heard that did not happen.

**Why a motor sings.** In every gearbox teeth meet teeth, and each meeting is a small knock. A wheel at full speed turns about 5.3 times a second. The stage of gears before it turns 3.6 times as fast, and 55 teeth meet in each turn. That makes 1,050 knocks a second, and the ear hears a tone. A second stage gives a tone of 290 Hz. Drive slowly and both go down. No gear runs quite round, so every tone has weaker ones beside it. A motor that works hard is louder and brighter. The left and the right motor differ by half a percent, and that is why two of them make a rough sound together.

| You hear | How it is made | What it tells you |
|---|---|---|
| Drive motors | Two gear stages and the chain, louder with the current | How fast you are, and when a wheel spins without grip |
| Arm or lift | Its own gears. The Core Hex motor of the arm is rougher than the HD Hex motor of the lifts | It moves, and it has arrived when it stops |
| Servo | A short high "zip" | The claw or the wrist moves |
| Servo that holds | A quiet low hum, 50 small pushes a second | The claw still presses on a piece. At Roller Tube it is the other way round: a rubber band closes its arms, so its servos work while they are open |
| Grip | A soft rub of foam, or a dry clack | A piece is in the claw, or nothing |
| Wheels | A soft rush on the mat, a rougher one on the bumper, a scrape when they slip | Where your wheels are |
| Knocks | Wheels on the bumper, foam on the mat, on foam or in a container, the wall, another robot. The faster, the louder and brighter | How hard it was |

**Signals** are short notes of wooden bars, from one scale, so that they fit together. One tone counts down and a chord starts the match. The higher a block or cone stands, the higher its note, and a finished tree plays all of them. Lost points go down, and out of the scale. A penalty is no bar but a whistle, and one is enough for everything that went wrong in the same moment. In the last ten seconds every second ticks. Of the opponent you hear only penalties, finished trees and a new leader, and all but the last one are quieter.

**How loud.** Off, low, medium and high, in the settings and in the pause menu. `M` switches the sound off and on again on every page, and in a match of two `Y` does. Nothing is louder than the start signal, and a limiter holds back whatever adds up. What comes often is quiet: a tick has 12 dB less than the start.

**When it is silent.** Before the first click or key, because browsers want it so and schools too. In a pause and when the window is not in front. A robot that stands is silent, too, unless a servo of its hand holds something. If the computer cannot play sounds, the game goes on without them.

**Two players.** The robot of the left player sits a little to the left, the other one a little to the right, as in the picture. Each has 3 dB less, so two robots together are as loud as the one of a player alone. A signal comes from the side of the one whom it is for. With one player the robot of the opponent is quieter and duller, because it is farther away.

**Slow motion** sounds lower, like a tape that runs slowly, but not as low as a real tape: small loudspeakers could not play that. Signals stay away in a replay.

**The hall** answers softly. When two robots play against each other, people come to watch: against a bot, against a friend and in the tournament. They murmur, and they get louder after a finished tree and at the end. In practice, in a drill and in the solo match nobody talks, so that you hear your own robot. `hasSpectators` in `src/modes` decides it.

**What it costs.** All sounds are made once, beside the page, after the first click. Then the page needs about a tenth of a millisecond for each picture of a full match, measured on the notebook that all our speed numbers come from. Beside the page, the browser needs 9 % of one processor core to mix the sound of two robots. A full match runs at 60 pictures a second with the sound and without it. The number of sounds at the same time has a limit. We sent 20 matches of three minutes through it, faster than in real life: after the first one the browser kept 283 parts of sounds, after the last one 283. Robots get their voices only while the loudspeaker runs, because a browser throws nothing away while it rests. A test plays match after match, with the sound on and off, and no part may stay.

**What is known and what is guessed.** The gear ratios are [from REV](../robots/rev-kit.md). That the planetary gears run in a ring with 55 teeth follows from these ratios, but REV does not say it. The teeth inside the Core Hex motor and inside the servo are guesses, and so is the hum: a control hub tells a servo 50 times a second where to stand, and we took that as its tone. How loud the parts are against each other is a guess, too. Nobody has compared the sounds with a real robot from this kit yet.

## The hall

A match against another robot should feel like the day of the match. So the hall is full: barriers, a referee at a table and one at the corner, a scoreboard, tables where other teams work on their robots, and people who watch. You see people exactly where you [hear them](#sound). When you are alone on the field, the same room is empty and quiet. A learner needs nobody who looks on.

**The pieces come first.** The field has the strongest colours in every picture. Clothes, banners and tables have calm colours, and a little air lies over them, as over everything that is far away. Behind the containers the floor stays free. From the places of the drivers you see legs, barriers and the feet of the scoreboard there, never a face or a banner.

**Nobody is in the way.** Whoever comes between your camera and the field fades away. So the free camera can go round the field, and your own driver never blocks your view.

**People are models.** They look like the small figures in a model of a house: true sizes, simple shapes, no faces. They stand, look round every few seconds and shift their weight. For a finished tree some of them lift their arms, at the end of a match most of them do. In a pause and in a replay that stands still they stand still, too. They never move when the computer is set to less motion.

**The scoreboard** shows the time and both scores from the same message as the display. In a replay it shows those of the moment that is replayed. It stands at the back barrier, at the height of the eyes. A board that hangs high looks grand, but a camera that follows a robot hardly ever sees it. Hold the camera low, and the board is in the picture. In the usual picture of the drivers it stays behind the match display.

**No names.** The banners have a small plant and nothing else. There is no school, no company and no logo in the hall, and no real person.

**How it is made.** Everything comes from code. Nothing is downloaded. The light is worked out once, when the hall is built: daylight, the sun through the windows and the soft shade in every corner. It is then part of the colours, so a picture needs no extra lamp and no extra shadow. The people of one part of the hall are a single mesh, and the graphics chip moves their heads and arms. The menu builds the hall last, after the field and all robots, in small steps after each picture. So the menu answers as fast as without it, and the match does not have to wait for it. Every new part is drawn once where nobody sees it, because the first drawing takes many times as long as all later ones. Whoever presses Start before the hall is done waits a little longer for the first picture of the match, and then everybody is there.

**What it may cost.** At most 1.5 ms for each picture, on the notebook that all our speed numbers come from. The hall has six parts, from the most important to the least: barriers with the referee's table and the scoreboard, people at the barriers, tables, the teams at them, the steps at the back wall, the people on them. Each part [says what it costs](physics-notes.md#drawing), and the quality of the picture decides which ones there is time for. A window in two halves has the same hall: each half shows half as much, so both together cost no more. On the lowest quality the hall is empty. The automatic quality empties it first when pictures come a little late, and only then makes them coarser.

## Phases

Every phase ends in something complete: tests pass, documents match the code, the site is updated, and a release is published. Work can stop after any phase and continue later.

| Phase | Release | What a student can do afterwards |
|---|---|---|
| 1. The field | v0.1 | Drive the Class Bot Plus on the field in its official sizes, build trees, play a 3-minute solo match with full scoring and a penalty log |
| 2. Choose your robot | v0.2 | Swipe through three robots, drive each, compare measured results |
| 3. The opponent | v0.3 | Play a full match against a bot on three levels, with animated scores and a results screen |
| 4. Training ground | v0.4 | Precision placement, ramp run, nursery rush, learning path |
| 5. VAR | v0.5 | Replays with reasons, highlights, rewind and fix |
| 6. Two players | v0.6 | Versus and driver-and-operator on one keyboard |
| 7. Think like a team | v0.7 | Strategy lab, last 30 seconds, be the referee |
| 8. Tournament day | v0.8 | Five-match tournament, sound, final look of the arena |
| 9. Version 1.0 | v1.0 | The same game, lighter and faster: refactoring, performance, video and finished documentation |

Choosing a robot comes second because it is the most urgent real decision: applications for 2027 close on 1 March and need a video of a working robot.

After 1.0, in any order: tablets and phones, gamepad, code mode with FTC-style commands, accounts and the team's own robot.

## Quality bar

- 60 frames per second at 1080p on an Intel Core Ultra laptop with integrated graphics; quality steps down by itself when a computer is slower.
- At most 300 kB before the menu can be used, and 3 MB for the whole game without its films, zipped as they are sent.
- Every rule in the referee table has at least one automated test that triggers it, one that comes close and does not, and, where it can repeat, one for counting again.
- Physical checks run automatically: a finished tree stands for 10 seconds, the claw holds each piece, each robot crosses the bumper.
- Any place where the simulation differs from reality on purpose is written down in [the physics notes](physics-notes.md).

## Repository

- Name `habitat-rebuilder-sim`, public, MIT licence, topics, description, releases with notes, a site on GitHub Pages.
- `README.md` with banner, badges, short video and quick start, and [an index](../README.md) of all documents.
- `AGENTS.md` tells an AI session how to work here, and `.claude/CLAUDE.md` points to it; [the status page](../status.md) says what works, what does not and what is next.
- Each phase is a milestone with its issues and has a branch of its own; [CONTRIBUTING.md](../../.github/CONTRIBUTING.md) describes the way from an issue to a release.
- Everything public is in English. Team-only notes stay in `private/`, which git ignores.

## Left to the builder

Colours and typography, sound, bot tuning, file names inside each layer.
