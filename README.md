<div align="center">

<a href="https://getsyoueverytime.nven.me"><img src="press/banner.jpg" alt="Gets You Every Time. A small figure in a big coat and a red cap reaches for a red balloon above a carnival at sunset." width="100%"></a>

<em>Follow the red balloon. Mind the floor.</em>

<a href="https://getsyoueverytime.nven.me"><img src="press/play.png" alt="Come in and play" width="260"></a>

**[getsyoueverytime.nven.me](https://getsyoueverytime.nven.me)**

Free, in your browser. Nothing to install.

</div>

<br>

A carnival at dusk. A runaway balloon. A floor that was there a moment ago.

**Gets You Every Time** is a small 2D platformer in five short chapters. You run, jump and float on an oversized coat, while somebody who knows this place very well tells you all about it.

It is more than a jumping game. It is a story, so take your time and read what you're told.

<br>

<table>
  <tr>
    <td width="50%"><img src="press/title.jpg" alt="The title screen, with the balloon tied to its last letter"></td>
    <td width="50%"><img src="public/play-floor.jpg" alt="The first room, with a poster, a bench and a big wheel at sunset"></td>
  </tr>
  <tr>
    <td width="50%"><img src="public/play-wheel.jpg" alt="Floating past the big wheel on an open coat"></td>
    <td width="50%"><img src="public/play-lake.jpg" alt="Crossing a lake at dusk, where only the real platforms have a reflection"></td>
  </tr>
</table>

## What to expect

- 🎪 **29 rooms in five chapters.** Ride tin ducks, climb a big wheel, and look for the truth in the water.
- 🧥 **A coat that flies.** Hold jump and it opens like a kite.
- 🏮 **Falling helps.** Every fall leaves a lantern behind, and it lifts you on your next try.
- 🎵 **One tune, five ways.** The waltz changes with every chapter.
- 💛 **Kind to everybody.** Slow the game down, soften the motion, be caught on the long climbs, or skip any room.

> This story has some sad parts. Nobody dies.

## How to play

| | Keyboard | Gamepad | Phone |
|---|---|---|---|
| **Move** | <kbd>←</kbd> <kbd>→</kbd> or <kbd>A</kbd> <kbd>D</kbd> | Stick or D-pad | Buttons on the left |
| **Jump** | <kbd>Space</kbd>, <kbd>↑</kbd> or <kbd>W</kbd> | A or ✕ | Button on the right |
| **Float** | Hold jump in the air | Hold jump in the air | Hold jump in the air |
| **Skip a scene** | <kbd>E</kbd> | Y or △ | Tap twice |
| **Pause** | <kbd>Esc</kbd> | Start | Button at the top |

Phones play it sideways and full screen. On an iPhone, add it to the home screen to get the whole screen.

## Finished it?

Then read **[the story behind it](https://getsyoueverytime.nven.me/about/)**. Please play first.

> [!WARNING]
> This repository gives away the ending, above all `art/` and `src/content/`.

<br>

---

<details>
<summary><b>For developers</b></summary>

<br>

Made with [Phaser 4](https://phaser.io), TypeScript and Vite. The rules of the game run apart from the drawing, always in the same way, so tests can prove that every room can be finished.

You need Node 22.12 or newer, and [pnpm](https://pnpm.io).

```sh
pnpm install
pnpm dev
```

| Command | What it does |
|---|---|
| `pnpm check` | Type check, unit tests and production build |
| `pnpm test:e2e` | Plays every room in a real browser (first run: `pnpm exec playwright install --only-shell chromium`) |
| `pnpm solve` | Finds a winning route for every room. Run it after changing a room or the movement |

| Folder | What is in it |
|---|---|
| `src/core` | The rules of the game, without any drawing |
| `src/content` | Rooms and every spoken line |
| `src/scenes` | Drawing, the opening, the walks and the ending |
| `src/audio` | The tune and its arrangements |
| `art` | Every picture. A new one with the same name in `art/custom` replaces the one in `art/drawn` |

**Hosting.** The game is a folder of plain files, hosted on Cloudflare. The build command is `pnpm build` and the output folder is `dist`.

</details>

## Credits

The music of the still water, the last scene and the credits is the game's own tune, arranged in `scripts/compose.ts` and played with recordings from [VSCO 2 Community Edition](https://github.com/sgossner/VSCO-2-CE) by Versilian Studios (CC0). The fireworks are made from [25 CC0 bang / firework SFX](https://opengameart.org/node/92774) by rubberduck and [a rocket](https://freesound.org/people/Kinoton/sounds/347163/) by Kinoton (both CC0). The game generates all other sound.

Two files are kept but not played at present:

`src/audio/home-was-you.mp3` is "Home Was You" by Scott Buckley, released under CC-BY 4.0. www.scottbuckley.com.au
It was shortened for this game: 0:02 to 1:20, then 2:56 to the end.
Song page: https://www.scottbuckley.com.au/library/home-was-you/
Licence: https://creativecommons.org/licenses/by/4.0/

`src/audio/bittersweet.mp3` is "Bittersweet" by Kevin MacLeod (incompetech.com), licensed under CC BY 4.0: https://creativecommons.org/licenses/by/4.0/

<br>

<div align="center">

Made with love by **NVEN**

<a href="https://getsyoueverytime.nven.me">🎈 Come in</a>

</div>
