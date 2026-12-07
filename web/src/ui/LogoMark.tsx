import { LiquidMetal } from '@paper-design/shaders-react';
import { useApp } from '../app/store';
import { StaticMark } from './brand';
import { hasWebGL, useEffectsEnabled } from './motion';

const MASK = `${import.meta.env.BASE_URL}brand/logo-mask.png`;

/**
 * Flux mark: @paper-design LiquidMetal over the brand silhouette mask, with the coral ORP orb
 * layered on top (the mask is single-colour). Static brand SVG when effects are off.
 */
export function LogoMark({ size = 40, animate = true, className = '' }: { size?: number; animate?: boolean; className?: string }) {
  const fx = useEffectsEnabled() && hasWebGL();
  const light = useApp((s) => s.settings.theme !== 'midnight');
  return (
    <span className={`logo-mark ${className}`} style={{ width: size, height: size }} aria-hidden="true">
      {fx ? (
        <>
          {/* static mark underneath: visible until the shader has processed the mask, then covered */}
          <StaticMark light={light} size={size} />
          <LiquidMetal
            image={MASK}
            width={size}
            height={size}
            colorBack="#00000000"
            colorTint={light ? '#5a4a8a' : '#ffffff'}
            shape="none"
            repetition={2}
            softness={0.1}
            shiftRed={0.18}
            shiftBlue={0.18}
            distortion={0.05}
            contour={0.35}
            angle={70}
            speed={animate ? 0.65 : 0}
            scale={1}
            fit="contain"
            minPixelRatio={2}
          />
          <span className="logo-orb" />
        </>
      ) : (
        <StaticMark light={light} size={size} />
      )}
    </span>
  );
}
