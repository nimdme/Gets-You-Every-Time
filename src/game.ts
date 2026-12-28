import { Audio } from './audio/audio.ts';
import { footOf, historyOf } from './content/history.ts';
import { CHAPTERS, ROOMS } from './content/rooms/index.ts';
import { freshSave, loadSave, writeSave, type Save } from './core/save.ts';
import { LINES, type LineId } from './content/story.ts';
import type { Point } from './core/types.ts';
import { MAX_LANTERNS } from './core/sim.ts';
import { Film } from './scenes/Film.ts';
import { RoomScene } from './scenes/RoomScene.ts';
import { Captions } from './ui/captions.ts';
import { Controls } from './ui/input.ts';
import { Menu } from './ui/menu.ts';
import { buzz, coarse, fill, isFull, needsHomeScreen, stayAwake, stopBuzz, type Buzz } from './ui/phone.ts';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const storage: Pick<Storage, 'getItem' | 'setItem'> = (() => {
  try { return window.localStorage; } catch { return { getItem: () => null, setItem: () => {} }; }
})();

export class Game {
  save: Save = loadSave(storage, ROOMS.length);
  // dev only, ?room=6 starts in the sixth room
  private jump = import.meta.env.DEV ? Number(new URLSearchParams(location.search).get('room')) : 0;
  // ?end plays only the credits. Nothing links to it, and it never touches the save
  private encore = new URLSearchParams(location.search).has('end');
  readonly maker = 'NVEN';
  audio = new Audio();
  menu = new Menu($('menu'));
  captions = new Captions($('caption'));
  controls = new Controls($('touch'));
  scene = new RoomScene(this);
  private playing = false;
  readonly told = new Set<LineId>();
  private hintLeft = 0;
  private skipShown = false;
  private touch = coarse();
  // how long he has floated since he was shown how
  private teaching = false;
  private afloat = 0;

  constructor() {
    if (ROOMS[this.jump - 1]) Object.assign(this.save, { room: this.jump - 1, attempt: 0, lanterns: [], bench: -1 });
    if (matchMedia('(prefers-reduced-motion: reduce)').matches && storage.getItem('visiting-hours') === null) this.save.settings.reducedMotion = true;
    this.captions.onShow = (id) => this.hear(id);
    Film.onMissed = (id) => this.hear(id as LineId);
    this.menu.onOpenChange = (open) => {
      this.controls.menuOpen = open;
      this.controls.release();
      $('pause').hidden = open || !this.playing;
      this.showButtons();
      $('stage').classList.toggle('calm', this.save.settings.reducedMotion);
    };
    this.menu.onPress = (kind) => this.audio.click(kind);
    this.controls.onPause = () => this.togglePause();
    this.controls.onMenu = (a) => { if (a === 'back') this.togglePause(); else this.menu.nav(a); };
    $('pause').onclick = () => this.togglePause();
    this.controls.onSkip = () => this.skipScene();
    // could be an accident, so the first tap just tells you what a second one does
    $('stage').addEventListener('pointerdown', (e) => { if (!(e.target as HTMLElement).closest('#pause')) { if (this.skipShown) this.skipScene(); else if (this.canSkip) this.skipHint(); } });
    addEventListener('pointerdown', (e) => { if (e.pointerType) this.useTouch(e.pointerType !== 'mouse'); }, true);
    addEventListener('keydown', () => this.useTouch(false));
    addEventListener('pointerup', () => { if (this.playing && !this.menu.open) this.audio.wake(); });
    document.addEventListener('fullscreenchange', () => {
      const box = document.querySelector<HTMLInputElement>('#full');
      if (box) box.checked = isFull();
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
    this.audio.around(null);
    this.teach(false);
    stayAwake(false);
    this.captions.clear();
    this.card();
    this.words();
    this.captions.names = this.save.finished;
    this.scene.toTitle();
    this.titleMenu();
  }
  private titleMenu(again = false): void {
    if (this.encore) {
      this.menu.title(['Gets You', 'Every Time'], 'Follow the red balloon.', this.maker, [{ label: 'Watch the credits', main: true, run: () => this.enter() }, { label: 'Settings', icon: 'gear' as const, run: () => this.settings(() => this.titleMenu(true)) }], again);
      return;
    }
    const { room, attempt, finished } = this.save, started = room > 0 || attempt > 0, back = () => this.titleMenu(true);
    this.menu.title(['Gets You', 'Every Time'], finished && !started ? 'You have been here before.' : started ? 'The balloon waited for you.' : 'Follow the red balloon. Mind the floor.', this.maker, [
      { label: started ? 'Continue' : 'Come in', main: true, run: () => this.enter() },
      ...(started ? [{ label: 'Start again', run: () => this.confirmRestart(back) }] : []),
      ...(finished && !started && this.save.heard.length ? [{ label: 'History', run: () => this.history(back) }] : []),
      { label: 'Settings', icon: 'gear' as const, run: () => this.settings(back) },
      // it gives the story away, so only for those who know it
      ...(finished ? [{ label: 'About', run: () => { location.href = '/about/'; } }] : []),
    ], again);
  }
  private confirmRestart(back: () => void): void {
    this.menu.sign({ heading: 'Start again?', text: ['You will go back to the first room.'], back, choices: [
      { label: 'Keep my place', main: true, run: back },
      { label: 'Start again', run: () => { this.save = freshSave(this.save.settings, this.save.finished); this.told.clear(); this.store(); this.enter(); } },
    ] });
  }
  private hear(id: LineId): void {
    if (this.encore || this.save.heard.some(([line]) => line === id)) return;
    this.save.heard.push([id, this.save.room]);
    this.store();
  }
  private history(back: () => void): void {
    const { heard, room } = this.save, names = this.captions.names, finished = this.save.finished && !this.playing;
    this.menu.history(historyOf(heard, ROOMS, room, finished).map((e) => (e.kind === 'chapter' ? { kind: 'chapter', small: CHAPTERS[e.chapter]!.number, text: CHAPTERS[e.chapter]!.name }
      : e.kind === 'scrap' ? e
      : { kind: 'line', text: LINES[e.id].text, harm: e.harm, ...(names ? { who: LINES[e.id].speaker === 'wren' ? 'Wren' : 'Tomas' } : {}) })), footOf(room, finished), back);
  }
  private settings(back: () => void): void {
    const change = () => {
      this.audio.setLevels(this.save.settings.music, this.save.settings.sound);
      $('stage').classList.toggle('calm', this.save.settings.reducedMotion);
      this.store();
    };
    this.menu.sign({
      heading: 'Settings', settings: { value: this.save.settings, change }, note: `This story has some sad parts. Nobody dies.${needsHomeScreen() ? ' For the whole screen, tap Share, then Add to Home Screen.' : ''}`, back,
      choices: [{ label: 'Done', main: true, run: back }, ...(this.save.finished && !this.playing ? [{ label: 'After the story', run: () => this.menu.care(() => this.title()) }] : [])],
    });
  }
  private enter(): void {
    // a new telling starts with a clean page
    if (!this.encore && this.save.room === 0 && this.save.attempt === 0) this.save.heard = [];
    const from = this.menu.balloon();
    if (coarse()) void fill();
    this.audio.setLevels(this.save.settings.music, this.save.settings.sound);
    this.audio.start(); // has to happen on a press or the browser blocks it
    this.audio.play('curtain');
    this.menu.leave();
    this.scene.enter(this.encore ? 1 : ROOMS[this.save.room]!.chapter, { x: from.x * 960, y: from.y * 540 }, () => { if (this.encore) this.onlyCredits(); else this.play(); });
  }

  private onlyCredits(): void {
    this.captions.names = true;
    this.playing = true;
    stayAwake(true);
    this.menu.hide();
    this.audio.prepare();
    this.scene.credits(this.save.falls || 40, () => {
      this.encore = false;
      history.replaceState(null, '', location.pathname);
      this.audio.setMood('clock');
      this.title();
    });
  }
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
  private get canSkip(): boolean { const film = this.scene.film; return !this.menu.open && (film ? !film.locked && film.time > 0.6 : this.scene.listening); }
  private skipScene(): void { if (this.canSkip) { if (this.scene.film) this.scene.film.skip(); else this.scene.nextLine(); } }
  skipHint(): void { this.hint('Press E to skip', (this.scene.film?.time ?? 0) > 0.6 ? 'Tap again to skip' : 'Tap to skip', 3); this.skipShown = true; }
  buzz(kind: Buzz): void { if (this.touch && this.save.settings.buzz) buzz(kind); }
  private useTouch(on: boolean): void { if (on !== this.touch) { this.touch = on; this.showButtons(); } }
  private showButtons(): void {
    const watching = this.scene.mode === 'film' && !this.scene.film?.steps, hide = this.menu.open || !this.touch || !this.playing || watching;
    if ($('touch').hidden !== hide) { $('touch').hidden = hide; this.controls.release(); }
  }
  tick(secs: number): void {
    this.captions.tick(secs);
    $('caption').classList.toggle('strip', this.scene.mode !== 'film' || this.scene.bright);
    this.showButtons();
    if (this.hintLeft > 0 && (this.hintLeft -= secs) <= 0) { $('hint').classList.remove('on'); this.skipShown = false; }
  }
  tell(id: LineId, wait = false): boolean {
    if (this.told.has(id) || !this.captions.offer(id, wait)) return false;
    this.told.add(id);
    return true;
  }
  // How to float. It stays until he has done it.
  teach(on = true): void {
    this.teaching = on && !this.save.floated;
    this.afloat = 0;
    const el = $('teach');
    if (this.teaching) el.classList.remove('done');
    if (this.teaching || !el.classList.contains('done')) el.classList.toggle('on', this.teaching);
    $('touch').classList.toggle('teach', this.teaching);
  }
  // where he is on the screen, and for how long he has floated since the last frame
  floating(secs: number, x: number, y: number): void {
    if (!this.teaching) return;
    const el = $('teach');
    el.style.setProperty('--x', `${Math.max(18, Math.min(82, x / 9.6)).toFixed(2)}%`);
    el.style.setProperty('--y', `${Math.max(34, Math.min(88, y / 5.4)).toFixed(2)}%`);
    if ((this.afloat += secs) < 0.45) return;
    this.teaching = false;
    this.save.floated = true;
    this.store();
    this.audio.play('bench');
    $('touch').classList.remove('teach');
    el.classList.add('done');
    window.setTimeout(() => { if (!this.teaching) el.classList.remove('on'); }, 900);
  }
  get chapterEnds(): boolean { return ROOMS[this.save.room + 1]?.chapter !== ROOMS[this.save.room]!.chapter; }
  hint(text: string, onTouch = text, secs = 6): void {
    if (text) $('hint').textContent = this.touch ? onTouch : text;
    $('hint').classList.toggle('on', !!text);
    this.hintLeft = text ? secs : 0;
    this.skipShown = false;
  }
  // for screen readers, when the words are drawn in the picture
  read(text: string): void { $('read').textContent = text; }
  card(small = '', big = ''): void {
    const el = $('card');
    if (big) { el.children[0]!.textContent = small; el.children[1]!.textContent = big; }
    el.classList.toggle('on', !!big);
  }
  words(a = '', big = '', b = '', said = false, last = ''): void {
    const el = $('words'), on = !!(a || big);
    if (on) [a, big, b, last].forEach((t, i) => { el.children[i]!.textContent = t; });
    if (on) el.classList.toggle('said', said); else this.lastWords(false);
    el.classList.toggle('on', on);
  }
  lastWords(on: boolean): void { $('words').children[3]!.classList.toggle('on', on); }
  togglePause(): void {
    if (this.menu.open) { if (this.menu.back) { this.audio.click('back'); this.menu.back(); } return; }
    if (!this.playing) return;
    if (!document.hidden) this.audio.click();
    this.audio.suspend();
    stopBuzz();
    this.pauseMenu();
  }
  private pauseMenu(): void {
    const carryOn = () => this.menu.leave(() => this.audio.resume());
    const again = () => this.pauseMenu();
    this.menu.sign({ kind: 'pause', heading: 'Take a moment', text: this.captions.last ? [`“${this.captions.last}”`] : [], back: carryOn, choices: [
      { label: 'Carry on', main: true, run: carryOn },
      { label: 'History', run: () => this.history(again) },
      { label: 'Settings', run: () => this.settings(again) },
      { label: this.scene.film ? 'Skip this scene' : 'Skip this room', run: () => this.menu.leave(() => {
        this.audio.resume();
        if (this.scene.film) this.scene.film.skip(); else this.scene.skipRoom();
      }) },
      { label: 'Title', run: () => this.title() },
    ] });
  }

  // don't show the total before the ending
  fell(light: Point, bench: number): void {
    // two lights in the same spot would lift you twice
    const others = this.save.lanterns.filter((l) => Math.hypot(l.x - light.x, l.y - light.y) > 60);
    this.save.lanterns = [...others, light].slice(-MAX_LANTERNS);
    this.save.bench = bench;
    this.save.falls++;
    this.save.attempt++;
    this.store();
  }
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
  private finished(): void {
    this.save = { ...freshSave(this.save.settings, true), heard: this.save.heard };
    this.told.clear();
    this.store();
    this.playing = false;
    stayAwake(false);
    this.menu.care(() => { this.audio.setMood('clock'); this.title(); });
  }
}
