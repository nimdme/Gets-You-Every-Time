import { Audio } from './audio/audio.ts';
import { ROOMS } from './content/rooms/index.ts';
import { freshSave, loadSave, writeSave, type Save } from './core/save.ts';
import type { LineId } from './content/story.ts';
import type { Point } from './core/types.ts';
import { MAX_LANTERNS } from './core/sim.ts';
import { RoomScene } from './scenes/RoomScene.ts';
import { Captions } from './ui/captions.ts';
import { Controls } from './ui/input.ts';
import { Menu } from './ui/menu.ts';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const storage: Pick<Storage, 'getItem' | 'setItem'> = (() => {
  try { return window.localStorage; } catch { return { getItem: () => null, setItem: () => {} }; }
})();

/** Connects menus, saving, sound and the room scene. */
export class Game {
  save: Save = loadSave(storage, ROOMS.length);
  /** Development only: `?room=6` starts at the sixth room. */
  private jump = import.meta.env.DEV ? Number(new URLSearchParams(location.search).get('room')) : 0;
  audio = new Audio();
  menu = new Menu($('menu'));
  captions = new Captions($('caption'));
  controls = new Controls($('touch'));
  scene = new RoomScene(this);
  private playing = false;
  /** Lines already heard in this room. Trying again should not mean hearing it all again. */
  private told = new Set<LineId>();
  private hintLeft = 0;
  private readonly touch = matchMedia('(pointer: coarse)').matches;

  constructor() {
    if (ROOMS[this.jump - 1]) Object.assign(this.save, { room: this.jump - 1, attempt: 0, lanterns: [], bench: -1 });
    if (matchMedia('(prefers-reduced-motion: reduce)').matches && storage.getItem('visiting-hours') === null) this.save.settings.reducedMotion = true;
    this.menu.onOpenChange = (open) => {
      this.controls.menuOpen = open;
      this.controls.release();
      $('pause').hidden = open;
      $('touch').hidden = open || !this.touch;
    };
    this.controls.onPause = () => this.togglePause();
    this.controls.onMenu = (a) => { if (a === 'back' && this.playing) this.togglePause(); else this.menu.nav(a); };
    $('pause').onclick = () => this.togglePause();
    // A tap anywhere moves a story scene along.
    $('stage').addEventListener('pointerdown', (e) => {
      if (this.scene.film && !this.scene.film.locked && this.scene.film.time > 0.6 && (e.target as HTMLElement).id !== 'pause') this.scene.film.skip();
    });
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) return;
      if (this.playing && !this.menu.open) this.togglePause();
      this.audio.suspend();
    });
  }

  ready(): void { this.title(); }
  private store(): void { writeSave(storage, this.save); }

  title(): void {
    this.playing = false;
    this.captions.clear();
    this.card();
    this.words();
    this.captions.names = this.save.finished;
    this.scene.toTitle();
    const started = this.save.room > 0 || this.save.attempt > 0;
    this.menu.show('title', 'Visiting Hours', ['A gentle game with some sad parts, including illness in a family. Nobody dies.', ...(this.save.finished ? ['You have been here before. This time you will see who is speaking.'] : [])], [
      ...(started ? [{ label: 'Continue', main: true, run: () => this.play() }] : []),
      { label: started ? 'Start again' : 'Come in', main: !started, run: () => (started ? this.confirmRestart() : this.play()) },
    ]);
  }
  private confirmRestart(): void {
    this.menu.show('pause', 'Start again?', ['You will go back to the first room.'], [
      { label: 'Keep my place', main: true, run: () => this.title() },
      { label: 'Start again', run: () => { this.save = freshSave(this.save.settings, this.save.finished); this.told.clear(); this.store(); this.play(); } },
    ]);
  }

  /** Starts from the saved place. The very beginning opens with the intro. */
  play(intro = this.save.room === 0 && this.save.attempt === 0): void {
    this.audio.setLevels(this.save.settings.music, this.save.settings.sound);
    this.audio.start();
    this.captions.names = this.save.finished;
    this.menu.hide();
    this.playing = true;
    if (intro) {
      this.audio.setMood('clock');
      this.hint('Press jump to skip', 'Tap to skip', 3);
      this.scene.intro(() => { this.hint(''); this.scene.begin(0, true); });
    } else {
      this.scene.begin(this.save.room, true);
    }
  }
  tick(secs: number): void {
    this.captions.tick(secs);
    if (this.hintLeft > 0 && (this.hintLeft -= secs) <= 0) $('hint').classList.remove('on');
  }
  /** Says a line the first time only. */
  tell(id: LineId, wait = false): boolean {
    if (this.told.has(id) || !this.captions.offer(id, wait)) return false;
    this.told.add(id);
    return true;
  }
  get chapterEnds(): boolean { return ROOMS[this.save.room + 1]?.chapter !== ROOMS[this.save.room]!.chapter; }
  hint(text: string, onTouch = text, secs = 6): void {
    if (text) $('hint').textContent = this.touch ? onTouch : text;
    $('hint').classList.toggle('on', !!text);
    this.hintLeft = text ? secs : 0;
  }
  /** Shows a chapter card, or hides it when called with nothing. */
  card(small = '', big = ''): void {
    const el = $('card');
    if (big) { el.children[0]!.textContent = small; el.children[1]!.textContent = big; }
    el.classList.toggle('on', !!big);
  }
  /** Large words over the picture, or nothing. Used by the ending. */
  words(a = '', big = '', b = '', said = false): void {
    const el = $('words'), on = !!(a || big);
    if (on) [a, big, b].forEach((t, i) => { el.children[i]!.textContent = t; });
    if (on) el.classList.toggle('said', said);
    el.classList.toggle('on', on);
  }
  togglePause(): void {
    if (!this.playing) return;
    if (this.menu.open) { this.menu.hide(); this.audio.resume(); return; }
    this.audio.suspend();
    this.menu.show('pause', 'Take a moment', [], [
      { label: 'Carry on', main: true, run: () => this.togglePause() },
      { label: 'Skip this room', run: () => {
        this.menu.hide();
        this.audio.resume();
        if (this.scene.film) this.scene.film.skip(); else this.advance();
      } },
      { label: 'Title', run: () => this.title() },
    ], { value: this.save.settings, change: () => { this.audio.setLevels(this.save.settings.music, this.save.settings.sound); this.store(); } });
  }

  /** Counts a fall. The total stays hidden from the player until the ending. */
  fell(light: Point, bench: number): void {
    // Two lights in one place would lift twice, so the newer one replaces the older.
    const others = this.save.lanterns.filter((l) => Math.hypot(l.x - light.x, l.y - light.y) > 60);
    this.save.lanterns = [...others, light].slice(-MAX_LANTERNS);
    this.save.bench = bench;
    this.save.falls++;
    this.save.attempt++;
    this.store();
  }
  /** A long drop in a climb is a fall too, though the player is still on their feet. */
  tumbled(): void { this.save.falls++; this.store(); }
  retry(): void { this.scene.begin(this.save.room, false); }

  advance(): void {
    const chapter = ROOMS[this.save.room]!.chapter;
    const next = this.save.room + 1;
    Object.assign(this.save, { attempt: 0, lanterns: [], bench: -1 });
    this.told.clear();
    this.captions.clear();
    if (ROOMS[next]?.chapter === chapter) {
      this.save.room = next;
      this.store();
      this.scene.begin(next, true);
      return;
    }
    this.save.chapterDone = chapter;
    if (!ROOMS[next]) { this.captions.names = true; this.store(); this.scene.ending(this.save.falls, () => this.finished()); return; }
    this.save.room = next;
    this.store();
    this.scene.hill(chapter, this.save.falls, next, () => this.scene.begin(next, false));
  }
  /** The story is over, and everything but having heard it is forgotten. */
  private finished(): void {
    this.save = freshSave(this.save.settings, true);
    this.told.clear();
    this.store();
    this.audio.setMood('clock');
    this.title();
  }
}
