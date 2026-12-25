import '@fontsource/alegreya/500-italic.css';
import '@fontsource/alegreya/400.css';
import '@fontsource/alegreya/700.css';
import '@fontsource/rye/400.css';
import '@fontsource/gochi-hand/400.css';
import './ui/style.css';
import Phaser from 'phaser';
import { loadCustom } from './art/custom.ts';
import { LITE, RES } from './art/textures.ts';
import { Game } from './game.ts';

// Signs and drawings are drawn to a canvas, so their fonts have to be ready first.
await Promise.all([loadCustom(), Promise.race([
  Promise.all(['16px Rye', '16px "Gochi Hand"', 'italic 500 16px Alegreya'].map((f) => document.fonts.load(f))),
  new Promise((r) => setTimeout(r, 2000))])]);

const game = new Game();
new Phaser.Game({
  type: LITE ? Phaser.CANVAS : Phaser.AUTO,
  parent: 'game',
  width: 960 * RES,
  height: 540 * RES,
  backgroundColor: '#1f1429',
  scale: { mode: Phaser.Scale.NONE },
  audio: { noAudio: true },
  input: { keyboard: false, mouse: false, touch: false, gamepad: false },
  banner: false,
  scene: game.scene,
});

if (import.meta.env.DEV) Object.assign(window, { __game: game });
