import type { SVGProps } from 'react';

// 24px stroke icons (hand-tuned, 1.8 stroke). Filled ones set `fill`.
const P: Record<string, string> = {
  back: 'M15 5l-7 7 7 7',
  chevronRight: 'M9 5l7 7-7 7',
  chevronDown: 'M6 9l6 6 6-6',
  close: 'M6 6l12 12M18 6L6 18',
  toc: 'M4 6h2M4 12h2M4 18h2M10 6h10M10 12h10M10 18h7',
  sliders: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 4v6M9 14v6',
  search: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM20 20l-4-4',
  plus: 'M12 5v14M5 12h14',
  minus: 'M5 12h14',
  more: 'M5 12h.01M12 12h.01M19 12h.01',
  trash: 'M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3',
  info: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 11v5M12 8h.01',
  upload: 'M12 16V4M7 9l5-5 5 5M5 20h14',
  book: 'M5 4.5A1.5 1.5 0 0 1 6.5 3H19v15H6.5A1.5 1.5 0 0 0 5 19.5v-15zM5 19.5A1.5 1.5 0 0 0 6.5 21H19',
  flame: 'M12 21c3.9 0 7-2.7 7-6.6 0-3.1-2-5.6-3.5-7.1-.4 2-1.5 3-2.5 3.2.5-3-1-6.2-4-7.5.3 3.4-4 5.9-4 11.4C5 18.3 8.1 21 12 21z',
  clock: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3 2',
  gauge: 'M4.5 17a8.5 8.5 0 1 1 15 0M12 13l4-4M12 14.5a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3z',
  words: 'M4 6h16M4 10h10M4 14h16M4 18h8',
  sparkles: 'M12 3l1.8 4.7L18.5 9.5l-4.7 1.8L12 16l-1.8-4.7L5.5 9.5l4.7-1.8L12 3zM18 15l.8 2.2L21 18l-2.2.8L18 21l-.8-2.2L15 18l2.2-.8L18 15z',
  device: 'M7 3h10a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1zM11 18h2',
  cloud: 'M7 18a4 4 0 0 1-.6-7.95A6 6 0 0 1 18 9a4.5 4.5 0 0 1-.5 9H7z',
  user: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21a8 8 0 0 1 16 0',
  check: 'M5 12.5l4.5 4.5L19 7.5',
  sun: 'M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4',
  moon: 'M20 14.5A8 8 0 0 1 9.5 4 8 8 0 1 0 20 14.5z',
  sort: 'M7 4v16M4 7l3-3 3 3M17 20V4M14 17l3 3 3-3',
  type: 'M4 19L9 5h1l5 14M6 14h7M16 19l2.5-7h.5l2.5 7M17 17h4',
  target: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM12 12h.01',
  logout: 'M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3M10 17l-5-5 5-5M5 12h11',
  refresh: 'M20 11a8 8 0 0 0-14.9-3M4 4v4h4M4 13a8 8 0 0 0 14.9 3M20 20v-4h-4',
  alert: 'M12 9v4M12 17h.01M10.3 3.9L2.4 18a2 2 0 0 0 1.7 3h15.8a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z',
  file: 'M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8l-5-5zM14 3v5h5',
};

const FILLED: Record<string, string> = {
  play: 'M8 5.5v13a1 1 0 0 0 1.5.86l10.5-6.5a1 1 0 0 0 0-1.72L9.5 4.64A1 1 0 0 0 8 5.5z',
  pause: 'M7 5h3.5v14H7zM13.5 5H17v14h-3.5z',
  bolt: 'M13.5 2L4.5 13.5h6L9.5 22l10-12.5h-6.5L13.5 2z',
  prevSentence: 'M6 5h2v14H6zM19 6.2v11.6a.8.8 0 0 1-1.25.66L10 13.1a1.3 1.3 0 0 1 0-2.2l7.75-5.36A.8.8 0 0 1 19 6.2z',
  nextSentence: 'M16 5h2v14h-2zM5 6.2v11.6a.8.8 0 0 0 1.25.66L14 13.1a1.3 1.3 0 0 0 0-2.2L6.25 5.54A.8.8 0 0 0 5 6.2z',
};

export type IconName = keyof typeof P | keyof typeof FILLED;

export function Icon({
  name,
  size = 22,
  stroke = 1.8,
  ...rest
}: { name: IconName; size?: number; stroke?: number } & Omit<SVGProps<SVGSVGElement>, 'name' | 'stroke'>) {
  const filled = FILLED[name];
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" focusable="false" {...rest}>
      {filled ? (
        <path d={filled} fill="currentColor" />
      ) : (
        <path d={P[name]} fill="none" stroke="currentColor" strokeWidth={stroke} strokeLinecap="round" strokeLinejoin="round" />
      )}
    </svg>
  );
}
