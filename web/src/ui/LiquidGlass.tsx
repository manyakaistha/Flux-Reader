import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Container } from '../vendor/liquid-glass/container.js';
import '../vendor/liquid-glass/glass.css';
import { hasWebGL } from './motion';

/**
 * Hero floating element rendered with the vendored liquid-glass-js WebGL refraction.
 * `snapshot` paints the static backdrop the glass refracts (used instead of html2canvas, which
 * would clone the whole reader DOM). Falls back to CSS backdrop-filter glass when disabled.
 */
export function LiquidGlass({
  enabled,
  snapshot,
  radius = 28,
  type = 'rounded',
  tint = 0.18,
  className = '',
  style,
  children,
  testId,
}: {
  enabled: boolean;
  snapshot: () => Promise<HTMLCanvasElement>;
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
  }, [live, radius, type, tint]);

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
