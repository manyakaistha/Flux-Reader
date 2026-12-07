import { useSyncExternalStore } from 'react';
import { useApp } from '../app/store';

const mq = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : null;

export function usePrefersReducedMotion(): boolean {
  return useSyncExternalStore(
    (fn) => {
      mq?.addEventListener('change', fn);
      return () => mq?.removeEventListener('change', fn);
    },
    () => mq?.matches ?? false,
  );
}

/** Animated shaders / refraction allowed? False when the user asked for fewer effects or reduced motion. */
export function useEffectsEnabled(): boolean {
  const reduce = useApp((s) => s.settings.reduceEffects);
  const prm = usePrefersReducedMotion();
  return !reduce && !prm;
}

/** Device pixel ratio cap for shaders: mobile GPUs get 1–1.5x. */
export function shaderDpr(): number {
  const coarse = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
  return Math.min(window.devicePixelRatio || 1, coarse ? 1.25 : 1.75);
}

/** Tiny vibration on devices that support it (Android/Capacitor); a no-op elsewhere. */
export function haptic(ms = 8) {
  try {
    navigator.vibrate?.(ms);
  } catch {
    /* ignore */
  }
}

/** True for WebGL-capable browsers (cached). */
let webgl: boolean | null = null;
export function hasWebGL(): boolean {
  if (webgl != null) return webgl;
  try {
    const c = document.createElement('canvas');
    webgl = !!(c.getContext('webgl2') || c.getContext('webgl'));
  } catch {
    webgl = false;
  }
  return webgl;
}
