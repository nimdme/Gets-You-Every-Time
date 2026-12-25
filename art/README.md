# Art

Everything in the game is drawn by code. This folder is for replacing it with proper drawings, one picture at a time. (Spoilers: the ending is in here.)

- `drawn/` holds every picture as it looks now. Use them as a guide. `drawn/LIST.md` lists the sizes.
- `custom/` is where new drawings go. It starts empty.

## Replacing a picture

1. Find it in `drawn/`, for example `player.idle.png`.
2. Draw a new one with **the same proportions**. The same size is best. Keep the background transparent where it is transparent now.
3. Keep feet, hands and hanging points in the same place, or things will seem to float.
4. Save it in `custom/` with the same name, as PNG, WebP, JPG or SVG. The game uses it straight away.

To go back to the old picture, take the new one out of `custom/`.

## Names

- `ch1.` to `ch5.`: scenery that has its own colours in each chapter. All others are shared by the whole game.
- `player.run0` to `player.run11`: one running step. Replace all of a set together, or the styles will flicker.
- `top0`, `top1`, `fill` and `rim` pieces make up the ground and must meet without a gap. Trick floors use the same ones, on purpose.
- `true.` and `drawing.`: the reflection, the ending and Wren's crayon drawings.

## Share pictures, covers and icons

These are in `drawn/site/`. Put a replacement with the same name and exact size in `custom/site/`, then run `node scripts/share.ts` with the game running (`pnpm dev`).

## Still drawn by code

Light, fog, snow, confetti, the scarf, lettering, the title's balloon, the tunnel, the window in the ending and some of the credits are drawn while the game runs. They have no file to replace.
