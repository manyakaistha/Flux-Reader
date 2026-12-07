// Pure reading-stat helpers derived from `local.listSessions()`. No I/O, no Date.now() inside:
// callers pass `now` so results are deterministic and testable.
import type { DocMeta, ReadingSession } from './types';

const DAY = 86_400_000;

/** Local-midnight timestamp of the day containing `t`. */
export function startOfDay(t: number): number {
  const d = new Date(t);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

/** Local-midnight Monday of the week containing `t`. */
export function startOfWeek(t: number): number {
  const d = new Date(startOfDay(t));
  const dow = (d.getDay() + 6) % 7; // Mon = 0
  d.setDate(d.getDate() - dow);
  return d.getTime();
}

function sessionMs(s: ReadingSession): number {
  return Math.max(0, s.endedAt - s.startedAt);
}

/** Minutes read in sessions that started on the same local day as `now`. */
export function minutesOnDay(sessions: ReadingSession[], now: number): number {
  const lo = startOfDay(now);
  const hi = lo + DAY;
  let ms = 0;
  for (const s of sessions) if (s.startedAt >= lo && s.startedAt < hi) ms += sessionMs(s);
  return ms / 60000;
}

/** Consecutive days with any reading, ending today (or yesterday, so a streak isn't lost before you read today). */
export function dayStreak(sessions: ReadingSession[], now: number): number {
  const days = new Set(sessions.filter((s) => s.words > 0).map((s) => startOfDay(s.startedAt)));
  let day = startOfDay(now);
  if (!days.has(day)) day = startOfDay(day - DAY / 2);
  let n = 0;
  while (days.has(day)) {
    n++;
    day = startOfDay(day - DAY / 2); // step back across DST safely
  }
  return n;
}

/** Words read since Monday of the current week. */
export function wordsThisWeek(sessions: ReadingSession[], now: number): number {
  const lo = startOfWeek(now);
  return sessions.reduce((n, s) => (s.startedAt >= lo && s.startedAt <= now ? n + s.words : n), 0);
}

/** Word-weighted average WPM over RSVP sessions (null when there is no data). */
export function averageWpm(sessions: ReadingSession[]): number | null {
  let words = 0;
  let weighted = 0;
  for (const s of sessions) {
    if (!s.wpm || s.words <= 0) continue;
    words += s.words;
    weighted += s.wpm * s.words;
  }
  return words ? Math.round(weighted / words) : null;
}

/** Minutes per day for the last `n` days, oldest first (today last). */
export function minutesByDay(sessions: ReadingSession[], now: number, n = 7): number[] {
  const out: number[] = [];
  let day = startOfDay(now);
  for (let k = 0; k < n; k++) {
    out.unshift(minutesOnDay(sessions, day));
    day = startOfDay(day - DAY / 2);
  }
  return out;
}

export interface ReadingStats {
  todayMinutes: number;
  goalMinutes: number;
  /** 0..1, clamped */
  goalProgress: number;
  streak: number;
  weekWords: number;
  avgWpm: number | null;
  last7: number[];
}

export function computeStats(sessions: ReadingSession[], now: number, goalMinutes: number): ReadingStats {
  const todayMinutes = minutesOnDay(sessions, now);
  return {
    todayMinutes,
    goalMinutes,
    goalProgress: goalMinutes > 0 ? Math.min(1, todayMinutes / goalMinutes) : 0,
    streak: dayStreak(sessions, now),
    weekWords: wordsThisWeek(sessions, now),
    avgWpm: averageWpm(sessions),
    last7: minutesByDay(sessions, now, 7),
  };
}

/** Fraction read, 0..1. */
export function docProgress(d: Pick<DocMeta, 'position' | 'wordCount'>): number {
  const total = d.position?.total || d.wordCount || 0;
  if (!total) return 0;
  const i = d.position?.tokenIndex ?? 0;
  return Math.min(1, Math.max(0, i >= total - 1 ? 1 : i / total));
}

/** ms to finish from token `index` of `total` at `wpm` (smart pacing averages ~18% slower). */
export function timeLeftMs(index: number, total: number, wpm: number, smartPacing = true): number {
  return (Math.max(0, total - index) * 60000 * (smartPacing ? 1.18 : 1)) / Math.max(1, wpm);
}

/** "1h 12m", "8 min", "<1 min" */
export function formatDuration(ms: number): string {
  const min = Math.round(ms / 60000);
  if (ms > 0 && min < 1) return '<1 min';
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60);
  const m = min % 60;
  return m ? `${h}h ${m}m` : `${h}h`;
}

/** 12.3k style compact numbers. */
export function formatCompact(n: number): string {
  if (n < 1000) return String(Math.round(n));
  if (n < 10_000) return `${(n / 1000).toFixed(1).replace(/\.0$/, '')}k`;
  if (n < 1_000_000) return `${Math.round(n / 1000)}k`;
  return `${(n / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`;
}
