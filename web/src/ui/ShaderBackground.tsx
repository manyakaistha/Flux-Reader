// Lazy-loaded (pulls in three.js). Only mounted on the library/home screen with effects enabled.
import { ShaderGradient, ShaderGradientCanvas } from '@shadergradient/react';
import type { Settings } from '../lib/types';
import { shaderDpr } from './motion';

const COLORS: Record<Settings['theme'], { c1: string; c2: string; c3: string; brightness: number }> = {
  midnight: { c1: '#ff5a36', c2: '#43287a', c3: '#0b0d14', brightness: 0.95 },
  sepia: { c1: '#ff8a52', c2: '#f1c98c', c3: '#efe3cf', brightness: 1.15 },
  paper: { c1: '#ff9a80', c2: '#c9bfff', c3: '#ffffff', brightness: 1.2 },
};

export default function ShaderBackground({ theme }: { theme: Settings['theme'] }) {
  const c = COLORS[theme];
  return (
    <ShaderGradientCanvas
      style={{ position: 'absolute', inset: 0 }}
      pixelDensity={shaderDpr()}
      fov={45}
      pointerEvents="none"
      lazyLoad={false}
      powerPreference="low-power"
    >
      <ShaderGradient
        control="props"
        type="plane"
        animate="on"
        uSpeed={0.14}
        uStrength={3.6}
        uDensity={1.25}
        uFrequency={5.5}
        uAmplitude={1}
        positionX={-1.2}
        positionY={0}
        positionZ={0}
        rotationX={0}
        rotationY={10}
        rotationZ={50}
        color1={c.c1}
        color2={c.c2}
        color3={c.c3}
        reflection={0.1}
        cAzimuthAngle={180}
        cPolarAngle={90}
        cDistance={3.4}
        cameraZoom={1}
        lightType="3d"
        brightness={c.brightness}
        grain="off"
        enableTransition={false}
      />
    </ShaderGradientCanvas>
  );
}
