import type { SourcePoint } from '../anchors';
import type { Anchor, Settings } from '../types';

/** Imperative handle every document view (PDF / EPUB) implements. */
export interface DocViewHandle {
  /** Navigate to the anchor; when `mark` is set, select + highlight that word. Resolves once visible. */
  goTo(anchor: Anchor, mark: boolean): Promise<void>;
  /** Text of the current DOM selection inside the view (used by tests / debug). */
  selectedText(): string;
  /** Turn to next/previous page or screen. */
  page(delta: 1 | -1): void;
  /** Optional (added by UI workstream): restyle the rendered content for a reader theme. Visual only. */
  setTheme?(theme: Settings['theme']): void;
  destroy(): void;
}

export interface DocViewCallbacks {
  /** The user tapped a word in the document. */
  onWordTap(p: SourcePoint, rect: DOMRect | null): void;
  /** Reading location changed by scrolling/paging (first visible point). */
  onLocation(p: SourcePoint): void;
  /** Tap on empty space (toggle chrome). */
  onBackgroundTap(): void;
  onReady?(): void;
}

export interface DocViewOptions extends DocViewCallbacks {
  container: HTMLElement;
  data: ArrayBuffer;
  theme: Settings['theme'];
}
