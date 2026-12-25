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
import { buzz, coarse, fill, isFull, needsHomeScreen, stayAwake, stopBuzz, type Buzz } from './ui/phone.ts';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const storage: Pick<Storage, 'getItem' | 'setItem'> = (() => {
  try { return window.localStorage; } catch { return { getItem: () => null, setItem: () => {} }; }
})();

/** Connects menus, saving, sound and the room scene. */
export class Game {
  save: Save = loadSave(storage, ROOMS.length);
  /** Development only: `?room=6` starts at the sixth room. */
  private jump = import.meta.env.DEV ? Number(new URLSearchParams(location.search).get('room')) : 0;
  readonly maker = 'NVEN';
  audio = new Audio();
  menu = new Menu($('menu'));
  captions = new Captions($('caption'));
  controls = new Controls($('touch'));
  scene = new RoomScene(this);
  private playing = false;
  /** Lines already heard in this room. Trying again should not mean hearing it all again. */
  private told = new Set<LineId>();
  private hintLeft = 0;
  private skipShown = false;
  /** Follows what the player last used, as some computers have both. */
  private touch = coarse();

  constructor() {
    if (ROOMS[this.jump - 1]) Object.assign(this.save, { room: this.jump - 1, attempt: 0, lanterns: [], bench: -1 });
    if (matchMedia('(prefers-reduced-motion: reduce)').matches && storage.getItem('visiting-hours') === null) this.save.settings.reducedMotion = true;
    this.menu.onOpenChange = (open) => {
      this.controls.menuOpen = open;
      this.controls.release();
      $('pause').hidden = open || !this.playing;
      this.showButtons();
      // A calm game has calm menus.
      $('stage').classList.toggle('calm', this.save.settings.reducedMotion);
    };
    this.controls.onPause = () => this.togglePause();
    this.controls.onMenu = (a) => { if (a === 'back') this.togglePause(); else this.menu.nav(a); };
    $('pause').onclick = () => this.togglePause();
    this.controls.onSkip = () => this.skipScene();
    // A tap could be an accident, so the first one only says what a second one does.
    $('stage').addEventListener('pointerdown', (e) => { if (!(e.target as HTMLElement).closest('#pause')) { if (this.skipShown) this.skipScene(); else if (this.canSkip) this.skipHint(); } });
    addEventListener('pointerdown', (e) => { if (e.pointerType) this.useTouch(e.pointerType !== 'mouse'); }, true);
    addEventListener('keydown', () => this.useTouch(false));
    addEventListener('pointerup', () => { if (this.playing && !this.menu.open) this.audio.wake(); });
    document.addEventListener('fullscreenchange', () => {
      const box = document.querySelector<HTMLInputElement>('#full');
      if (box) box.checked = isFull();
      // Swiped away by accident, perhaps in the middle of a jump.
      if (!isFull() && this.playing && !this.menu.open) this.togglePause();
    });
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) { if (this.playing) stayAwake(true); return; }
      if (this.playing && !this.menu.open) this.togglePause();
      this.audio.suspend();
    });
  }

  ready(): void { this.title(); }
  private store(): void { writeSave(storage, this.save); }

  title(): void {
    this.playing = false;
    stayAwake(false);
    this.captions.clear();
    this.card();
    this.words();
    this.captions.names = this.save.finished;
    this.scene.toTitle();
    this.titleMenu();
  }
  /** `again` is for coming back from a sign, without the big entrance. */
  private titleMenu(again = false): void {
    const { room, attempt, finished } = this.save, started = room > 0 || attempt > 0, back = () => this.titleMenu(true);
    this.menu.title(['Gets You', 'Every Time'], finished && !started ? 'You have been here before.' : started ? 'The balloon waited for you.' : 'Follow the red balloon. Mind the floor.', this.maker, [
      { label: started ? 'Continue' : 'Come in', main: true, run: () => this.enter() },
      ...(started ? [{ label: 'Start again', run: () => this.confirmRestart(back) }] : []),
      { label: 'Settings', icon: 'gear' as const, run: () => this.settings(back) },
    ], again);
  }
  private confirmRestart(back: () => void): void {
    this.menu.sign({ heading: 'Start again?', text: ['You will go back to the first room.'], back, choices: [
      { label: 'Keep my place', main: true, run: back },
      { label: 'Start again', run: () => { this.save = freshSave(this.save.settings, this.save.finished); this.told.clear(); this.store(); this.enter(); } },
    ] });
  }
  private settings(back: () => void): void {
    const change = () => {
      this.audio.setLevels(this.save.settings.music, this.save.settings.sound);
      $('stage').classList.toggle('calm', this.save.settings.reducedMotion);
      this.store();
    };
    this.menu.sign({
      heading: 'Settings', settings: { value: this.save.settings, change }, note: `This story has some sad parts. Nobody dies.${needsHomeScreen() ? ' For the whole screen, tap Share, then Add to Home Screen.' : ''}`, back,
      // Only for those who know the ending, and it does not say what it is about.
      choices: [{ label: 'Done', main: true, run: back }, ...(this.save.finished && !this.playing ? [{ label: 'After the story', run: () => this.menu.care(() => this.title()) }] : [])],
    });
  }
  /** Leaves the title and flies in through the tents. */
  private enter(): void {
    const from = this.menu.balloon();
    if (coarse()) void fill();
    this.audio.setLevels(this.save.settings.music, this.save.settings.sound);
    this.audio.start(); // Browsers allow sound only from a press.
    this.audio.play('curtain');
    this.menu.leave();
    this.scene.enter(ROOMS[this.save.room]!.chapter, { x: from.x * 960, y: from.y * 540 }, () => this.play());
  }

  /** Starts from the saved place. The very beginning opens with the intro. */
  play(intro = this.save.room === 0 && this.save.attempt === 0): void {
    this.audio.setLevels(this.save.settings.music, this.save.settings.sound);
    this.audio.start();
    this.captions.names = this.save.finished;
    this.playing = true;
    stayAwake(true);
    this.menu.hide();
    if (intro) {
      this.audio.setMood('clock');
      this.skipHint();
      this.scene.intro(!this.save.finished, () => { this.hint(''); this.scene.begin(0, true); });
    } else {
      this.scene.begin(this.save.room, true);
    }
  }
  /** Only scenes that may be skipped, and never in the first moment, when a press may be left over from play. */
  private get canSkip(): boolean { const film = this.scene.film; return !!film && !film.locked && film.time > 0.6 && !this.menu.open; }
  private skipScene(): void { if (this.canSkip) this.scene.film!.skip(); }
  skipHint(): void { this.hint('Press E to skip', this.scene.film && this.scene.film.time > 0.6 ? 'Tap again to skip' : 'Tap to skip', 3); this.skipShown = true; }
  /** Lets a phone be felt, but only one that is being held: not while a gamepad or keyboard is used. */
  buzz(kind: Buzz): void { if (this.touch && this.save.settings.buzz) buzz(kind); }
  private useTouch(on: boolean): void { if (on !== this.touch) { this.touch = on; this.showButtons(); } }
  /** The buttons for thumbs. They are put away while there is only something to watch. */
  private showButtons(): void {
    const watching = this.scene.mode === 'film' && !this.scene.film?.steps, hide = this.menu.open || !this.touch || !this.playing || watching;
    if ($('touch').hidden !== hide) { $('touch').hidden = hide; this.controls.release(); }
  }
  tick(secs: number): void {
    this.captions.tick(secs);
    // In a room, from floating in to floating out, words get a dark strip behind them, so they are not lost against the scenery. Scenes stay bare.
    $('caption').classList.toggle('strip', this.scene.mode !== 'film');
    this.showButtons();
    if (this.hintLeft > 0 && (this.hintLeft -= secs) <= 0) { $('hint').classList.remove('on'); this.skipShown = false; }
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
    this.skipShown = false;
  }
  /** Shows a chapter card, or hides it when called with nothing. */
  card(small = '', big = ''): void {
    const el = $('card');
    if (big) { el.children[0]!.textContent = small; el.children[1]!.textContent = big; }
    el.classList.toggle('on', !!big);
  }
  /** Large words over the picture, or nothing. Used by the ending. */
  words(a = '', big = '', b = '', said = false, last = ''): void {
    const el = $('words'), on = !!(a || big);
    if (on) [a, big, b, last].forEach((t, i) => { el.children[i]!.textContent = t; });
    if (on) el.classList.toggle('said', said); else this.lastWords(false);
    el.classList.toggle('on', on);
  }
  /** Brings in the last line under the words, or takes it away. Its place is kept, so nothing moves. */
  lastWords(on: boolean): void { $('words').children[3]!.classList.toggle('on', on); }
  /** Escape, the pause button and the gamepad's back button. In a menu, it goes one step back. */
  togglePause(): void {
    if (this.menu.open) { this.menu.back?.(); return; }
    if (!this.playing) return;
    this.audio.suspend();
    stopBuzz();
    this.pauseMenu();
  }
  private pauseMenu(): void {
    const carryOn = () => this.menu.leave(() => this.audio.resume());
    this.menu.sign({ heading: 'Take a moment', text: this.captions.last ? [`“${this.captions.last}”`] : [], back: carryOn, choices: [
      { label: 'Carry on', main: true, run: carryOn },
      { label: 'Settings', icon: 'gear', run: () => this.settings(() => this.pauseMenu()) },
      { label: 'Skip this room', run: () => this.menu.leave(() => {
        this.audio.resume();
        if (this.scene.film) this.scene.film.skip(); else this.advance();
      }) },
      { label: 'Title', run: () => this.title() },
    ] });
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
    this.playing = false;
    stayAwake(false);
    // The piano plays on until they are ready to go.
    this.menu.care(() => { this.audio.setMood('clock'); this.title(); });
  }
}
