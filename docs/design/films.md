# Films

The trailer, the tutorial and the small loops in the README are made by code. When a robot gets a better look, one command films everything again:

```bash
npm run films
```

This takes one to two hours. You need Google Chrome, a graphics card and [ffmpeg](https://ffmpeg.org). The titles are set with [HyperFrames](https://github.com/heygen-com/hyperframes), which `npx` downloads the first time.

## Before a release

Films are large, so they go into the repository only once for each version, after the last change to robots, light and screens:

1. Run `npm run films`. Use the computer for nothing else meanwhile.
2. Watch every film from beginning to end. A robot that drives differently can leave the picture.
3. Do what the tutorial says, in the simulator, at the same time. Is every line there when you need it?
4. Commit `docs/media`. Together these files stay under 30 MB.
5. Publish the release with the whole films from `dist-films/site`. [The command](../../.github/CONTRIBUTING.md#from-an-issue-to-a-release) is in the list for a release.

## How a film gets onto the site

The whole films are too large for the repository, so they hang on a release. Whenever the site is published, [bring.ts](../../tools/films/bring.ts) copies them from there into the folder `films` of the page, each one from the newest release that has it. Since a release comes after the page, [a small workflow](../../.github/workflows/films.yml) publishes the page again after every release.

- Without a film the page is published as it is, and its link in the README leads to "not found" until the release is out.
- When a film does not arrive whole, the page is published without it and the run shows a warning.
- The package for classrooms without internet is built from the code alone, so it has no films and does not grow.

## What is real

Every film shows real matches: the same physics, the same referee and the same drawings as in the simulator. The robots are driven by the automatic driver, by bots, or by keys that somebody wrote down. Only the camera belongs to the film. Slow motion and time lapse are used, and the clock on the scoreboard always tells the true time of the match.

- **The trailer** shows one match, from the countdown to the result. A bot sits in the seat of the player too, and takes a rest after each tree, as people do. Only the collision comes from another match, because no bot drives like that: somebody wrote down its keys.
- **The tutorial** shows one tree from the menu to the 140 points, without a cut and without slow motion, at the calm speed that a beginner gets. The automatic driver waits a moment before each key, so that people can follow.

## How a picture is made

A film does not record the screen. The [stage](../../tools/films/stage/stage.ts) stops time, moves the match on by a sixtieth of a second and takes a picture, as slowly as the computer needs. So a film has exactly 60 even pictures a second on any computer.

Each picture is the sum of 6 to 32 exposures at slightly different moments and places on the lens. That gives soft edges, a blur on everything that moves fast, and a background that is out of focus, like in a real camera.

## The three steps

| Step | What it does | Where the result goes |
|---|---|---|
| `node tools/films/shoot.mjs` | Films the takes. Their list is in [scenes.ts](../../tools/films/stage/scenes.ts) | `dist-films/takes` |
| `node tools/films/cut.mjs` | Cuts takes together and lays titles on them. Each film is a page in [edit](../../tools/films/edit) | `dist-films` |
| `node tools/films/share.mjs` | Makes small loops for the README, and whole films for the site | `docs/media`, `dist-films/site` |

Each step also takes names, for example `node tools/films/shoot.mjs bumper`. For a quick look, `SIZE=960x540 EVERY=12 EXPOSURES=4` films only every twelfth picture, small and rough. `LOOK=1.5,8,20 node tools/films/cut.mjs trailer` then shows the words at these seconds, without cutting the whole film. Every cut checks its page first, because a mistake in a script would leave a film without words.

## A new take

A take says which match, from when, how long, and where the camera is. Write the start as something that happens, not as a time: `{ rule: 'S-TREE', plus: -0.5 }` begins half a second before the first tree of the blue robot. The film then still fits when a robot drives differently one day. With `seek` the stage plays one seed after the other until it finds the match that the film wants to tell: for the trailer one that the last tree wins, for the tutorial one with a quick first tree. If it finds no late win, change the number of `trees` that the player brings. A quick look does not search and takes the first seed.

Takes of the same match that follow each other are filmed in one go, so keep them in the order of the match. Otherwise the stage plays the match again from the start for each of them.

The words of the tutorial need no times. The stage writes down when each key is pressed, and [the cut](../../tools/films/edit/first-tree/index.html) says beside which key a line appears.

## Why loops in the README

GitHub removes `autoplay` from a video, so a film there waits as a gray box for a click. An animated WebP starts by itself, with all 60 pictures a second. It gets large, so a loop is short: under 8 MB, or people with a slow line wait too long. A film as a file of a release does not help either: the browser saves it instead of playing it. So the README shows loops, and the trailer and the tutorial lead to the whole film on our site. People who asked their computer for less motion see a still picture.
