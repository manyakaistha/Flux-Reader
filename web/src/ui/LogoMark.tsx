import { LiquidMetal } from '@paper-design/shaders-react';
import { hasWebGL, useEffectsEnabled } from './motion';

const MASK = `${import.meta.env.BASE_URL}brand/logo-mask.png`;

/** Flux mark: @paper-design LiquidMetal over the brand mask; a static metallic CSS mask when effects are off. */
export function LogoMark({ size = 40, animate = true, className = '' }: { size?: number; animate?: boolean; className?: string }) {
  const fx = useEffectsEnabled() && hasWebGL();
  return (
    <span className={`logo-mark ${className}`} style={{ width: size, height: size, ['--mask' as string]: `url(${MASK})` }} aria-hidden="true">
      {fx ? (
        <LiquidMetal
          image={MASK}
          width={size}
          height={size}
          colorBack="#00000000"
          colorTint="#ffd7c7"
          shape="none"
          repetition={2}
          softness={0.1}
          shiftRed={0.3}
          shiftBlue={0.3}
          distortion={0.07}
          contour={0.4}
          angle={70}
          speed={animate ? 1 : 0}
          scale={1}
          fit="contain"
          minPixelRatio={2}
          maxPixelCount={size * size * 9}
        />
      ) : (
        <span className="logo-static" />
      )}
    </span>
  );
}
