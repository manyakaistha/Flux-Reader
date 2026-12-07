import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import type { Settings } from '../lib/types';
import { Container } from '../vendor/liquid-glass/container.js';
import '../vendor/liquid-glass/glass.css';
import { hasWebGL } from './motion';

const BACKDROP_PALETTE: Record<Settings['theme'], { base: [string, string, string]; g1: string; g2: string; g3: string }> = {
  midnight: {
    base: ['#161b2e', '#261c38', '#0b0d14'],
    g1: 'rgba(255, 90, 54, 0.55)',
    g2: 'rgba(139, 108, 255, 0.42)',
    g3: 'rgba(255, 181, 71, 0.22)',
  },
  sepia: {
    base: ['#f6eddd', '#efe3cf', '#e8d3b4'],
    g1: 'rgba(255, 130, 80, 0.45)',
    g2: 'rgba(233, 176, 98, 0.5)',
    g3: 'rgba(255, 220, 170, 0.35)',
  },
  paper: {
    base: ['#ffffff', '#f3f1ec', '#ece7f6'],
    g1: 'rgba(255, 120, 90, 0.38)',
    g2: 'rgba(140, 120, 255, 0.28)',
    g3: 'rgba(255, 200, 140, 0.2)',
  },
};

/** Mirrors --shell-bg in tokens.css (read from here, not CSS: during a theme switch the CSS var is stale). */
const SHELL_TINT: Record<Settings['theme'], string> = {
  midnight: 'rgba(255, 255, 255, 0.045)',
  sepia: 'rgba(255, 250, 240, 0.34)',
  paper: 'rgba(255, 255, 255, 0.4)',
};

/** Fast offscreen canvas paint of the static theme gradient (avoids html2canvas cloning the DOM). */
export async function backdropSnapshot(theme: Settings['theme']): Promise<HTMLCanvasElement> {
  const w = Math.max(320, window.innerWidth || 1280);
  const h = Math.max(480, window.innerHeight || 800);
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;
  const p = BACKDROP_PALETTE[theme];
  const lin = ctx.createLinearGradient(0, 0, w * 0.45, h);
  lin.addColorStop(0, p.base[0]);
  lin.addColorStop(0.48, p.base[1]);
  lin.addColorStop(1, p.base[2]);
  ctx.fillStyle = lin;
  ctx.fillRect(0, 0, w, h);

  const drawOrb = (cx: number, cy: number, r: number, color: string) => {
    const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
    g.addColorStop(0, color);
    g.addColorStop(1, 'transparent');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  };
  drawOrb(w * 0.85, -h * 0.1, Math.max(w, h) * 0.75, p.g1);
  drawOrb(-w * 0.1, h * 0.2, Math.max(w, h) * 0.65, p.g2);
  drawOrb(w * 0.5, h * 1.1, Math.max(w, h) * 0.6, p.g3);
  // On desktop the hero sits inside the library shell, so refract what is actually behind it.
  if (w >= 960) {
    ctx.fillStyle = SHELL_TINT[theme];
    ctx.fillRect(0, 0, w, h);
  }
  return canvas;
}

/**
 * Hero floating element rendered with the vendored liquid-glass-js WebGL refraction.
 * `snapshot` paints the static backdrop the glass refracts (used instead of html2canvas, which
 * would clone the whole reader DOM). Falls back to CSS backdrop-filter glass when disabled.
 */
export function LiquidGlass({
  enabled,
  snapshot,
  theme,
  radius = 20,
  type = 'rounded',
  tint = 0.14,
  className = '',
  style,
  children,
  testId,
}: {
  enabled: boolean;
  snapshot: () => Promise<HTMLCanvasElement>;
  theme?: Settings['theme'];
  radius?: number;
  type?: 'rounded' | 'circle' | 'pill';
  tint?: number;
  className?: string;
  style?: CSSProperties;
  children: ReactNode;
  testId?: string;
}) {
  const host = useRef<HTMLDivElement>(null);
  const [el, setEl] = useState<HTMLDivElement | null>(null);
  const live = enabled && hasWebGL();
  const snapRef = useRef(snapshot);
  snapRef.current = snapshot;

  useLayoutEffect(() => {
    if (!live) return;
    Container.resetSnapshot();
    Container.snapshotProvider = () => snapRef.current();
    const c = new Container({ borderRadius: radius, type, tintOpacity: tint });
    c.element.classList.add('liquid-glass');
    c.canvas.style.boxShadow = 'none';
    host.current!.appendChild(c.element);
    setEl(c.element);
    // keep size + refraction offsets in sync with layout / transforms
    const ro = new ResizeObserver(() => c.updateSizeFromDOM());
    ro.observe(c.element);
    let raf = 0;
    let last = '';
    const tick = () => {
      const r = c.element.getBoundingClientRect();
      const key = `${r.left | 0},${r.top | 0},${r.width | 0},${r.height | 0}`;
      if (key !== last) {
        last = key;
        c.render?.();
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      c.destroy();
      setEl(null);
    };
  }, [live, radius, type, tint, theme]);

  useEffect(
    () => () => {
      // fresh snapshot next time (theme may change)
      if (Container.instances.length === 0) Container.resetSnapshot();
    },
    [],
  );

  if (!live) {
    return (
      <div className={`glass glass-strong ${className}`} style={{ borderRadius: radius, ...style }} data-testid={testId}>
        {children}
      </div>
    );
  }
  return (
    <div ref={host} className={`liquid-host ${className}`} style={style} data-testid={testId}>
      {el && createPortal(<div className="liquid-content">{children}</div>, el)}
    </div>
  );
}
