// Static brand marks, inlined from brand/logo-mark-*.svg and brand/logo-wordmark*.svg (brand workstream)
// so they ship inside the bundle (offline Android) without reaching outside web/.
const WAVE_1_D = 'M 12 27.5 C 18 16.5, 26 16.5, 32 25.5 C 38 34.5, 46 34.5, 52 23.5';
const WAVE_2_D = 'M 12 41.5 C 18 30.5, 26 30.5, 32 39.5 C 38 48.5, 46 48.5, 52 37.5';

/** Static Twin Flux Ribbons mark (silver on dark themes, ink on light themes) with the coral focal orb. */
export function StaticMark({ light, size = 40 }: { light: boolean; size?: number }) {
  const id = light ? 'fm-l' : 'fm-d';
  return (
    <svg viewBox="0 0 64 64" width={size} height={size} fill="none" aria-hidden="true">
      <defs>
        <linearGradient id={`${id}-m`} x1="10" y1="10" x2="54" y2="54" gradientUnits="userSpaceOnUse">
          {light ? (
            <>
              <stop offset="0%" stopColor="#1D2236" />
              <stop offset="55%" stopColor="#111422" />
              <stop offset="100%" stopColor="#241B38" />
            </>
          ) : (
            <>
              <stop offset="0%" stopColor="#FFFFFF" />
              <stop offset="28%" stopColor="#E2E7F3" />
              <stop offset="56%" stopColor="#9BA5BE" />
              <stop offset="82%" stopColor="#CFD6E6" />
              <stop offset="100%" stopColor="#F1F4FA" />
            </>
          )}
        </linearGradient>
        <radialGradient id={`${id}-c`} cx="38%" cy="32%" r="68%">
          <stop offset="0%" stopColor="#FF9475" />
          <stop offset="48%" stopColor="#FF5A36" />
          <stop offset="100%" stopColor="#E03D1A" />
        </radialGradient>
      </defs>
      <path d={WAVE_1_D} stroke={`url(#${id}-m)`} strokeWidth="6.5" strokeLinecap="round" />
      <path d={WAVE_2_D} stroke={`url(#${id}-m)`} strokeWidth="6.5" strokeLinecap="round" />
      <circle cx="43" cy="17.5" r="3.8" fill={`url(#${id}-c)`} />
    </svg>
  );
}

/** "Flux" letterforms from the brand wordmark (no font dependency). Colour via currentColor. */
export function Wordmark({ height = 22 }: { height?: number }) {
  return (
    <svg viewBox="68 15 102 35" height={height} width={(height * 102) / 35} aria-label="Flux" role="img" className="wordmark">
      <g fill="currentColor">
        <path d="M 70.4 17 H 93.4 A 1.1 1.1 0 0 1 94.4 18.5 L 92.9 21.6 A 1.2 1.2 0 0 1 91.8 22.3 H 75.2 V 30.2 H 89.0 A 1.2 1.2 0 0 1 90.2 31.4 V 34.0 A 1.2 1.2 0 0 1 89.0 35.2 H 75.2 V 46.8 A 1.2 1.2 0 0 1 74.0 48 H 70.4 A 1.2 1.2 0 0 1 69.2 46.8 V 18.2 A 1.2 1.2 0 0 1 70.4 17 Z" />
        <rect x="100.5" y="16" width="5.6" height="32" rx="1.4" />
        <path d="M 115.9 25 H 118.7 A 1.4 1.4 0 0 1 120.1 26.4 V 37.4 C 120.1 41.5 122.4 43.6 125.9 43.6 C 129.6 43.6 131.9 41.3 131.9 37.2 V 26.4 A 1.4 1.4 0 0 1 133.3 25 H 136.1 A 1.4 1.4 0 0 1 137.5 26.4 V 46.6 A 1.4 1.4 0 0 1 136.1 48 H 133.4 A 1.2 1.2 0 0 1 132.2 46.8 V 45.2 C 130.6 47.2 128.0 48.5 124.5 48.5 C 118.5 48.5 114.5 44.5 114.5 38.0 V 26.4 A 1.4 1.4 0 0 1 115.9 25 Z" />
        <path d="M 146.2 25 H 150.6 L 157.0 33.0 L 163.4 25 H 167.8 A 1.0 1.0 0 0 1 168.6 26.6 L 159.8 36.5 L 168.6 46.4 A 1.0 1.0 0 0 1 167.8 48 H 163.4 L 157.0 40.0 L 150.6 48 H 146.2 A 1.0 1.0 0 0 1 145.4 46.4 L 154.2 36.5 L 145.4 26.6 A 1.0 1.0 0 0 1 146.2 25 Z" />
      </g>
    </svg>
  );
}
