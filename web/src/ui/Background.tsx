import { lazy, Suspense } from 'react';
import type { Settings } from '../lib/types';
import { hasWebGL } from './motion';

const ShaderBackground = lazy(() => import('./ShaderBackground'));

/**
 * Home backdrop: a static CSS gradient that is always present, with the animated
 * @shadergradient/react canvas layered on top when effects are allowed. Unmounted while reading.
 */
export function Background({ theme, animated }: { theme: Settings['theme']; animated: boolean }) {
  return (
    <div className="backdrop" aria-hidden="true" data-animated={animated && hasWebGL()}>
      <div className="backdrop-static" />
      {animated && hasWebGL() && (
        <Suspense fallback={null}>
          <div className="backdrop-shader">
            <ShaderBackground theme={theme} />
          </div>
        </Suspense>
      )}
      <div className="backdrop-scrim" />
    </div>
  );
}
