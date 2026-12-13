/**
 * O(1) runtime hardware, device-class, and network capability classification.
 * Tunes WebGL quality separately for mobile phones, tablets, laptops/desktops,
 * and low-end / 2G-3G connections so rendering stays smooth without lag or glitches.
 */
export type PerformanceTier = 'low' | 'mid' | 'high';
export type NetworkTier = 'slow' | 'medium' | 'fast';
export type DeviceClass = 'mobile' | 'tablet' | 'desktop';

export interface DeviceProfile {
  deviceClass: DeviceClass;
  tier: PerformanceTier;
  networkTier: NetworkTier;
  loadSceneryProps: boolean;
  loadHeroGlb: boolean;
  preloadModels: boolean;
  shadowsEnabled: boolean;
  shadowResolution: number;
  antialias: boolean;
  reducedMotion: boolean;
  isTouch: boolean;
  webglSupported: boolean;
  dpr: [number, number];
  targetFps: number;
  starCount: number;
  dustCapacity: number;
  rainCount: number;
  telemetryIntervalSec: number;
  autoMount3D: boolean;
  roadSegments: number;
  terrainGridSegs: number;
  scenerySteps: number;
  textureSize: 256 | 512;
  textureAnisotropy: number;
  envResolution: number;
}

let cachedProfile: DeviceProfile | null = null;

function inspectWebGLCapability(): { supported: boolean; isSoftware: boolean } {
  if (typeof document === 'undefined') return { supported: false, isSoftware: false };
  try {
    const canvas = document.createElement('canvas');
    const gl =
      (canvas.getContext('webgl2') as WebGL2RenderingContext | null) ||
      (canvas.getContext('webgl') as WebGLRenderingContext | null) ||
      (canvas.getContext('experimental-webgl') as WebGLRenderingContext | null);
    if (!gl) return { supported: false, isSoftware: false };

    let rendererName = '';
    const debugInfo = gl.getExtension('WEBGL_debug_renderer_info');
    if (debugInfo) {
      rendererName = String(gl.getParameter(debugInfo.UNMASKED_RENDERER_WEBGL) ?? '');
    } else {
      rendererName = String(gl.getParameter(gl.RENDERER) ?? '');
    }
    const lower = rendererName.toLowerCase();
    const isSoftware =
      lower.includes('swiftshader') ||
      lower.includes('llvmpipe') ||
      lower.includes('software') ||
      lower.includes('basic render driver');

    // Immediately release the probe WebGL context so the OS/browser GPU context quota stays clean
    const loseExt = gl.getExtension('WEBGL_lose_context');
    loseExt?.loseContext();
    canvas.width = 0;
    canvas.height = 0;

    return { supported: true, isSoftware };
  } catch {
    return { supported: false, isSoftware: false };
  }
}

export function getDeviceProfile(): DeviceProfile {
  if (cachedProfile) return cachedProfile;

  if (typeof window === 'undefined') {
    return {
      deviceClass: 'desktop',
      tier: 'mid',
      networkTier: 'fast',
      loadSceneryProps: true,
      loadHeroGlb: true,
      preloadModels: true,
      shadowsEnabled: true,
      shadowResolution: 1024,
      antialias: true,
      reducedMotion: false,
      isTouch: false,
      webglSupported: true,
      dpr: [1, 1.5],
      targetFps: 60,
      starCount: 400,
      dustCapacity: 48,
      rainCount: 100,
      telemetryIntervalSec: 0.14,
      autoMount3D: true,
      roadSegments: 640,
      terrainGridSegs: 144,
      scenerySteps: 84,
      textureSize: 512,
      textureAnisotropy: 4,
      envResolution: 128,
    };
  }

  const nav = navigator as Navigator & {
    deviceMemory?: number;
    connection?: { effectiveType?: string; saveData?: boolean; downlink?: number };
  };
  const memoryGb = typeof nav.deviceMemory === 'number' ? nav.deviceMemory : 4;
  const cores = typeof nav.hardwareConcurrency === 'number' ? nav.hardwareConcurrency : 4;
  const effectiveType = nav.connection?.effectiveType ?? '4g';
  const downlinkMbps = typeof nav.connection?.downlink === 'number' ? nav.connection.downlink : 10;
  const saveData = Boolean(nav.connection?.saveData);

  const networkTier: NetworkTier =
    saveData || effectiveType === 'slow-2g' || effectiveType === '2g' || downlinkMbps < 0.7
      ? 'slow'
      : effectiveType === '3g' || downlinkMbps < 2.5
        ? 'medium'
        : 'fast';

  const reducedMotion =
    window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  const coarsePointer = window.matchMedia?.('(pointer: coarse)').matches ?? false;
  const width = window.innerWidth;
  const isTouch = coarsePointer || width < 768;

  const deviceClass: DeviceClass =
    width < 768 ? 'mobile' : isTouch && width < 1100 ? 'tablet' : 'desktop';

  const glCaps = inspectWebGLCapability();
  const webglSupported = glCaps.supported;

  let tier: PerformanceTier = 'high';
  if (!webglSupported || glCaps.isSoftware || reducedMotion || memoryGb <= 2 || cores <= 2) {
    tier = 'low';
  } else if (memoryGb <= 4 || cores <= 4 || isTouch || networkTier !== 'fast') {
    tier = 'mid';
  }

  // Dedicated per-device DPR, shadows, MSAA & particle budgets for tear-free frame pacing
  const dpr: [number, number] =
    tier === 'low' || networkTier === 'slow'
      ? [1, 1.0]
      : deviceClass === 'mobile'
        ? [1, 1.25]
        : deviceClass === 'tablet' || tier === 'mid' || networkTier === 'medium'
          ? [1, 1.4]
          : [1, 1.85];

  const shadowsEnabled =
    deviceClass === 'desktop' && tier !== 'low' && networkTier !== 'slow';
  const shadowResolution =
    deviceClass === 'desktop' && tier === 'high' ? 2048 : 1024;
  const antialias =
    tier !== 'low' &&
    networkTier !== 'slow' &&
    (deviceClass === 'desktop' || tier === 'high');

  const dustCapacity =
    tier === 'low' || networkTier === 'slow'
      ? 14
      : deviceClass === 'mobile'
        ? 22
        : deviceClass === 'tablet'
          ? 36
          : 64;

  const rainCount =
    tier === 'low' || networkTier === 'slow'
      ? 28
      : deviceClass === 'mobile'
        ? 48
        : deviceClass === 'tablet'
          ? 80
          : 130;

  const starCount =
    tier === 'low' || networkTier === 'slow'
      ? 0
      : deviceClass === 'mobile'
        ? 180
        : deviceClass === 'tablet' || networkTier === 'medium'
          ? 280
          : 650;

  const isConstrainedGpu = tier === 'low' || networkTier === 'slow';
  const roadSegments = isConstrainedGpu ? 380 : deviceClass === 'mobile' ? 540 : 780;
  const terrainGridSegs = isConstrainedGpu ? 84 : deviceClass === 'mobile' ? 124 : 196;
  const scenerySteps = isConstrainedGpu ? 44 : deviceClass === 'mobile' ? 68 : 104;
  const textureSize: 256 | 512 = isConstrainedGpu || deviceClass === 'mobile' ? 256 : 512;
  const textureAnisotropy = isConstrainedGpu ? 1 : deviceClass === 'desktop' && tier === 'high' ? 8 : 4;
  const envResolution = isConstrainedGpu || deviceClass === 'mobile' ? 32 : 64;

  cachedProfile = {
    deviceClass,
    tier,
    networkTier,
    loadSceneryProps: networkTier !== 'slow' && !reducedMotion,
    loadHeroGlb: networkTier !== 'slow',
    preloadModels: networkTier === 'fast' && tier !== 'low' && !reducedMotion,
    shadowsEnabled,
    shadowResolution,
    antialias,
    reducedMotion,
    isTouch,
    webglSupported,
    dpr,
    targetFps: tier === 'low' ? 30 : 60,
    starCount,
    dustCapacity,
    rainCount,
    telemetryIntervalSec: deviceClass === 'mobile' ? 0.16 : 0.12,
    autoMount3D: webglSupported && tier !== 'low',
    roadSegments,
    terrainGridSegs,
    scenerySteps,
    textureSize,
    textureAnisotropy,
    envResolution,
  };

  return cachedProfile;
}
