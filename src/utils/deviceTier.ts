/**
 * O(1) runtime hardware and network capability classification.
 * Adapts quality smoothly across 2G/3G/4G/5G connections, budget phones, tablets, and desktops.
 */
export type PerformanceTier = 'low' | 'mid' | 'high';
export type NetworkTier = 'slow' | 'medium' | 'fast';

export interface DeviceProfile {
  tier: PerformanceTier;
  networkTier: NetworkTier;
  loadSceneryProps: boolean;
  reducedMotion: boolean;
  isTouch: boolean;
  webglSupported: boolean;
  dpr: [number, number];
  targetFps: number;
  starCount: number;
  autoMount3D: boolean;
}

let cachedProfile: DeviceProfile | null = null;

function checkWebGLSupport(): boolean {
  if (typeof document === 'undefined') return false;
  try {
    const canvas = document.createElement('canvas');
    return !!(
      window.WebGLRenderingContext &&
      (canvas.getContext('webgl2') || canvas.getContext('webgl') || canvas.getContext('experimental-webgl'))
    );
  } catch {
    return false;
  }
}

export function getDeviceProfile(): DeviceProfile {
  if (cachedProfile) return cachedProfile;

  if (typeof window === 'undefined') {
    return {
      tier: 'mid',
      networkTier: 'fast',
      loadSceneryProps: true,
      reducedMotion: false,
      isTouch: false,
      webglSupported: true,
      dpr: [1, 1.5],
      targetFps: 60,
      starCount: 400,
      autoMount3D: true,
    };
  }

  const nav = navigator as Navigator & {
    deviceMemory?: number;
    connection?: { effectiveType?: string; saveData?: boolean };
  };
  const memoryGb = typeof nav.deviceMemory === 'number' ? nav.deviceMemory : 4;
  const cores = typeof nav.hardwareConcurrency === 'number' ? nav.hardwareConcurrency : 4;
  const effectiveType = nav.connection?.effectiveType ?? '4g';
  const saveData = Boolean(nav.connection?.saveData);

  const networkTier: NetworkTier =
    saveData || effectiveType === 'slow-2g' || effectiveType === '2g'
      ? 'slow'
      : effectiveType === '3g'
        ? 'medium'
        : 'fast';

  const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  const isTouch =
    window.matchMedia?.('(pointer: coarse)').matches ||
    window.innerWidth < 768;
  const webglSupported = checkWebGLSupport();

  let tier: PerformanceTier = 'high';
  if (!webglSupported || reducedMotion || memoryGb <= 2 || cores <= 2) {
    tier = 'low';
  } else if (memoryGb <= 4 || cores <= 4 || isTouch || networkTier !== 'fast') {
    tier = 'mid';
  }

  const dpr: [number, number] =
    tier === 'low' || networkTier === 'slow'
      ? [1, 1.05]
      : tier === 'mid' || isTouch || networkTier === 'medium'
        ? [1, 1.35]
        : [1, 1.85];

  cachedProfile = {
    tier,
    networkTier,
    loadSceneryProps: networkTier !== 'slow' && !reducedMotion,
    reducedMotion,
    isTouch,
    webglSupported,
    dpr,
    targetFps: tier === 'low' ? 30 : 60,
    starCount: tier === 'low' || networkTier === 'slow' ? 0 : networkTier === 'medium' ? 180 : tier === 'mid' ? 280 : 700,
    // On 2 GB phones / legacy hardware, defer WebGL allocation until user taps "Launch 3D CAD"
    autoMount3D: tier !== 'low',
  };

  return cachedProfile;
}
