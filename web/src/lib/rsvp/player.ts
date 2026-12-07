import { pacingMultiplier } from '../text/words';
import { FLAG_PARAGRAPH, FLAG_SENTENCE, type Token } from '../types';

export interface PlayerState {
  index: number;
  playing: boolean;
  wpm: number;
  smartPacing: boolean;
}

type Listener = (s: PlayerState) => void;

const RAMP_WORDS = 6; // words to ease in from 60% speed after (re)starting

/** Timing engine for RSVP. Framework-agnostic; React binds via useSyncExternalStore. */
export class RsvpPlayer {
  private tokens: Token[];
  private state: PlayerState;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private listeners = new Set<Listener>();
  private sinceStart = 0;
  /** words shown while playing since last `takeWordsRead()` */
  private wordsRead = 0;

  constructor(tokens: Token[], index: number, wpm: number, smartPacing = true) {
    this.tokens = tokens;
    this.state = { index: clamp(index, 0, Math.max(0, tokens.length - 1)), playing: false, wpm, smartPacing };
  }

  get snapshot() {
    return this.state;
  }
  get token(): Token | undefined {
    return this.tokens[this.state.index];
  }
  get length() {
    return this.tokens.length;
  }

  subscribe = (fn: Listener) => {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  };
  getSnapshot = () => this.state;

  private set(patch: Partial<PlayerState>) {
    this.state = { ...this.state, ...patch };
    this.listeners.forEach((l) => l(this.state));
  }

  /** ms to show token i */
  durationOf(i: number): number {
    const tok = this.tokens[i];
    if (!tok) return 0;
    const beat = 60000 / this.state.wpm;
    let ms = beat * (this.state.smartPacing ? pacingMultiplier(tok.t, (tok.f & FLAG_PARAGRAPH) !== 0) : 1);
    if (this.sinceStart < RAMP_WORDS) ms *= 1 + (0.65 * (RAMP_WORDS - this.sinceStart)) / RAMP_WORDS;
    return ms;
  }

  play() {
    if (this.state.playing || !this.tokens.length) return;
    if (this.state.index >= this.tokens.length - 1) this.state.index = 0;
    this.sinceStart = 0;
    this.set({ playing: true });
    this.schedule();
  }

  pause() {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    if (this.state.playing) this.set({ playing: false });
  }

  toggle() {
    if (this.state.playing) this.pause();
    else this.play();
  }

  private schedule() {
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => {
      if (!this.state.playing) return;
      this.wordsRead++;
      this.sinceStart++;
      const next = this.state.index + 1;
      if (next >= this.tokens.length) {
        this.set({ playing: false });
        return;
      }
      this.set({ index: next });
      this.schedule();
    }, this.durationOf(this.state.index));
  }

  seek(index: number) {
    this.sinceStart = 0;
    this.set({ index: clamp(index, 0, this.tokens.length - 1) });
    if (this.state.playing) this.schedule();
  }

  skip(delta: number) {
    this.seek(this.state.index + delta);
  }

  /** Back to the start of this sentence; if already there, the previous one. */
  sentenceBack() {
    let i = this.state.index;
    if (i > 0 && this.tokens[i].f & FLAG_SENTENCE) i--;
    while (i > 0 && !(this.tokens[i].f & FLAG_SENTENCE)) i--;
    this.seek(i);
  }

  sentenceForward() {
    let i = this.state.index + 1;
    while (i < this.tokens.length - 1 && !(this.tokens[i].f & FLAG_SENTENCE)) i++;
    this.seek(i);
  }

  setWpm(wpm: number) {
    this.set({ wpm: clamp(Math.round(wpm), 100, 1500) });
  }

  setSmartPacing(on: boolean) {
    this.set({ smartPacing: on });
  }

  takeWordsRead() {
    const n = this.wordsRead;
    this.wordsRead = 0;
    return n;
  }

  /** ms left at current settings from the current index to `end` (exclusive). */
  timeLeftMs(end = this.tokens.length): number {
    const beat = 60000 / this.state.wpm;
    const avg = this.state.smartPacing ? 1.18 : 1;
    return Math.max(0, end - this.state.index) * beat * avg;
  }

  destroy() {
    this.pause();
    this.listeners.clear();
  }
}

function clamp(n: number, lo: number, hi: number) {
  return Math.min(hi, Math.max(lo, n));
}
