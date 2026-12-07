import { useMemo } from 'react';
import { computeStats, formatCompact } from '../../lib/stats';
import { ProgressRing } from '../../ui/controls';
import { Icon } from '../../ui/Icon';
import { useApp } from '../store';

const DAY_LETTERS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

export function StatsStrip() {
  const sessions = useApp((s) => s.sessions);
  const goal = useApp((s) => s.settings.dailyGoalMinutes);
  const openSettings = useApp((s) => s.openSettings);
  const stats = useMemo(() => computeStats(sessions, Date.now(), goal), [sessions, goal]);
  const max = Math.max(goal, ...stats.last7, 1);
  const today = new Date().getDay();

  return (
    <section className="stats" aria-label="Reading stats" data-testid="stats">
      <button className="stat stat-goal glass pressable" onClick={() => openSettings(true)} aria-label="Daily goal (change in settings)">
        <ProgressRing value={stats.goalProgress} size={64} stroke={7}>
          <strong>{Math.round(stats.todayMinutes)}</strong>
        </ProgressRing>
        <div className="stat-text">
          <span className="stat-label">Today</span>
          <span className="stat-value">
            {Math.round(stats.todayMinutes)}
            <small>/{goal} min</small>
          </span>
          <div className="week-bars" aria-hidden="true">
            {stats.last7.map((m, i) => (
              <span key={i} className={i === 6 ? 'today' : ''}>
                <i style={{ height: `${Math.max(8, (m / max) * 100)}%` }} className={m >= goal ? 'hit' : m > 0 ? 'some' : ''} />
                <b>{DAY_LETTERS[(today - 6 + i + 7) % 7]}</b>
              </span>
            ))}
          </div>
        </div>
      </button>
      <div className="stat glass">
        <span className="stat-icon flame">
          <Icon name="flame" size={20} />
        </span>
        <span className="stat-value">
          {stats.streak}
          <small> {stats.streak === 1 ? 'day' : 'days'}</small>
        </span>
        <span className="stat-label">Streak</span>
      </div>
      <div className="stat glass">
        <span className="stat-icon words">
          <Icon name="words" size={20} />
        </span>
        <span className="stat-value">{formatCompact(stats.weekWords)}</span>
        <span className="stat-label">Words this week</span>
      </div>
      <div className="stat glass">
        <span className="stat-icon speed">
          <Icon name="gauge" size={20} />
        </span>
        <span className="stat-value">
          {stats.avgWpm ?? '—'}
          {stats.avgWpm != null && <small> wpm</small>}
        </span>
        <span className="stat-label">Avg speed</span>
      </div>
    </section>
  );
}
