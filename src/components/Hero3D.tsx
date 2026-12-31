import React, { Component, Suspense, useMemo, useEffect, useState, useRef, useCallback } from 'react';
import { Canvas } from '@react-three/fiber';
import {
  ContactShadows,
  Environment,
  Float,
  Lightformer,
  MeshReflectorMaterial,
  OrbitControls,
  Stars,
} from '@react-three/drei';
import * as THREE from 'three';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import { RotateCcw } from 'lucide-react';
import { useTheme } from './themeStore';
import MagnifyingGlass, { CadViewMode } from './MagnifyingGlass';
import { getDeviceProfile } from '../utils/deviceTier';
import { createStudioHdriDomeTexture } from './world/pbrTextures';
import { CinematicColorGrading } from './world/CinematicColorGrading';

const CAD_MODES: { id: CadViewMode; label: string }[] = [
  { id: 'solid', label: 'Solid' },
  { id: 'wireframe', label: 'Mesh' },
  { id: 'xray', label: 'X-Ray' },
];

const CAD_ANGLES: { id: 'iso' | 'front' | 'top'; label: string; pos: [number, number, number] }[] = [
  { id: 'iso', label: 'Iso', pos: [0, 0, 3.6] },
  { id: 'front', label: 'Front', pos: [2.8, 0.55, 2.3] },
  { id: 'top', label: 'Top', pos: [0.1, 3.2, 1.5] },
];

interface HeroCadErrorBoundaryProps {
  onError: () => void;
  children: React.ReactNode;
}

class HeroCadErrorBoundary extends Component<HeroCadErrorBoundaryProps, { hasError: boolean }> {
  constructor(props: HeroCadErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false };
  }
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  componentDidCatch() {
    this.props.onError();
  }
  render() {
    return this.state.hasError ? null : this.props.children;
  }
}

const Hero3DSkeleton: React.FC = () => (
  <div className="w-full h-full flex flex-col items-center justify-center p-6 text-center bg-slate-100/70 dark:bg-[#181818]">
    <div className="w-24 h-24 rounded-2xl border-2 border-slate-300 dark:border-neutral-700 animate-pulse bg-slate-200 dark:bg-[#272727] mb-3" />
    <span className="text-[11px] font-mono-code font-semibold uppercase tracking-wider text-slate-600 dark:text-neutral-300">
      Initializing CAD Viewport...
    </span>
  </div>
);

const Hero3D: React.FC = () => {
  const { theme } = useTheme();
  const profile = useMemo(() => getDeviceProfile(), []);
  const containerRef = useRef<HTMLDivElement>(null);
  const controlsRef = useRef<OrbitControlsImpl>(null);

  const [mode, setMode] = useState<CadViewMode>('solid');
  const [cadFailed, setCadFailed] = useState<boolean>(false);
  const [deferredFxReady, setDeferredFxReady] = useState<boolean>(false);
  const canRender3D = profile.webglSupported && !cadFailed;

  useEffect(() => {
    const id = window.setTimeout(() => setDeferredFxReady(true), 160);
    return () => window.clearTimeout(id);
  }, []);
  const studioHdriTex = useMemo(
    () => createStudioHdriDomeTexture(theme === 'dark'),
    [theme]
  );

  useEffect(() => {
    return () => {
      studioHdriTex.dispose();
    };
  }, [studioHdriTex]);

  const heroGradePreset = useMemo(
    () => ({
      contrast: theme === 'dark' ? 1.08 : 1.04,
      saturation: theme === 'dark' ? 1.12 : 1.06,
      exposure: theme === 'dark' ? 1.04 : 1.0,
      vignette: theme === 'dark' ? 0.2 : 0.1,
      shadowTint: (theme === 'dark' ? [0.94, 0.96, 1.06] : [0.98, 0.99, 1.02]) as [
        number,
        number,
        number,
      ],
      highlightTint: (theme === 'dark' ? [1.04, 1.02, 1.0] : [1.02, 1.01, 0.99]) as [
        number,
        number,
        number,
      ],
    }),
    [theme]
  );
  const [isInView, setIsInView] = useState<boolean>(true);
  const [isTabVisible, setIsTabVisible] = useState<boolean>(
    typeof document !== 'undefined' ? !document.hidden : true
  );

  // Pause WebGL render loop completely when offscreen or tab is hidden (0% idle GPU/battery)
  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;

    const observer = new IntersectionObserver(
      ([entry]) => {
        setIsInView(entry.isIntersecting);
      },
      { threshold: 0.05 }
    );
    observer.observe(el);

    const onVisibility = () => setIsTabVisible(!document.hidden);
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      observer.disconnect();
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, []);

  const handleReset = useCallback(() => {
    controlsRef.current?.reset();
    setMode('solid');
  }, []);

  const handleCameraPreset = useCallback((pos: [number, number, number]) => {
    const ctrl = controlsRef.current;
    if (!ctrl) return;
    ctrl.object.position.set(pos[0], pos[1], pos[2]);
    ctrl.target.set(0, 0, 0);
    ctrl.update();
  }, []);

  const canvasConfig = useMemo(
    () => ({
      camera: { position: [0, 0, 3.6] as [number, number, number], fov: profile.isTouch ? 54 : 50 },
      gl: {
        antialias: profile.tier !== 'low',
        alpha: true,
        toneMapping: THREE.ACESFilmicToneMapping,
        toneMappingExposure: 1.08,
        powerPreference: profile.tier === 'low' ? ('low-power' as const) : ('high-performance' as const),
        stencil: false,
        depth: true,
      },
      dpr: profile.dpr,
      performance: { min: 0.5 },
    }),
    [profile]
  );

  const shouldRenderLoop = isInView && isTabVisible && !profile.reducedMotion;

  return (
    <div
      ref={containerRef}
      className="relative w-full h-full min-h-[290px] md:min-h-[340px] overflow-hidden"
      style={{ touchAction: 'pan-y' }}
    >
      {/* Interactive CAD Mode Controls (top-right) */}
      <div className="absolute top-3.5 right-3.5 z-20 flex items-center gap-1.5 flex-wrap justify-end">
        {canRender3D &&
          CAD_MODES.map((item) => {
            const active = mode === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setMode(item.id)}
                className={`px-2.5 py-1 text-[10px] font-mono-code font-bold uppercase whitespace-nowrap rounded-md border-2 transition-transform duration-200 active:scale-95 ${
                  active
                    ? 'bg-slate-900 text-white border-slate-900 dark:bg-white dark:text-slate-900 dark:border-white'
                    : 'bg-white/90 dark:bg-[#1f1f1f]/90 text-slate-800 dark:text-neutral-200 border-slate-900 dark:border-neutral-600 hover:bg-slate-100 dark:hover:bg-[#272727]'
                }`}
              >
                {item.label}
              </button>
            );
          })}

        {canRender3D && (
          <button
            type="button"
            onClick={handleReset}
            aria-label="Reset 3D camera"
            title="Reset camera"
            className="p-1.5 rounded-md border-2 border-slate-900 dark:border-neutral-600 bg-white/90 dark:bg-[#1f1f1f]/90 text-slate-800 dark:text-neutral-200 hover:bg-slate-100 dark:hover:bg-[#272727] transition-transform active:scale-95"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {/* Transparent CAD schematic fallback when WebGL is unavailable or STL/WebGL fails */}
      {!canRender3D ? (
        <div className="relative h-full w-full flex flex-col items-center justify-between pt-14 pb-4 px-5 text-center bg-transparent">
          <img
            src="/magfy-cad.svg"
            alt="Magfy Optical CAD Assembly Blueprint"
            className="w-full max-w-[260px] h-48 sm:h-56 object-contain select-none"
            loading="lazy"
          />
          <div className="w-full flex items-center justify-between gap-2 pt-2 border-t border-slate-300/80 dark:border-neutral-700/80 text-[10px] font-mono-code font-bold uppercase text-slate-600 dark:text-neutral-300">
            <span>Magfy Optical Aid · Static CAD Preview</span>
            <span className="hidden sm:inline text-slate-500 dark:text-neutral-400">magfy.stl</span>
          </div>
        </div>
      ) : (
        <div className="relative h-full w-full z-10" style={{ touchAction: 'pan-y' }}>
          <HeroCadErrorBoundary onError={() => setCadFailed(true)}>
            <Suspense fallback={<Hero3DSkeleton />}>
              <Canvas
                {...canvasConfig}
                shadows={profile.tier !== 'low' ? 'soft' : false}
                frameloop={shouldRenderLoop ? 'always' : 'demand'}
                style={{ touchAction: 'pan-y' }}
                onCreated={({ gl }) => {
                  const el = gl.domElement;
                  const onLost = (e: Event) => {
                    e.preventDefault();
                    setCadFailed(true);
                  };
                  el.addEventListener('webglcontextlost', onLost, { once: true });
                }}
              >
                <ambientLight intensity={theme === 'dark' ? 0.48 : 0.68} />
                <Environment
                  key={theme}
                  resolution={profile.tier === 'high' ? 128 : 64}
                  frames={1}
                  environmentIntensity={theme === 'dark' ? 1.2 : 1.05}
                >
                  <mesh scale={30}>
                    <sphereGeometry args={[1, 24, 12]} />
                    <meshBasicMaterial map={studioHdriTex} side={THREE.BackSide} />
                  </mesh>
                  <Lightformer
                    form="rect"
                    intensity={theme === 'dark' ? 4.2 : 3.2}
                    color="#ffffff"
                    position={[0, 10, 4]}
                    rotation={[Math.PI / 2, 0, 0]}
                    scale={[16, 16, 1]}
                  />
                  <Lightformer
                    form="rect"
                    intensity={2.4}
                    color={theme === 'dark' ? '#e0e7ff' : '#fef3c7'}
                    position={[-8, 3, 6]}
                    rotation={[0, Math.PI / 3, 0]}
                    scale={[10, 6, 1]}
                  />
                  <Lightformer
                    form="rect"
                    intensity={2.0}
                    color={theme === 'dark' ? '#818cf8' : '#bae6fd'}
                    position={[8, -2, -5]}
                    rotation={[0, -Math.PI / 3, 0]}
                    scale={[10, 6, 1]}
                  />
                </Environment>
                <directionalLight
                  position={[5, 8, 5]}
                  intensity={theme === 'dark' ? 1.45 : 1.85}
                  color={theme === 'dark' ? '#c7d2fe' : '#ffffff'}
                  castShadow={profile.tier !== 'low'}
                  shadow-mapSize-width={profile.tier === 'high' ? 1024 : 512}
                  shadow-mapSize-height={profile.tier === 'high' ? 1024 : 512}
                  shadow-radius={5}
                  shadow-normalBias={0.02}
                />
                <pointLight
                  position={[-6, -6, -3]}
                  intensity={0.65}
                  color={theme === 'dark' ? '#818cf8' : '#38bdf8'}
                />
                <pointLight position={[3, 3, 4]} intensity={0.85} color="#ffffff" />

                {profile.starCount > 0 && (
                  <Stars
                    radius={50}
                    depth={30}
                    count={profile.starCount}
                    factor={theme === 'dark' ? 2.5 : 1.5}
                    saturation={0}
                    fade
                    speed={profile.reducedMotion ? 0 : 0.25}
                  />
                )}

                <Float
                  speed={profile.reducedMotion ? 0 : 1.3}
                  rotationIntensity={profile.reducedMotion ? 0 : 0.35}
                  floatIntensity={profile.reducedMotion ? 0 : 0.4}
                >
                  <MagnifyingGlass mode={mode} reducedMotion={profile.reducedMotion} />
                </Float>

                {/* Studio Soft Ground Contact Shadow + Planar Reflection Stage */}
                {deferredFxReady && profile.tier !== 'low' && (
                  <>
                    <ContactShadows
                      position={[0, -0.82, 0]}
                      opacity={theme === 'dark' ? 0.52 : 0.36}
                      scale={5.2}
                      blur={2.4}
                      far={2.4}
                      resolution={256}
                      frames={profile.reducedMotion ? 1 : 24}
                    />
                    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.835, 0]} receiveShadow>
                      <circleGeometry args={[2.1, 48]} />
                      <MeshReflectorMaterial
                        blur={[260, 90]}
                        resolution={profile.tier === 'high' ? 512 : 256}
                        mixBlur={1}
                        mixStrength={theme === 'dark' ? 1.5 : 0.85}
                        roughness={0.32}
                        depthScale={0.8}
                        minDepthThreshold={0.4}
                        maxDepthThreshold={1.4}
                        color={theme === 'dark' ? '#13161d' : '#eef2f6'}
                        metalness={0.45}
                        mirror={0.45}
                        transparent
                        opacity={theme === 'dark' ? 0.55 : 0.35}
                      />
                    </mesh>
                  </>
                )}

                {deferredFxReady && profile.tier !== 'low' && (
                  <CinematicColorGrading preset={heroGradePreset} enabled />
                )}

                <OrbitControls
                  ref={controlsRef}
                  enableZoom={false}
                  enablePan={false}
                  maxPolarAngle={Math.PI / 1.5}
                  minPolarAngle={Math.PI / 3}
                  autoRotate={!profile.reducedMotion}
                  autoRotateSpeed={0.9}
                  dampingFactor={0.06}
                  enableDamping
                  touches={{
                    ONE: 1,
                    TWO: 0,
                  }}
                />
              </Canvas>
            </Suspense>
          </HeroCadErrorBoundary>

          <div className="absolute top-12 right-3.5 z-20 pointer-events-none hidden sm:block">
            <span className="px-2 py-0.5 rounded border border-slate-300 dark:border-neutral-700 bg-white/80 dark:bg-[#181818]/80 text-[9px] font-mono-code font-bold uppercase text-slate-600 dark:text-neutral-300">
              magfy.stl • Optical CAD
            </span>
          </div>
          <div className="absolute bottom-3.5 left-4 z-20 pointer-events-none">
            <p className="text-[10px] font-mono-code font-bold uppercase text-slate-600 dark:text-neutral-300">
              // DRAG TO ORBIT
            </p>
          </div>
          <div className="hidden sm:flex items-center gap-1 absolute bottom-3 right-3.5 z-20">
            {CAD_ANGLES.map((angle) => (
              <button
                key={angle.id}
                type="button"
                onClick={() => handleCameraPreset(angle.pos)}
                aria-label={`Set camera angle: ${angle.label}`}
                className="px-2 py-1 text-[10px] font-mono-code font-bold uppercase whitespace-nowrap rounded-md border-2 border-slate-900 dark:border-neutral-600 bg-white/90 dark:bg-[#1f1f1f]/90 text-slate-700 dark:text-neutral-300 hover:bg-slate-100 dark:hover:bg-[#272727] transition-transform active:scale-95"
              >
                {angle.label}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

export default Hero3D;
