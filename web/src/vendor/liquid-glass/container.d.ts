// Type declarations for the vendored liquid-glass-js Container (see container.js / LICENSE).
export interface ContainerOptions {
  borderRadius?: number;
  type?: 'rounded' | 'circle' | 'pill';
  tintOpacity?: number;
}

export declare class Container {
  static snapshotProvider: (() => Promise<HTMLCanvasElement>) | null;
  static instances: Container[];
  static pageSnapshot: HTMLCanvasElement | null;
  static resetSnapshot(): void;
  constructor(options?: ContainerOptions);
  element: HTMLDivElement;
  canvas: HTMLCanvasElement;
  borderRadius: number;
  webglInitialized: boolean;
  render: (() => void) | null;
  updateSizeFromDOM(): void;
  destroy(): void;
}
