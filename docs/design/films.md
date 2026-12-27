# Films

The trailer, the tutorial and the small loops in the README are made by code. When a robot gets a better look, one command films everything again:

```bash
npm run films
```

When something stops it, give the same command again: it goes on where it was. `npm run films -- trailer` makes only one film and what it needs. You need Google Chrome, a graphics card and [ffmpeg](https://ffmpeg.org). The titles are set with [HyperFrames](https://github.com/heygen-com/hyperframes), which `npx` downloads the first time.

## Before a release

Films are large, so they go into the repository only once for each version, after the last change to robots, light and screens:

1. Run `npm run films`. Use the computer for nothing else meanwhile. Two browsers film side by side. `LANES=3` in front of the command makes it three, but on a notebook with 16 GB a third one filled the memory and made the work only an eighth faster. For version 0.3 it took an hour and a quarter, although other programs used the computer too: 39 minutes for the 22 takes, the rest for the cuts and loops.
2. Watch every film from beginning to end, not only a few pictures. A robot that drives differently can leave the picture.
3. Do what the tutorial says, in the simulator, at the same time. Is every line there when you need it?
4. Commit `docs/media`. What the README loads stays under 30 MB, and any other page under 10 MB. A test adds it up. The old loops stay as they are, so make only the new ones: `npm run films -- replay`.
5. Publish the release with the whole films from `dist-films/site`. [The command](../../.github/CONTRIBUTING.md#from-an-issue-to-a-release) is in the list for a release.

The films of version 0.3 were made from commit 37472a3. The physics changed a little after that, so today the same matches can end differently: other points, another second for the last tree. The films are not wrong because of it: they show the game, not a promise how a match ends. The next `npm run films` looks for matches that tell the same story by itself.

## How a film gets onto the site

The whole films are too large for the repository, so they hang on a release. Whenever the site is published, [bring.ts](../../tools/films/bring.ts) copies them from there into the folder `films` of the page, each one from the newest release that has it. Since a release comes after the page, [a small workflow](../../.github/workflows/films.yml) publishes the page again after every release.

- Without a film the page is published as it is, and its link in the README leads to "not found" until the release is out.
- When a film does not arrive whole, the page is published without it and the run shows a warning.
- The package for classrooms without internet is built from the code alone, so it has no films and does not grow.

## The picture of a shared link

When somebody sends the address of the simulator in a chat, the chat shows [share.jpg](../../public/share.jpg). The page for phones shows the same picture before the film starts. It is the last picture of the take `share`, cut to 1200x630. The head of [index.html](../../index.html) says its size, and a test checks that. Take a new one when the robots or the light change much:

```bash
SIZE=1280x720 EVERY=2 node tools/films/shoot.mjs share
ffmpeg -sseof -0.1 -i dist-films/takes/share.mp4 -vf crop=1280:672,scale=1200:630 -update 1 -q:v 4 public/share.jpg
```

## The picture before the field

The field needs a moment until it is built. Until then the page shows a still picture of it, `src/ui/styles/field-blue.webp`, or `field-red.webp` for those who play on the red side. It has no robot, because the page cannot know yet which one you have chosen. The camera, the light and the pieces are those of the menu, so the field comes without a jump. Draw both pictures anew when the hall, the light or the camera of the menu changes:

```bash
node tools/films/still.mjs
```

Each has about 9 kB, and [a test](../../tests/first-load.test.ts) keeps them small.

## What is real

Every film is played and not drawn: the same physics, the same referee and the same pictures as in the simulator. The robots are driven by the automatic driver, by bots, or by keys that somebody wrote down. Only the camera belongs to the film. Slow motion and time lapse are used, and the clock on the scoreboard always tells the true time of the match.

- **The trailer** shows one match, from the countdown to the result. A bot sits in the seat of the player too, and takes a rest after each tree, as people do. Only the collision comes from another match, because no bot drives like that: somebody wrote down its keys.
- **The replay** in the README shows an arranged match. None of the matches that we looked through had four loose pieces on one side. So a [small driver](../../tools/films/stage/collector.ts) of the film sets one block after the other onto the mat. The decision, the replay and its camera are those of the simulator.
- **The tutorial** first shows the finished tree, because nobody can build what they do not know. Then it shows the whole way there, from the menu to the 140 points, without a cut and without slow motion, at the calm speed that a beginner gets. The automatic driver waits a moment before each key, so that people can follow. The words on the keys and the yellow circle belong to the film: the circle goes around the aim ring while a line talks about it. In the README the film is half as large, so everything has to be readable at 960x540 too.

## How a picture is made

A film does not record the screen. The [stage](../../tools/films/stage/stage.ts) stops time, moves the match on by a sixtieth of a second and takes a picture, as slowly as the computer needs. So a film has exactly 60 even pictures a second on any computer.

Each picture is the sum of 6 to 32 exposures at slightly different moments and places on the lens. That gives soft edges, a blur on everything that moves fast, and a background that is out of focus, like in a real camera.

## The steps

| Step | What it does | Where the result goes |
|---|---|---|
| `node tools/films/plan.mjs` | Plays all matches ahead without a picture, and notes when each take begins | `dist-films/plan.json` |
| `node tools/films/shoot.mjs` | Films the takes. Their list is in [scenes.ts](../../tools/films/stage/scenes.ts) | `dist-films/takes` |
| `node tools/films/cut.mjs` | Cuts takes together and lays titles on them. Each film is a list of shots or a page in [edit](../../tools/films/edit) | `dist-films` |
| `node tools/films/share.mjs` | Makes small loops for the README, and whole films for the site | `docs/media`, `dist-films/site` |

`npm run films` does them in this order. The last three also take names, for example `node tools/films/shoot.mjs bumper`. For a quick look, `SIZE=960x540 EVERY=12 EXPOSURES=4` films only every twelfth picture, small and rough. Every size shows the same page, laid out for 1920x1080, so what you see small is what the film becomes. `LOOK=1.5,8,20 node tools/films/cut.mjs trailer` then shows the words at these seconds, without cutting the whole film. Every cut checks its page first, because a mistake in a script would leave a film without words.

No word and no key may lie outside the picture. [A check](../../tools/films/inside.ts) looks ten times a second, in every take that shows the display or the keys, and in every cut before it is made. When something is cut off for a third of a second, the whole command stops and says where: `first-tree at 0.3 s, "W" on the left`. The keys, the trailer and the tutorial also keep 4% of the width free on both sides.

## A new take

A take says which match, from when, how long, and where the camera is. Write the start as something that happens, not as a time: `{ rule: 'S-TREE', plus: -0.5 }` begins half a second before the first tree of the blue robot. The film then still fits when a robot drives differently one day. With `seek` in [games.ts](../../tools/films/stage/games.ts) the plan plays one seed after the other until it finds the match that the film wants to tell: for the trailer one that the last tree wins, for the tutorial one with a quick first tree. Write a seed that it found into the file, and the next plan begins there. If it finds no late win, change the number of `trees` that the player brings. A quick look needs no plan and takes the seed as it stands.

Takes of the same match that follow each other are filmed in one go, so keep them in the order of the match. Otherwise the stage plays the match again from the start for each of them. Leave half a second between two takes for the same reason. A very long take is filmed in parts by several browsers and joined afterwards. That gives the same pictures as filming it in one piece.

A camera near the floor needs a free view, and in every match the pieces lie somewhere else. Put such a camera into `clear(...)`: when a cone, a block, the other robot or the bumper hides the hand, it walks around the hand until it sees it.

For a match of two friends write `isFriend: true` beside the other robot in the game. A bot drives each of the two, and the picture has two halves. The camera is asked once for each half and gets the team that sits there, so it can stand somewhere else for each of them.

## A new version of the simulator

The trailer needs a new shot then, not a new film:

1. Add a take to [scenes.ts](../../tools/films/stage/scenes.ts). `mode` in its game chooses the mode, for example a drill. `best` says who drove the best run of the drill before, and that one drives along as a robot of glass.
2. Add one entry to [the shots of the trailer](../../tools/films/edit/trailer/shots.ts): the take, its seconds, and at most one short line. Everything after it moves by itself, and the loop in the README finds its shots by their names.
3. Take out an older shot if the trailer gets longer than 40 seconds. A test checks that, and that every line stays long enough to read it.
4. Run `npm run films -- trailer`.

The words of the tutorial need no times. The stage writes down when each key is pressed, and [the cut](../../tools/films/edit/first-tree/index.html) says beside which key a line appears.

## The next loops

A new version brings one or two loops. A camera that stands still keeps them small. Since the README stays under 30 MB, an older loop moves to the page that explains what it shows: the gears went to [the robots](../robots/robots.md#arm-and-lift) with version 0.4, and the cameras went to [the design](simulator-design.md#driving) with version 0.5.

| Loop | Version | What one sees | Seconds |
|---|---|---|---|
| `ramp-run` | 0.4 | The whole run over the bumper and back. The best run so far waits at the line as a robot of glass and keeps level until the turn. When the robot crosses the finish line, the glass one is only at the bumper. The display says how far ahead the robot is | 4.4 |
| `precision` | 0.4 | A whole tree goes down beside a finished one. Four small rules show the room to the walls and to the other tree. The one at the wall turns from red to green when there is enough room for the first star. At the end one rule stays, the one that counts. The display stays out, because it has no number before the end | 3.6 |
| `replay` | 0.5 | Too many loose pieces. The match runs in normal light until the fourth block lies still. There it stops, and everything goes dark except these blocks. They get the numbers 1 to 4, and the card says the rule and its price. The yellow strip that opens a replay comes again at the end, and under it the loop begins again | 5.6 |
| `friends` | 0.6 | A match of two friends. Both bring their second tree over the bumper. Red sets it down first and leads by 140 points, then drives back while blue draws level. The camera stands behind the containers, so both robots stay in the picture the whole time | 5.6 |

The loops of version 0.4 were made from commit e58b0fa, after the stars were measured again. Film them again whenever the stars change: the display and the colour of the rules show them. The loop of version 0.5 was made from commit 5855de4 and the one of version 0.6 from commit 1827cde.

A take with `replay` plays the match past the decision and then opens the replay as the simulator does. It names the rule that people should see. The camera of the replay finds its place by itself, so such a take has none of its own. The list on the right and the row of buttons stay out of the film: in the README nobody could read or press them. What stays is the word "Replay", the score of that moment and the card.

The trailer and the tutorial stay those of version 0.3 until somebody films them again. The site takes each film from the newest release that has it. The trailer has a shot for the drills ready.

## Why loops in the README

GitHub removes `autoplay` from a video, so a film there waits as a gray box for a click. An animated WebP starts by itself, with all 60 pictures a second. It gets large, so a loop is short: under 8 MB, or people with a slow line wait too long. A camera that moves costs the most, because every picture is then new: the 360 pictures of the gears took 5.8 MB, the 432 pictures of the three robots with a still camera only 2.7 MB. When a loop does not fit into its limit in [films.ts](../../tools/films/films.ts), the work stops and says so. Make it shorter then, or give it room that another loop does not need. A film as a file of a release does not help either: the browser saves it instead of playing it. So the README shows loops, and the trailer and the tutorial lead to the whole film on our site. People who asked their computer for less motion see a still picture.
