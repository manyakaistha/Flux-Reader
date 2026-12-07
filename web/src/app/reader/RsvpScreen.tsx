import { useEffect, useRef, useSyncExternalStore } from 'react';
import type { RsvpPlayer } from '../../lib/rsvp/player';
import { formatDuration } from '../../lib/stats';
import { orpIndex } from '../../lib/text/words';
import type { Settings, TocEntry, Token } from '../../lib/types';
import { Slider } from '../../ui/controls';
import { Icon } from '../../ui/Icon';
import { haptic } from '../../ui/motion';
import { useApp } from '../store';
import { chapterAt } from './toc';

const FONT_FAMILY: Record<Settings['rsvpFont'], string> = {
  sans: 'var(--font-rsvp-sans)',
  serif: 'var(--font-read)',
  mono: 'var(--font-mono)',
};

const CONTEXT_RADIUS = 6;

export function RsvpScreen({
  player,
  tokens,
  toc,
  title,
  onClose,
}: {
  player: RsvpPlayer;
  tokens: Token[];
  toc: TocEntry[];
  title: string;
  onClose(): void;
}) {
  const snap = useSyncExternalStore(player.subscribe, player.getSnapshot);
  const { settings, updateSettings, openSettings } = useApp();
  const swipe = useRef<{ x: number; y: number; id: number } | null>(null);

  // Reflect changes made inside SettingsSheet while RSVP is open.
  useEffect(() => {
    if (player.snapshot.wpm !== settings.wpm) player.setWpm(settings.wpm);
  }, [player, settings.wpm]);

  useEffect(() => {
    if (player.snapshot.smartPacing !== settings.smartPacing) player.setSmartPacing(settings.smartPacing);
  }, [player, settings.smartPacing]);

  const total = tokens.length;
  const tok = tokens[snap.index];
  const word = tok?.t ?? '';
  const orp = orpIndex(word);
  const before = word.slice(0, orp);
  const pivot = word.slice(orp, orp + 1);
  const after = word.slice(orp + 1);

  // Gentle auto-fit so unusually long words don't clip on 390px screens.
  const fitScale = word.length > 12 ? Math.max(0.64, 12 / word.length) : 1;
  const fontSize = Math.round(settings.rsvpSize * fitScale);

  const chapter = chapterAt(toc, snap.index, total);
  const pct = total > 1 ? Math.min(100, Math.round((snap.index / (total - 1)) * 100)) : 0;
  const bookLeft = player.timeLeftMs();
  const chapterLeft = player.timeLeftMs(chapter.end);

  const ctxStart = Math.max(0, snap.index - CONTEXT_RADIUS);
  const ctxEnd = Math.min(total, snap.index + CONTEXT_RADIUS + 1);
  const contextTokens = tokens.slice(ctxStart, ctxEnd);

  const setWpm = (next: number) => {
    player.setWpm(next);
    updateSettings({ wpm: player.snapshot.wpm });
  };

  const toggleSmart = () => {
    haptic();
    const next = !snap.smartPacing;
    player.setSmartPacing(next);
    updateSettings({ smartPacing: next });
  };

  return (
    <section
      className="rsvp"
      data-testid="rsvp"
      data-playing={snap.playing}
      aria-label="Flux speed reader"
    >
      <header className="rsvp-top">
        <button
          className="icon-btn glass"
          data-testid="rsvp-close"
          aria-label="Return to page view"
          onClick={() => {
            haptic();
            onClose();
          }}
        >
          <Icon name="back" size={22} />
        </button>

        <div className="rsvp-heading">
          <strong title={title}>{title}</strong>
          <span>{chapter.title ?? `${pct}% · ${formatDuration(bookLeft)} left`}</span>
        </div>

        <button
          className="icon-btn glass"
          aria-label="Reading settings"
          data-testid="rsvp-settings"
          onClick={() => {
            player.pause();
            openSettings(true);
          }}
        >
          <Icon name="type" size={20} />
        </button>
      </header>

      <div
        className="rsvp-stage"
        data-testid="rsvp-stage"
        onPointerDown={(e) => {
          if (e.button !== 0) return;
          if ((e.target as HTMLElement).closest('button, input')) return;
          swipe.current = { x: e.clientX, y: e.clientY, id: e.pointerId };
        }}
        onPointerUp={(e) => {
          const s = swipe.current;
          swipe.current = null;
          if (!s || s.id !== e.pointerId) return;
          const dx = e.clientX - s.x;
          const dy = e.clientY - s.y;
          if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 1.35) {
            haptic();
            if (dx > 0) player.sentenceBack();
            else player.sentenceForward();
          } else if (Math.hypot(dx, dy) < 14) {
            haptic(10);
            player.toggle();
          }
        }}
        onPointerCancel={() => {
          swipe.current = null;
        }}
      >
        <div className="rsvp-reticle" aria-hidden="true">
          <span className="rsvp-rail rsvp-rail-top" />
          <span className="rsvp-tick rsvp-tick-top" />
          <span className="rsvp-glow" />
          <span className="rsvp-tick rsvp-tick-bottom" />
          <span className="rsvp-rail rsvp-rail-bottom" />
        </div>

        <div
          className="rsvp-word"
          data-testid="rsvp-word"
          data-index={snap.index}
          style={{
            fontFamily: FONT_FAMILY[settings.rsvpFont],
            fontSize: `${fontSize}px`,
          }}
          aria-live={snap.playing ? 'off' : 'polite'}
        >
          <span className="rsvp-pivot">
            <span className="rsvp-before">{before}</span>
            <span className="rsvp-orp">{pivot}</span>
            <span className="rsvp-after">{after}</span>
          </span>
        </div>

        <div className={`rsvp-context ${snap.playing ? 'hidden' : ''}`} aria-hidden={snap.playing}>
          <div className="rsvp-context-line">
            {ctxStart > 0 && <span className="ctx-ellipsis">…</span>}
            {contextTokens.map((t, offset) => {
              const idx = ctxStart + offset;
              const isCurr = idx === snap.index;
              return (
                <button
                  key={idx}
                  type="button"
                  className={`ctx-word ${isCurr ? 'current' : ''}`}
                  tabIndex={snap.playing ? -1 : 0}
                  onClick={(e) => {
                    e.stopPropagation();
                    haptic();
                    player.seek(idx);
                  }}
                >
                  {t.t}
                </button>
              );
            })}
            {ctxEnd < total && <span className="ctx-ellipsis">…</span>}
          </div>
          <p className="rsvp-hint muted">Tap center to play · Swipe left/right for sentence</p>
        </div>
      </div>

      <div className="rsvp-footer">
        <div className="rsvp-scrubber">
          <div className="rsvp-meta">
            <span className="rsvp-chapter">{chapter.title ?? 'Reading progress'}</span>
            <span className="rsvp-time">
              <strong>{pct}%</strong> · {formatDuration(chapter.title ? chapterLeft : bookLeft)} left
              {chapter.title ? ' in chapter' : ''}
            </span>
          </div>
          <div className="rsvp-scrub-wrap">
            <Slider
              min={0}
              max={Math.max(0, total - 1)}
              value={snap.index}
              label="Reading position"
              testId="rsvp-scrubber"
              onChange={(v) => player.seek(v)}
            />
          </div>
        </div>

        <div className="rsvp-dock glass glass-strong">
          <div className="rsvp-transport">
            <button
              className="icon-btn"
              data-testid="rsvp-prev"
              aria-label="Previous sentence"
              onClick={() => {
                haptic();
                player.sentenceBack();
              }}
            >
              <Icon name="prevSentence" size={22} />
            </button>

            <button
              className="rsvp-play btn btn-primary"
              data-testid="rsvp-toggle"
              aria-label={snap.playing ? 'Pause' : 'Play'}
              onClick={() => {
                haptic(12);
                player.toggle();
              }}
            >
              <Icon name={snap.playing ? 'pause' : 'play'} size={22} />
            </button>

            <button
              className="icon-btn"
              data-testid="rsvp-next"
              aria-label="Next sentence"
              onClick={() => {
                haptic();
                player.sentenceForward();
              }}
            >
              <Icon name="nextSentence" size={22} />
            </button>
          </div>

          <div className="rsvp-speed-row">
            <div className="wpm-stepper">
              <button
                className="icon-btn sm"
                aria-label="Decrease WPM"
                data-testid="wpm-down"
                onClick={() => {
                  haptic();
                  setWpm(snap.wpm - 25);
                }}
              >
                <Icon name="minus" size={16} />
              </button>
              <span className="wpm-readout" data-testid="rsvp-wpm">
                <strong>{snap.wpm}</strong>
                <small>wpm</small>
              </span>
              <button
                className="icon-btn sm"
                aria-label="Increase WPM"
                data-testid="wpm-up"
                onClick={() => {
                  haptic();
                  setWpm(snap.wpm + 25);
                }}
              >
                <Icon name="plus" size={16} />
              </button>
            </div>

            <div className="wpm-slider-wrap">
              <Slider
                min={150}
                max={900}
                step={25}
                value={snap.wpm}
                label="Words per minute"
                testId="rsvp-wpm-slider"
                onChange={setWpm}
              />
            </div>

            <button
              className={`smart-pill pressable ${snap.smartPacing ? 'on' : ''}`}
              aria-pressed={snap.smartPacing}
              data-testid="rsvp-smart"
              onClick={toggleSmart}
              title="Smart pacing slows slightly for punctuation & long words"
            >
              <Icon name="sparkles" size={15} />
              <span>Smart</span>
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
