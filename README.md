# Gets You Every Time

A small 2D web platformer about a carnival, a red balloon and floors that cannot be trusted. All five chapters and the ending are playable.

```
pnpm install
pnpm dev
```

Open the address it prints. **Move:** arrows or A/D. **Jump:** Space, up or W. Hold it to float. **Skip a story scene:** E. **Pause:** Esc. Gamepad and touch also work. On phones the game fills the screen and plays sideways; on an iPhone, add it to the home screen for the full screen.

`docs/STORY.md` contains the full story, including the ending. Play first.

| Command | What it does |
|---|---|
| `pnpm check` | Type check, unit tests and production build |
| `pnpm test:e2e` | Plays every room in a real browser (first run: `pnpm exec playwright install --only-shell chromium`) |
| `pnpm solve` | Finds a winning route for every room. Run it after changing a room or the movement |

## Hosting

The game is a folder of plain files. On Cloudflare Pages, connect this repository and use:

- Build command: `pnpm build`
- Output folder: `dist`
- Custom domain: `getsyoueverytime.nven.me`

The versions of Node and pnpm are read from `.node-version` and `package.json`.

## Credits

The credits play "Home Was You" by Scott Buckley, released under CC-BY 4.0. www.scottbuckley.com.au
It was shortened for this game: 0:02 to 1:20, then 2:56 to the end. The game generates all other sound.
Song page: https://www.scottbuckley.com.au/library/home-was-you/
Licence: https://creativecommons.org/licenses/by/4.0/

`src/audio/bittersweet.mp3` is "Bittersweet" by Kevin MacLeod (incompetech.com), licensed under CC BY 4.0: https://creativecommons.org/licenses/by/4.0/. The game does not play it at present.
