import { docProgress, formatDuration, timeLeftMs } from '../../lib/stats';
import type { DocMeta } from '../../lib/types';
import { Icon } from '../../ui/Icon';
import { backdropSnapshot, LiquidGlass } from '../../ui/LiquidGlass';
import { haptic, useEffectsEnabled } from '../../ui/motion';
import { useApp } from '../store';
import { Cover } from './Cover';

export function HeroCard({ doc }: { doc: DocMeta }) {
  const navigate = useApp((s) => s.navigate);
  const { wpm, smartPacing, theme } = useApp((s) => s.settings);
  const fx = useEffectsEnabled();
  const p = docProgress(doc);
  const total = doc.position?.total || doc.wordCount || 0;
  const left = timeLeftMs(doc.position?.tokenIndex ?? 0, total, wpm, smartPacing);
  const started = (doc.position?.tokenIndex ?? 0) > 0;
  const done = p >= 1;
  return (
    <LiquidGlass
      enabled={fx}
      theme={theme}
      snapshot={() => backdropSnapshot(theme)}
      radius={26}
      tint={theme === 'midnight' ? 0.22 : 0.16}
      className="hero-shell"
      testId="hero"
    >
      <article className="hero">
        <div className="hero-glow" aria-hidden="true" />
        <button className="hero-cover pressable" onClick={() => navigate({ name: 'reader', id: doc.id })} aria-label={`Open ${doc.title}`}>
          <Cover doc={doc} />
        </button>
        <div className="hero-body">
          <span className="eyebrow">{done ? 'Finished' : started ? 'Continue reading' : 'Up next'}</span>
          <h2 className="hero-title display" title={doc.title}>
            {doc.title}
          </h2>
          {doc.author && <p className="hero-author muted">{doc.author}</p>}
          <div className="hero-progress">
            <div className="bar">
              <i style={{ width: `${Math.max(2, p * 100)}%` }} />
            </div>
            <div className="hero-meta">
              <span>
                <strong>{Math.floor(p * 100)}%</strong> read
              </span>
              <span className="muted">
                {done ? 'All done' : `${formatDuration(left)} left`} · {wpm} wpm
              </span>
            </div>
          </div>
          <div className="hero-actions">
            <button
              className="btn btn-primary"
              data-testid="hero-flux"
              onClick={() => {
                haptic(12);
                navigate({ name: 'reader', id: doc.id, rsvp: true });
              }}
            >
              <Icon name="bolt" size={18} /> Flux read
            </button>
            <button className="btn btn-ghost" data-testid="hero-open" onClick={() => navigate({ name: 'reader', id: doc.id })}>
              <Icon name="book" size={18} /> {started ? 'Open' : 'Start'}
            </button>
          </div>
        </div>
      </article>
    </LiquidGlass>
  );
}
