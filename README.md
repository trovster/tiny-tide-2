![Tiny Tide 2: Make waves. A red speedboat leaps off a floating ramp with the others right behind it.](public/assets/img/og-image.jpg)

# Tiny Tide 2

> **Make waves.**

[![Play Tiny Tide 2](play-the-game.svg)](https://tiny-tide-2.games.trovster.com)
<br>
[Find out more](https://games.trovster.com/tiny-tide-2/)

Six boats, a lot of open water, and waves that are all your own fault. Race five regulars round the same small islands that the delivery boat works in the week, in places it would never dream of going at that speed.

- **Get some air.** Every second off the water fills the boost. The floating ramps are the easy way. A big swell works too, and so does the wake of whoever is in front.
- **Don't follow anyone.** The water right behind another boat is churned up: slower, with less to hold on to. Go round, or jump across.
- **There are no brakes.** Ease off early and let the hull bite, or go astern. The floats round the inside of each bend will bounce you back, and the buoys won't.

There are four boats, each in eight colours with any number from 00 to 99.

| Boat | |
| --- | --- |
| Nipper | A runabout with too big an outboard. The quickest away |
| Duchess | A mahogany launch. Holds the tightest line, and moves over for nobody |
| Fan Club | An airboat. Slides everywhere, and is the only one that steers in mid-air |
| Hot Water | A hydroplane. The fastest, the longest jumps and the widest turns |

And six courses. Finish in the top three to open the next.

| Course | |
| --- | --- |
| Regatta Bay | Wide bends round one big island, in the morning |
| Pot Luck | Tight and twisty, at noon |
| Skerry Go Round | Long, fast curves between the rocks, at sunset |
| Choppy Channel | A storm, with waves big enough to jump off |
| Night Boat | Round the houses in the dark, by the light of the buoys |
| Ice Breaker | Between the icebergs, past the penguins |

Rivals come in Polite, Pushy and Rude. There's a star for beating each, and beating the rude ones earns all three.

## Controls

| | Keyboard | Touch |
| --- | --- | --- |
| Steer | ← → or A D | Pads, bottom left (or a thumbstick, in the pause menu) |
| Ahead / astern | ↑ ↓ or W S | Pads, bottom right |
| Slow down | Space | Astern pad |
| Boost | B | Pad, bottom right |
| Horn | H | – |
| Back to the middle of the course | R | Button |
| Pause / mute | P or Escape / M | Buttons |

It plays on iPhones, iPads and desktops, and works offline once it has loaded.

## Development

Use Node 24 (`.nvmrc`).

```sh
npm ci
npm run dev          # http://localhost:5173/
npm test             # the courses, the boats, jumps and boost, and a race on every course
npm run build        # type check and production build
node tests/play.mjs  # the computer races every boat on every course and reports the times (add a number for one course)
```

`?unlock` opens every course, `?course=3` starts one, `&manners=1` to `3` picks the rivals, and `?touch=1` shows the touch controls on a desktop.

Three.js, TypeScript and Vite; every model is built in code. The simulation draws nothing, so the tests can run whole races:

- `src/sea/` came from [Tiny Tide](https://github.com/trovster/tiny-tide): the swell and the wakes, the land, the water, the light, the sounds and the controls.
- `src/game/Courses.ts` is where to add a course: its corners, ramps, islands, weather and laps. Islands are cut back to fit round it.
- `src/game/Boat.ts` has the four boats and how they move, jump and boost. `Models.ts` draws them.
- `src/game/Track.ts` turns corners into a course and finds the quickest line, `Driver.ts` follows it, and `Race.ts` has the rivals and the rules. They started out in [Tiny Tarmac: Open Wheels](https://github.com/trovster/tiny-tarmac-open-wheels).

A push to `main` tests, builds and deploys the game to GitHub Pages. See `docs/artwork.md` to draw the icons, logo and social card again.

## Credits

[Barlow](https://github.com/jpt/barlow) (SIL Open Font License) and [Hugeicons](https://hugeicons.com) (MIT License).
