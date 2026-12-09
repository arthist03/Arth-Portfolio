import React, { Component, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { useGLTF } from '@react-three/drei';
import { STLLoader } from 'three/examples/jsm/loaders/STLLoader.js';
import * as THREE from 'three';
import { getDeviceProfile } from '../../utils/deviceTier';
import {
  createF1BroadcastScreenTexture,
  createGantrySignTexture,
  createGroundTopicTexture,
} from './canvasTextures';
import {
  createFiaKerbTexture,
  createHighwayAsphaltTexture,
  createTerrainMaps,
} from './pbrTextures';
import { createTubeCurveGeometry } from './sculptedGeometries';
import {
  buildJourneyRoadGeometries,
  buildTerrainSampler,
  createPitLaneCurve,
  PIT_BOX_T,
  PIT_ENTRY_U,
  PIT_EXIT_U,
  PIT_STOP_SPEC,
  STATIONS,
  StationId,
  StationSpec,
} from './journeySpline';

interface WorldLandmarksProps {
  curve: THREE.CatmullRomCurve3;
  pitCurve?: THREE.CatmullRomCurve3;
  isNight: boolean;
  wetRoad?: boolean;
  activeStationId: StationId | null;
  loadSceneryProps?: boolean;
}

function createStartFinishGridTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 192;
  const ctx = canvas.getContext('2d')!;

  const cols = 16;
  const rows = 4;
  const cw = canvas.width / cols;
  const ch = 128 / rows;

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      ctx.fillStyle = (r + c) % 2 === 0 ? '#f8fafc' : '#0f172a';
      ctx.fillRect(c * cw, r * ch, cw, ch);
    }
  }

  // FIA Grid Starting Boxes & Start Stripe
  ctx.fillStyle = '#dc2626';
  ctx.fillRect(0, 128, canvas.width, 12);
  ctx.strokeStyle = '#f8fafc';
  ctx.lineWidth = 6;
  ctx.strokeRect(108, 148, 92, 36);
  ctx.strokeRect(312, 148, 92, 36);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function createBrakeBoardTexture(meters: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 192;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, 0, 256, 192);
  ctx.strokeStyle = '#f8fafc';
  ctx.lineWidth = 8;
  ctx.strokeRect(6, 6, 244, 180);

  ctx.fillStyle = '#f8fafc';
  ctx.font = '700 108px "Geist Mono", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(meters), 128, 102);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

class ModelErrorBoundary extends Component<
  { fallback: React.ReactNode; children: React.ReactNode },
  { hasError: boolean }
> {
  constructor(props: { fallback: React.ReactNode; children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false };
  }
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  render() {
    return this.state.hasError ? this.props.fallback : this.props.children;
  }
}

/**
 * Loads any rigid .glb prop, computes true Box3 bounds, normalizes by `maxDim`
 * (never solely by Y, preventing flat objects from exploding horizontally across the road),
 * centers X/Z cleanly, and sits min.y strictly at local y = 0.
 */
const NormalizedGLBProp: React.FC<{
  url: string;
  targetMaxDim: number;
  rotationY?: number;
  spinSpeed?: number;
}> = ({ url, targetMaxDim, rotationY = 0, spinSpeed = 0 }) => {
  const { scene } = useGLTF(url, '/draco/');
  const groupRef = useRef<THREE.Group>(null);

  const normalized = useMemo(() => {
    const clone = scene.clone(true);
    clone.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(clone);
    const size = new THREE.Vector3();
    const center = new THREE.Vector3();
    box.getSize(size);
    box.getCenter(center);

    const maxDim = Math.max(size.x, size.y, size.z, 0.0001);
    const scale = targetMaxDim / maxDim;

    clone.scale.multiplyScalar(scale);
    clone.position.set(-center.x * scale, -box.min.y * scale, -center.z * scale);

    clone.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.castShadow = true;
        obj.receiveShadow = true;
        if (obj.material) {
          const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
          mats.forEach((m) => {
            if (m instanceof THREE.MeshStandardMaterial) {
              m.envMapIntensity = 1.75;
            }
          });
        }
      }
    });

    return clone;
  }, [scene, targetMaxDim]);

  useFrame((_, delta) => {
    if (spinSpeed !== 0 && groupRef.current) {
      groupRef.current.rotation.y += delta * spinSpeed;
    }
  });

  return (
    <group ref={groupRef} rotation={[0, rotationY, 0]}>
      <primitive object={normalized} />
    </group>
  );
};

// Preload core exhibit props on fast networks/capable hardware; 2G/3G/low-RAM stream lazily on demand
const landmarksPreloadProfile = getDeviceProfile();
if (landmarksPreloadProfile.webglSupported && landmarksPreloadProfile.preloadModels) {
  [
    '/models/research_pc.glb',
    '/models/book_open.glb',
    '/models/projects_pc.glb',
    '/models/radar.glb',
    '/models/antenna.glb',
  ].forEach((p) => useGLTF.preload(p, '/draco/'));
}

/**
 * Roadside stadium light pole with real inward/downward SpotLight physics aimed over the tarmac.
 */
const TracksideFloodLamp: React.FC<{
  x: number;
  y: number;
  z: number;
  rotY: number;
  isNight: boolean;
  hasLight: boolean;
}> = ({ x, y, z, rotY, isNight, hasLight }) => {
  const beamTarget = useMemo(() => new THREE.Object3D(), []);
  return (
    <group position={[x, y, z]} rotation={[0, rotY, 0]}>
      <NormalizedGLBProp url="/models/street_lamp.glb" targetMaxDim={4.8} />
      {isNight && (
        <>
          <mesh position={[0, 4.44, 0.56]} rotation={[Math.PI / 2, 0, 0]}>
            <planeGeometry args={[0.38, 0.62]} />
            <meshBasicMaterial color="#fffbeb" />
          </mesh>
          {hasLight && (
            <>
              <primitive object={beamTarget} position={[0, 0.0, 5.2]} />
              <spotLight
                position={[0, 4.35, 0.65]}
                target={beamTarget}
                color="#fff7ed"
                intensity={96}
                distance={68}
                angle={0.85}
                penumbra={0.78}
                decay={1.25}
              />
            </>
          )}
        </>
      )}
    </group>
  );
};

/**
 * Heavy stone/steel foundation pedestal sunken deeply (-0.85m) into sloped hills so nothing ever floats.
 */
const StationPlinth: React.FC<{
  radius?: number;
  height?: number;
  accentHex: string;
  isNight: boolean;
  children: React.ReactNode;
}> = ({ radius = 2.4, height = 0.55, accentHex, isNight, children }) => (
  <group>
    <mesh position={[0, -0.45, 0]} receiveShadow castShadow>
      <cylinderGeometry args={[radius + 0.15, radius + 0.35, 1.4, 28]} />
      <meshStandardMaterial color="#1e293b" roughness={0.65} metalness={0.3} />
    </mesh>
    <mesh position={[0, height * 0.5, 0]} receiveShadow castShadow>
      <cylinderGeometry args={[radius - 0.15, radius, height, 28]} />
      <meshStandardMaterial color={isNight ? '#27272a' : '#e2e8f0'} roughness={0.42} metalness={0.35} />
    </mesh>
    <mesh position={[0, height + 0.01, 0]} rotation={[-Math.PI / 2, 0, 0]}>
      <ringGeometry args={[radius - 0.28, radius - 0.16, 32]} />
      <meshBasicMaterial color={accentHex} />
    </mesh>
    {isNight && (
      <pointLight
        position={[0, height + 4.2, 1.5]}
        color="#f8fafc"
        intensity={14}
        distance={18}
        decay={2}
      />
    )}
    <group position={[0, height, 0]}>{children}</group>
  </group>
);

const AboutOpticalExhibit: React.FC<{ isNight: boolean }> = ({ isNight }) => {
  const spinRef = useRef<THREE.Group>(null);
  const [stlGeometry, setStlGeometry] = useState<THREE.BufferGeometry | null>(null);
  const [stlScale, setStlScale] = useState<number>(18);

  useEffect(() => {
    let active = true;
    const loader = new STLLoader();
    loader.load(
      '/magfy.stl',
      (raw) => {
        if (!active) {
          raw.dispose();
          return;
        }
        const geo = raw.clone();
        geo.center();
        geo.computeVertexNormals();
        geo.computeBoundingBox();
        const box = geo.boundingBox;
        let s = 18;
        if (box) {
          const maxDim = Math.max(box.max.x - box.min.x, box.max.y - box.min.y, box.max.z - box.min.z, 0.001);
          s = 3.1 / maxDim;
        }
        setStlScale(s);
        setStlGeometry(geo);
      },
      undefined,
      () => {}
    );
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => () => stlGeometry?.dispose(), [stlGeometry]);

  useFrame((_, delta) => {
    if (spinRef.current) spinRef.current.rotation.y += delta * 0.5;
  });

  return (
    <StationPlinth accentHex="#f59e0b" isNight={isNight}>
      <group ref={spinRef} position={[0, 1.7, 0]}>
        {stlGeometry && (
          <group scale={[stlScale, stlScale, stlScale]} rotation={[-0.25, 0.4, -0.14]}>
            <mesh geometry={stlGeometry} castShadow receiveShadow>
              <meshPhysicalMaterial color="#f8fafc" metalness={0.88} roughness={0.18} clearcoat={0.8} />
            </mesh>
          </group>
        )}
      </group>
    </StationPlinth>
  );
};

/**
 * Rigid, solidly-jointed Dual-Arm Surgical Robotics Suite anchored on its plinth (zero floating SkinnedMesh parts).
 */
const SurgicalRoboticsExhibit: React.FC<{ isNight: boolean }> = ({ isNight }) => {
  const armLeftRef = useRef<THREE.Group>(null);
  const armRightRef = useRef<THREE.Group>(null);

  useFrame((state) => {
    const t = state.clock.getElapsedTime();
    if (armLeftRef.current) {
      armLeftRef.current.rotation.y = 0.25 + Math.sin(t * 1.0) * 0.25;
    }
    if (armRightRef.current) {
      armRightRef.current.rotation.y = -0.25 - Math.sin(t * 1.0 + 0.8) * 0.25;
    }
  });

  return (
    <StationPlinth radius={2.6} accentHex="#0ea5e9" isNight={isNight}>
      {/* Central Operating Table Console */}
      <mesh position={[0, 0.45, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.42, 0.56, 0.9, 18]} />
        <meshStandardMaterial color="#334155" metalness={0.85} roughness={0.25} />
      </mesh>
      <mesh position={[0, 0.95, 0]} castShadow receiveShadow>
        <boxGeometry args={[1.65, 0.16, 0.85]} />
        <meshPhysicalMaterial color="#0f766e" roughness={0.28} metalness={0.2} clearcoat={0.7} />
      </mesh>

      {/* Left Rigid Articulated Surgical Column */}
      <group position={[-1.4, 0, -0.2]}>
        <mesh position={[0, 1.0, 0]} castShadow>
          <cylinderGeometry args={[0.18, 0.28, 2.0, 14]} />
          <meshStandardMaterial color="#1e293b" metalness={0.88} roughness={0.22} />
        </mesh>
        <group ref={armLeftRef} position={[0, 1.9, 0]}>
          <mesh position={[0.45, 0, 0]} rotation={[0, 0, -Math.PI / 2]} castShadow>
            <cylinderGeometry args={[0.09, 0.11, 1.05, 12]} />
            <meshPhysicalMaterial color="#f8fafc" roughness={0.2} clearcoat={0.8} />
          </mesh>
          <mesh position={[0.98, -0.22, 0]} castShadow>
            <cylinderGeometry args={[0.05, 0.04, 0.55, 10]} />
            <meshStandardMaterial color="#f59e0b" metalness={0.88} roughness={0.2} />
          </mesh>
        </group>
      </group>

      {/* Right Rigid Articulated Surgical Column */}
      <group position={[1.4, 0, -0.2]}>
        <mesh position={[0, 1.0, 0]} castShadow>
          <cylinderGeometry args={[0.18, 0.28, 2.0, 14]} />
          <meshStandardMaterial color="#1e293b" metalness={0.88} roughness={0.22} />
        </mesh>
        <group ref={armRightRef} position={[0, 1.9, 0]}>
          <mesh position={[-0.45, 0, 0]} rotation={[0, 0, Math.PI / 2]} castShadow>
            <cylinderGeometry args={[0.09, 0.11, 1.05, 12]} />
            <meshPhysicalMaterial color="#f8fafc" roughness={0.2} clearcoat={0.8} />
          </mesh>
          <mesh position={[-0.98, -0.22, 0]} castShadow>
            <cylinderGeometry args={[0.05, 0.04, 0.55, 10]} />
            <meshStandardMaterial color="#f59e0b" metalness={0.88} roughness={0.2} />
          </mesh>
        </group>
      </group>

      {/* Connected Surgical Overhead Boom Column */}
      <mesh position={[0, 1.45, -0.95]} castShadow>
        <cylinderGeometry args={[0.1, 0.14, 2.9, 12]} />
        <meshStandardMaterial color="#475569" metalness={0.85} roughness={0.22} />
      </mesh>
      <mesh position={[0, 2.85, -0.45]} rotation={[Math.PI / 2, 0, 0]} castShadow>
        <cylinderGeometry args={[0.08, 0.08, 1.05, 10]} />
        <meshStandardMaterial color="#475569" metalness={0.85} roughness={0.22} />
      </mesh>
      <mesh position={[0, 2.75, 0.05]} castShadow>
        <cylinderGeometry args={[0.62, 0.72, 0.16, 20]} />
        <meshPhysicalMaterial color="#f8fafc" roughness={0.2} clearcoat={0.8} />
      </mesh>
      <mesh position={[0, 2.66, 0.05]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.42, 0.06, 8, 20]} />
        <meshStandardMaterial color="#e0f2fe" emissive="#bae6fd" emissiveIntensity={isNight ? 2.5 : 1.2} />
      </mesh>
    </StationPlinth>
  );
};

const EducationOverRoadArch: React.FC<{ isNight: boolean }> = ({ isNight }) => {
  const archGeo = useMemo(
    () =>
      createTubeCurveGeometry(
        [
          [-4.9, -0.4, 0],
          [-4.2, 3.6, 0],
          [-2.1, 5.6, 0],
          [0, 6.2, 0],
          [2.1, 5.6, 0],
          [4.2, 3.6, 0],
          [4.9, -0.4, 0],
        ],
        0.36,
        42,
        14
      ),
    []
  );

  useEffect(() => () => archGeo.dispose(), [archGeo]);

  return (
    <group>
      <mesh geometry={archGeo} castShadow receiveShadow>
        <meshPhysicalMaterial
          color="#eab308"
          emissive="#eab308"
          emissiveIntensity={isNight ? 0.45 : 0.0}
          metalness={0.88}
          roughness={0.18}
          clearcoat={0.7}
        />
      </mesh>
      {isNight && <pointLight position={[0, 5.5, 0]} color="#fef08a" intensity={14} distance={22} decay={2} />}
    </group>
  );
};

function createPitSpeedBoardTexture(num: string, sub: string, bg: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, 0, 256, 256);
  ctx.strokeStyle = '#e2e8f0';
  ctx.lineWidth = 10;
  ctx.strokeRect(10, 10, 236, 236);
  ctx.fillStyle = bg;
  ctx.fillRect(20, 20, 216, 152);
  ctx.fillStyle = '#ffffff';
  ctx.font = '800 108px "Manrope", "Geist", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(num, 128, 100);
  ctx.font = '700 28px "Geist Mono", monospace';
  ctx.fillStyle = '#e2e8f0';
  ctx.fillText(sub, 128, 210);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createPitBoxFloorTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 1024;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 512, 1024);

  // Translucent dark-charcoal rubberized pit apron stain inside box
  ctx.fillStyle = 'rgba(10, 12, 18, 0.55)';
  ctx.fillRect(36, 40, 440, 944);

  // Twin racing tire burn tracks inside stall
  ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
  ctx.fillRect(104, 140, 68, 760);
  ctx.fillRect(340, 140, 68, 760);

  // Outer red & white F1 Pit Box boundary rails
  ctx.fillStyle = '#dc2626';
  ctx.fillRect(24, 32, 22, 960);
  ctx.fillRect(466, 32, 22, 960);
  ctx.fillStyle = '#f8fafc';
  for (let y = 32; y < 992; y += 96) {
    ctx.fillRect(24, y, 22, 44);
    ctx.fillRect(466, y, 22, 44);
  }

  // Front crisp white STOP box line + yellow front-jack T-mark
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(24, 32, 464, 34);
  ctx.fillStyle = '#facc15';
  ctx.fillRect(96, 154, 320, 26);
  ctx.fillRect(240, 96, 32, 84);

  // Stenciled "BOX // ARTH 09" & "CLASSIC" floor marking
  ctx.fillStyle = 'rgba(248, 250, 252, 0.88)';
  ctx.font = '800 54px "Manrope", "Geist", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('BOX · #09', 256, 780);
  ctx.fillStyle = '#ef4444';
  ctx.font = '700 32px "Geist Mono", monospace';
  ctx.fillText('PIT STOP AREA', 256, 842);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

function createPitGarageInteriorTexture(bayNum: string, isHeroBay: boolean): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  // Clean silver/charcoal composite pit garage walls
  ctx.fillStyle = '#181c24';
  ctx.fillRect(0, 0, 512, 512);
  ctx.fillStyle = '#232834';
  for (let x = 0; x < 512; x += 64) {
    ctx.fillRect(x + 2, 0, 60, 512);
  }

  // Overhead Scuderia/MedTech fascia stripe & illuminated soffit
  ctx.fillStyle = isHeroBay ? '#dc2626' : '#1e293b';
  ctx.fillRect(0, 0, 512, 82);
  ctx.fillStyle = '#ffffff';
  ctx.font = '800 34px "Manrope", "Geist", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(isHeroBay ? 'GARAGE 09 · ARTH KADIYA' : `TEAM BAY ${bayNum}`, 256, 42);

  // Interior red tool drawer cabinets at bottom
  ctx.fillStyle = '#b91c1c';
  ctx.fillRect(28, 360, 210, 128);
  ctx.fillRect(274, 360, 210, 128);
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 4;
  for (let dy = 382; dy < 480; dy += 24) {
    ctx.beginPath();
    ctx.moveTo(36, dy);
    ctx.lineTo(230, dy);
    ctx.moveTo(282, dy);
    ctx.lineTo(476, dy);
    ctx.stroke();
  }

  // Telemetry monitor array mounted on rear garage wall
  ctx.fillStyle = '#090d16';
  ctx.fillRect(66, 120, 380, 180);
  ctx.strokeStyle = '#475569';
  ctx.lineWidth = 5;
  ctx.strokeRect(66, 120, 380, 180);

  // Stylized telemetry bars & waveform inside monitors
  ctx.fillStyle = '#10b981';
  ctx.font = '700 22px "Geist Mono", monospace';
  ctx.textAlign = 'left';
  ctx.fillText('TELEMETRY // CAR 09 READY', 86, 158);
  ctx.fillStyle = '#38bdf8';
  ctx.fillText('TIRE TEMP: 94 C   FUEL: OK', 86, 198);
  ctx.fillStyle = '#facc15';
  ctx.fillText('CLASSIC SITE PORTAL: LIVE', 86, 238);
  ctx.fillStyle = '#dc2626';
  ctx.fillRect(86, 266, 320, 10);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

function createPaddockGlassTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#0b1220';
  ctx.fillRect(0, 0, 1024, 256);

  // Subtle warm hospitality suite interior ceiling glow patches inside glass windows
  for (let wx = 20; wx < 1000; wx += 128) {
    ctx.fillStyle = 'rgba(56, 189, 248, 0.14)';
    ctx.fillRect(wx + 8, 22, 108, 190);
    ctx.fillStyle = 'rgba(250, 204, 21, 0.16)';
    ctx.fillRect(wx + 24, 34, 76, 18);
  }

  // Brushed aluminum curtain-wall window mullions
  ctx.fillStyle = '#64748b';
  for (let mx = 0; mx <= 1024; mx += 128) {
    ctx.fillRect(mx, 0, 10, 256);
  }
  ctx.fillRect(0, 0, 1024, 14);
  ctx.fillRect(0, 240, 1024, 16);

  // Bold Scuderia header plate
  ctx.fillStyle = '#dc2626';
  ctx.fillRect(262, 0, 500, 74);
  ctx.fillStyle = '#ffffff';
  ctx.font = '800 40px "Manrope", "Geist", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('PIT STOP · CLASSIC SITE', 512, 38);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

function createPitWallTimingTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#060911';
  ctx.fillRect(0, 0, 512, 256);
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 6;
  ctx.strokeRect(6, 6, 500, 244);

  const rows = [
    ['P1', 'ARTH #09', '1:21.482', '#10b981'],
    ['S1', '24.810', 'PURPLE', '#a855f7'],
    ['S2', '31.204', 'GREEN', '#22c55e'],
    ['PIT', 'BOX BOX', 'CLASSIC', '#ef4444'],
  ];
  rows.forEach(([k, v, s, col], i) => {
    const y = 34 + i * 54;
    ctx.fillStyle = '#111827';
    ctx.fillRect(18, y, 476, 42);
    ctx.fillStyle = col;
    ctx.fillRect(18, y, 10, 42);
    ctx.font = '700 22px "Geist Mono", monospace';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#94a3b8';
    ctx.fillText(k, 40, y + 22);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(v, 118, y + 22);
    ctx.textAlign = 'right';
    ctx.fillStyle = col;
    ctx.fillText(s, 478, y + 22);
  });

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Full 3D Formula 1 Pit Stop Complex matching real FIA GP Pit Lane architecture:
 * - Long 8-Bay Uniform Silver Concrete Pit Building (52m) with recessed bays & center Garage 09 highlight
 * - Continuous Concrete FIA Pit Wall + Wire Debris Catch Fence + 7 Team Pit-Wall Timing Stands
 * - Continuous Pit Apron Walkway & Bright Orange/Red Pit Box Stall centered at t = 0.50
 * - Side 80 km/h FIA Speed Limit & Pit Exit Markers + Wheel-Gun Boom & 5-Lamp Release Bar
 */
const PIT_GARAGE_BAY_NUMBERS = ['06', '07', '08', '09', '10', '11', '12'] as const;

const PitLaneComplex3D: React.FC<{
  pitCurve: THREE.CatmullRomCurve3;
  isNight: boolean;
  isActiveStop: boolean;
}> = ({ pitCurve, isNight, isActiveStop }) => {
  const speed80Tex = useMemo(() => createPitSpeedBoardTexture('80', 'PIT LIMIT', '#1d4ed8'), []);
  const exitGoTex = useMemo(() => createPitSpeedBoardTexture('GO', 'PIT EXIT', '#047857'), []);
  const boxFloorTex = useMemo(() => createPitBoxFloorTexture(), []);
  const bayTextures = useMemo(
    () => PIT_GARAGE_BAY_NUMBERS.map((num) => createPitGarageInteriorTexture(num, num === '09')),
    []
  );
  const paddockGlassTex = useMemo(() => createPaddockGlassTexture(), []);
  const pitWallScreenTex = useMemo(() => createPitWallTimingTexture(), []);

  useEffect(() => {
    return () => {
      speed80Tex.dispose();
      exitGoTex.dispose();
      boxFloorTex.dispose();
      bayTextures.forEach((tex) => tex.dispose());
      paddockGlassTex.dispose();
      pitWallScreenTex.dispose();
    };
  }, [
    speed80Tex,
    exitGoTex,
    boxFloorTex,
    bayTextures,
    paddockGlassTex,
    pitWallScreenTex,
  ]);

  const anchors = useMemo(() => {
    const up = new THREE.Vector3(0, 1, 0);
    const sample = (t: number) => {
      const pos = pitCurve.getPointAt(t);
      const tan = pitCurve.getTangentAt(t);
      const right = new THREE.Vector3().crossVectors(tan, up).normalize();
      const yaw = Math.atan2(-tan.x, -tan.z);
      return { pos, tan, right, yaw };
    };
    return {
      entry: sample(0.22),
      portal: sample(0.14),
      mid: sample(PIT_BOX_T),
      exit: sample(0.79),
    };
  }, [pitCurve]);

  const lampColor = isActiveStop ? '#10b981' : '#dc2626';
  const bayOffsets = [-16.2, -10.8, -5.4, 0, 5.4, 10.8, 16.2];
  const standOffsets = [-12.0, -6.0, 0.0, 6.0, 12.0];

  return (
    <group>
      {/* SLEEK PIT ENTRY PORTAL ARCH RING */}
      <group
        position={[anchors.portal.pos.x, anchors.portal.pos.y, anchors.portal.pos.z]}
        rotation={[0, anchors.portal.yaw, 0]}
      >
        <mesh position={[0, 2.35, 0]} rotation={[0, 0, 0]}>
          <torusGeometry args={[3.3, 0.085, 10, 36, Math.PI]} />
          <meshStandardMaterial
            color="#dc2626"
            emissive="#ef4444"
            emissiveIntensity={isActiveStop ? 2.4 : isNight ? 1.5 : 0.85}
            metalness={0.5}
            roughness={0.25}
          />
        </mesh>
        {[-3.3, 3.3].map((px, pi) => (
          <mesh key={pi} position={[px, 1.18, 0]} castShadow>
            <cylinderGeometry args={[0.08, 0.1, 2.36, 8]} />
            <meshStandardMaterial color="#1e293b" metalness={0.85} roughness={0.25} />
          </mesh>
        ))}
      </group>

      {/* SLEEK PIT ENTRY 80 KM/H SPEED LIMIT SIGNPOST (pole terminates below sign backing) */}
      <group
        position={[anchors.entry.pos.x, anchors.entry.pos.y, anchors.entry.pos.z]}
        rotation={[0, anchors.entry.yaw, 0]}
      >
        <mesh position={[-3.35, 1.13, 0]} castShadow>
          <cylinderGeometry args={[0.065, 0.085, 2.26, 8]} />
          <meshStandardMaterial color="#facc15" metalness={0.5} roughness={0.4} />
        </mesh>
        <mesh position={[-3.35, 2.88, 0]} castShadow>
          <boxGeometry args={[1.28, 1.28, 0.08]} />
          <meshStandardMaterial color="#0f172a" metalness={0.6} roughness={0.35} />
        </mesh>
        <mesh position={[-3.35, 2.88, 0.045]}>
          <planeGeometry args={[1.22, 1.22]} />
          <meshBasicMaterial map={speed80Tex} />
        </mesh>
        <mesh position={[-3.35, 2.88, -0.045]} rotation={[0, Math.PI, 0]}>
          <planeGeometry args={[1.22, 1.22]} />
          <meshBasicMaterial map={speed80Tex} />
        </mesh>
      </group>

      {/* SLEEK PIT EXIT SIGNPOST (pole terminates below sign backing) */}
      <group
        position={[anchors.exit.pos.x, anchors.exit.pos.y, anchors.exit.pos.z]}
        rotation={[0, anchors.exit.yaw, 0]}
      >
        <mesh position={[-3.35, 1.13, 0]} castShadow>
          <cylinderGeometry args={[0.065, 0.085, 2.26, 8]} />
          <meshStandardMaterial color="#94a3b8" metalness={0.8} roughness={0.3} />
        </mesh>
        <mesh position={[-3.35, 2.88, 0]} castShadow>
          <boxGeometry args={[1.24, 1.24, 0.08]} />
          <meshStandardMaterial color="#0f172a" metalness={0.6} roughness={0.35} />
        </mesh>
        <mesh position={[-3.35, 2.88, 0.045]}>
          <planeGeometry args={[1.18, 1.18]} />
          <meshBasicMaterial map={exitGoTex} />
        </mesh>
        <mesh position={[-3.35, 2.88, -0.045]} rotation={[0, Math.PI, 0]}>
          <planeGeometry args={[1.18, 1.18]} />
          <meshBasicMaterial map={exitGoTex} />
        </mesh>
      </group>

      {/* 38M 7-BAY FORMULA 1 PIT COMPLEX + CONTINUOUS PIT WALL STANDS (centered on tPit = 0.50) */}
      <group
        position={[anchors.mid.pos.x, anchors.mid.pos.y, anchors.mid.pos.z]}
        rotation={[0, anchors.mid.yaw, 0]}
      >
        {/* Continuous Pit Lane Orange Apron Edge Strip (cleanly flanking white garage apron at x = +2.35) */}
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[2.18, 0.056, 0]}>
          <planeGeometry args={[0.32, 39.2]} />
          <meshBasicMaterial color="#ea580c" />
        </mesh>
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.064, 0]}>
          <planeGeometry args={[3.15, 6.8]} />
          <meshBasicMaterial
            map={boxFloorTex}
            transparent
            polygonOffset
            polygonOffsetFactor={-4}
            depthWrite={false}
          />
        </mesh>
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.068, 0]}>
          <ringGeometry args={[2.1, 2.38, 40]} />
          <meshBasicMaterial
            color={isActiveStop ? '#10b981' : '#ef4444'}
            transparent
            opacity={isActiveStop ? 0.92 : 0.65}
            polygonOffset
            polygonOffsetFactor={-4}
            depthWrite={false}
          />
        </mesh>

        {/* Continuous Left Concrete FIA Pit Wall + Debris Catch Fence + 5 Team Command Pods + Entry/Exit Attenuators */}
        <group position={[-3.8, 0, 0]}>
          <mesh position={[0, 0.45, 0]} castShadow receiveShadow>
            <boxGeometry args={[0.55, 0.9, 39.2]} />
            <meshStandardMaterial color="#d1d5db" roughness={0.65} metalness={0.15} />
          </mesh>
          {/* Tapered Yellow/Black FIA Safety Attenuator Nose Cones at Pit Entry & Exit */}
          {[19.95, -19.95].map((nz) => (
            <group key={nz} position={[0, 0.45, nz]}>
              <mesh castShadow>
                <boxGeometry args={[0.56, 0.88, 0.72]} />
                <meshStandardMaterial color="#eab308" roughness={0.45} />
              </mesh>
              <mesh position={[0, 0.16, nz > 0 ? 0.18 : -0.18]}>
                <boxGeometry args={[0.58, 0.18, 0.36]} />
                <meshStandardMaterial color="#0f172a" roughness={0.5} />
              </mesh>
            </group>
          ))}
          {/* Semi-transparent Mesh Catch Fence Panel Above Concrete Wall */}
          <mesh position={[0, 1.85, 0]} rotation={[0, Math.PI / 2, 0]}>
            <planeGeometry args={[39.2, 2.0]} />
            <meshBasicMaterial
              color="#94a3b8"
              transparent
              opacity={0.18}
              side={THREE.DoubleSide}
              depthWrite={false}
            />
          </mesh>
          {/* Vertical Steel Fence Uprights Along Pit Wall */}
          {Array.from({ length: 11 }, (_, fi) => -19 + fi * 3.8).map((fz) => (
            <mesh key={fz} position={[0, 1.8, fz]}>
              <cylinderGeometry args={[0.04, 0.04, 2.2, 6]} />
              <meshStandardMaterial color="#94a3b8" metalness={0.85} roughness={0.28} />
            </mesh>
          ))}
          {/* 5 Individual Team Pit Wall Timing Command Boxes Along the Pit Wall */}
          {standOffsets.map((sz, si) => (
            <group key={sz} position={[0.45, 0.92, sz]}>
              <mesh castShadow>
                <boxGeometry args={[1.05, 1.05, 3.3]} />
                <meshStandardMaterial
                  color={si === 2 ? '#1e293b' : '#334155'}
                  metalness={0.55}
                  roughness={0.35}
                />
              </mesh>
              <mesh position={[0, 1.08, 0]} castShadow>
                <boxGeometry args={[1.35, 0.1, 3.5]} />
                <meshStandardMaterial color="#0f172a" metalness={0.75} roughness={0.3} />
              </mesh>
              <mesh position={[0.54, 0.25, 0]} rotation={[0, Math.PI / 2, 0]}>
                <planeGeometry args={[2.8, 0.65]} />
                <meshBasicMaterial map={pitWallScreenTex} />
              </mesh>
            </group>
          ))}
        </group>

        {/* Continuous Concrete Pit Garage Apron (starts cleanly at x = +2.35m, outside the pit box road!) */}
        <group position={[5.7, 0, 0]}>
          <mesh position={[-0.15, 0.046, 0]} receiveShadow>
            <boxGeometry args={[6.4, 0.06, 39.2]} />
            <meshStandardMaterial color="#cbd5e1" roughness={0.78} metalness={0.1} />
          </mesh>

          {/* Back Continuous Garage Structural Spine (38.8m long) */}
          <mesh position={[2.6, 2.25, 0]} castShadow receiveShadow>
            <boxGeometry args={[0.45, 4.5, 38.8]} />
            <meshStandardMaterial color="#94a3b8" roughness={0.55} metalness={0.3} />
          </mesh>

          {/* 7 Sequentially Numbered Architectural Concrete Garage Modules (GARAGE 09 dead-center at z=0) */}
          {bayOffsets.map((bz, bi) => {
            const isHeroBay = bi === 3;
            return (
              <group key={bz} position={[0, 0, bz]}>
                <mesh position={[1.7, 2.15, 0]} rotation={[0, -Math.PI / 2, 0]}>
                  <planeGeometry args={[4.9, 4.1]} />
                  <meshBasicMaterial map={bayTextures[bi]} />
                </mesh>
                <mesh position={[-2.1, 2.25, -2.5]} castShadow>
                  <boxGeometry args={[0.85, 4.5, 0.42]} />
                  <meshStandardMaterial color="#d1d5db" roughness={0.52} metalness={0.22} />
                </mesh>
                <mesh position={[-2.1, 2.25, 2.5]} castShadow>
                  <boxGeometry args={[0.85, 4.5, 0.42]} />
                  <meshStandardMaterial color="#d1d5db" roughness={0.52} metalness={0.22} />
                </mesh>
                <mesh position={[-0.4, 4.22, 0]}>
                  <boxGeometry args={[2.8, 0.06, 4.2]} />
                  <meshStandardMaterial
                    color="#ffffff"
                    emissive={isHeroBay ? '#fef3c7' : '#e0f2fe'}
                    emissiveIntensity={isNight ? 2.2 : 0.65}
                  />
                </mesh>
              </group>
            );
          })}

          {/* Continuous Crisp Concrete Upper Paddock Floor Roof Deck + Red Racing Lip */}
          <mesh position={[0.1, 4.62, 0]} castShadow>
            <boxGeometry args={[5.9, 0.34, 39.2]} />
            <meshStandardMaterial color="#cbd5e1" roughness={0.5} metalness={0.25} />
          </mesh>
          <mesh position={[-2.86, 4.62, 0]}>
            <boxGeometry args={[0.14, 0.38, 39.22]} />
            <meshStandardMaterial
              color="#dc2626"
              emissive="#dc2626"
              emissiveIntensity={isNight ? 1.4 : 0.3}
            />
          </mesh>

          {/* Upper Level Panoramic Glass Paddock & Telemetry Suite */}
          <mesh position={[0.45, 5.95, 0]} castShadow>
            <boxGeometry args={[4.8, 2.3, 32.0]} />
            <meshStandardMaterial color="#1e293b" metalness={0.45} roughness={0.25} />
          </mesh>
          <mesh position={[-1.98, 5.95, 0]} rotation={[0, -Math.PI / 2, 0]}>
            <planeGeometry args={[31.8, 2.26]} />
            <meshBasicMaterial map={paddockGlassTex} />
          </mesh>
          <mesh position={[0.25, 7.22, 0]} castShadow>
            <boxGeometry args={[5.4, 0.24, 32.6]} />
            <meshStandardMaterial color="#e2e8f0" roughness={0.4} metalness={0.45} />
          </mesh>

          {/* Cantilevered Wheel-Gun Boom Truss + Attached 5-Lamp FIA Pit-Release Bar (zero floating poles) */}
          <group position={[-5.7, 0, 0]}>
            {[-1.85, 1.85].map((bz) => (
              <group key={bz} position={[0, 0, bz]}>
                {/* Horizontal cantilever boom extending cleanly from garage roof fascia (x=+2.85) over pit box (x=-0.75) */}
                <mesh position={[1.05, 4.38, 0]} castShadow>
                  <boxGeometry args={[3.6, 0.16, 0.18]} />
                  <meshStandardMaterial color="#94a3b8" metalness={0.9} roughness={0.2} />
                </mesh>
                {/* Angled steel tension stay connecting boom into garage roof column */}
                <mesh position={[2.35, 4.82, 0]} rotation={[0, 0, 0.45]} castShadow>
                  <cylinderGeometry args={[0.045, 0.045, 1.4, 8]} />
                  <meshStandardMaterial color="#475569" metalness={0.85} roughness={0.25} />
                </mesh>
                {/* Overhead wheel-gun pneumatic drop reel attached flush under cantilever boom */}
                <mesh position={[0.95, 4.02, 0]}>
                  <cylinderGeometry args={[0.05, 0.05, 0.56, 8]} />
                  <meshStandardMaterial color="#0f172a" roughness={0.5} />
                </mesh>
              </group>
            ))}
            {/* Twin vertical signal-bar mounting brackets hanging directly from the forward boom (z=-1.85) */}
            {[-0.65, 0.65].map((sx) => (
              <mesh key={sx} position={[sx, 4.0, -1.85]}>
                <cylinderGeometry args={[0.04, 0.04, 0.68, 8]} />
                <meshStandardMaterial color="#334155" metalness={0.8} roughness={0.3} />
              </mesh>
            ))}
            <mesh position={[0, 3.65, -1.85]} castShadow>
              <boxGeometry args={[2.1, 0.44, 0.22]} />
              <meshStandardMaterial color="#090d16" metalness={0.75} roughness={0.3} />
            </mesh>
            {[-0.72, -0.36, 0, 0.36, 0.72].map((lx) => (
              <mesh key={lx} position={[lx, 3.65, -1.72]}>
                <sphereGeometry args={[0.11, 12, 12]} />
                <meshStandardMaterial
                  color={lampColor}
                  emissive={lampColor}
                  emissiveIntensity={isNight ? 3.5 : 1.5}
                />
              </mesh>
            ))}
          </group>

          {/* Pirelli Tire Compound Racks Flanking Hero Pit Box on Garage Apron */}
          {[-4.3, 4.3].map((tz, ti) => (
            <group key={tz} position={[-2.95, 0.08, tz]}>
              {[0, 0.38, 0.76].map((ty, layerIdx) => (
                <group key={layerIdx} position={[0, ty + 0.18, 0]}>
                  <mesh castShadow>
                    <cylinderGeometry args={[0.38, 0.38, 0.34, 20]} />
                    <meshStandardMaterial color="#18181b" roughness={0.82} />
                  </mesh>
                  <mesh position={[0, 0.175, 0]} rotation={[Math.PI / 2, 0, 0]}>
                    <torusGeometry args={[0.27, 0.035, 8, 20]} />
                    <meshStandardMaterial color={ti === 0 ? '#dc2626' : '#eab308'} />
                  </mesh>
                </group>
              ))}
            </group>
          ))}
        </group>

        {isNight && (
          <pointLight position={[1.2, 4.2, 0]} color="#f8fafc" intensity={42} distance={40} decay={1.5} />
        )}
      </group>
    </group>
  );
};

const TV_STATION_COPY: Record<
  StationId,
  { headline: string; subhead: string; highlights: string[] }
> = {
  about: {
    headline: 'Arth Kadiya',
    subhead: 'AI/ML & Biomedical Engineer uniting engineering rigor and clinical medicine at IIT Jodhpur & AIIMS.',
    highlights: [
      'Masters in MedTech at IITJ & AIIMS',
      'Surgical Robotics Intern @ SS Innovations',
      'Springer 2026 & 24+ Open Repos',
    ],
  },
  research: {
    headline: 'Peer-Reviewed Medical AI',
    subhead: 'Clinical deep learning research spanning MRI brain tumor segmentation and diagnostic vision pipelines.',
    highlights: [
      'Springer Nature 2026 Publication',
      '3D MRI & Histopathology Models',
      'IITJ & AIIMS Clinical Trials',
    ],
  },
  education: {
    headline: 'IIT Jodhpur · AIIMS · MIT',
    subhead: 'Joint postgraduate engineering and clinical medicine built upon a biomedical engineering foundation.',
    highlights: [
      'M.Tech + M.Sc MedTech (2025–2027)',
      'B.Tech Biomedical at MIT Manipal',
      'Biosignals, Imaging & Embedded',
    ],
  },
  experience: {
    headline: 'Surgical Robotics R&D',
    subhead: 'Endoscopic computer vision, camera calibration, and perception pipelines built at SS Innovations.',
    highlights: [
      'SS Innovations Vision Engineering',
      'Multi-Camera OR Spatial Calibration',
      'Real-Time Robotic Tool Tracking',
    ],
  },
  projects: {
    headline: 'Built Systems & Open Source',
    subhead: '24+ production and research builds across medical imaging, visual assistive devices, and full-stack ML.',
    highlights: [
      'Magfy Assistive Magnification Aid',
      'Deep Diagnostic Vision Pipelines',
      'Interactive 3D CAD & WebGL Systems',
    ],
  },
  contact: {
    headline: 'Race Control · Direct Line',
    subhead: 'Open for clinical ML engineering roles, medical robotics research, and applied AI collaborations.',
    highlights: [
      'arthpk09@gmail.com Direct Dispatch',
      'GitHub & LinkedIn Connected',
      'Send Form for P1 Lap Celebration',
    ],
  },
  pitstop: {
    headline: 'Classic Website Pit Stop',
    subhead: 'Box Box! Switch cleanly into the classic Neo-Brutalist portfolio, then exit back to track.',
    highlights: [
      'Full Classic Bento & Section View',
      'Interactive Biosignal DSP & CAD Hero',
      'Exit Launches F1 Car From Pit Box',
    ],
  },
};

/**
 * Clean 3D Trackside Billboard Monolith parked WELL OUTSIDE the left guardrail (-7.2m).
 * Renders crisp 1024x640 F1 Broadcast telemetry art synced with each station stop.
 */
const StationTVBillboard: React.FC<{
  spec: StationSpec;
  position: THREE.Vector3;
  terrainY: number;
  rotationY: number;
  isNight: boolean;
  isActiveStop: boolean;
  extraHeight?: number;
}> = ({ spec, position, terrainY, rotationY, isNight, isActiveStop, extraHeight = 0 }) => {
  const copy = TV_STATION_COPY[spec.id];
  const previewTex = useMemo(
    () =>
      createF1BroadcastScreenTexture({
        code: spec.code,
        tag: spec.shortLabel,
        headline: copy.headline,
        subhead: copy.subhead,
        highlights: copy.highlights,
        accentHex: spec.accentHex,
        isActiveStop,
      }),
    [spec, copy, isActiveStop]
  );

  useEffect(() => () => previewTex.dispose(), [previewTex]);

  const poleHeight = 2.4 + extraHeight;
  const poleCenterY = poleHeight * 0.5 + 0.1;
  const boardCenterY = 2.65 + extraHeight;

  return (
    <group position={[position.x, terrainY, position.z]} rotation={[0, rotationY + 0.38, 0]}>
      <mesh position={[0, -0.25, 0]} castShadow receiveShadow>
        <boxGeometry args={[3.4, 0.9, 1.3]} />
        <meshStandardMaterial color="#18181b" metalness={0.85} roughness={0.28} />
      </mesh>
      <mesh position={[0, 0.24, 0.56]}>
        <boxGeometry args={[3.1, 0.05, 0.06]} />
        <meshStandardMaterial
          color={spec.accentHex}
          emissive={spec.accentHex}
          emissiveIntensity={isActiveStop ? 2.8 : 1.0}
        />
      </mesh>

      {[-1.3, 1.3].map((sx, i) => (
        <mesh key={i} position={[sx, poleCenterY, -0.05]} castShadow>
          <cylinderGeometry args={[0.11, 0.14, poleHeight, 12]} />
          <meshStandardMaterial color="#334155" metalness={0.88} roughness={0.22} />
        </mesh>
      ))}

      <mesh position={[0, boardCenterY, 0]} castShadow receiveShadow>
        <boxGeometry args={[4.9, 3.15, 0.2]} />
        <meshPhysicalMaterial color="#18181b" metalness={0.9} roughness={0.18} clearcoat={0.6} />
      </mesh>

      <mesh position={[0, boardCenterY + 1.61, 0.05]}>
        <boxGeometry args={[4.6, 0.05, 0.08]} />
        <meshStandardMaterial
          color={spec.accentHex}
          emissive={spec.accentHex}
          emissiveIntensity={isNight ? 2.5 : 1.2}
        />
      </mesh>

      <mesh position={[0, boardCenterY, 0.11]}>
        <planeGeometry args={[4.62, 2.86]} />
        <meshBasicMaterial map={previewTex} />
      </mesh>

      {isNight && (
        <pointLight
          position={[0, boardCenterY + 0.05, 1.8]}
          color={spec.accentHex}
          intensity={isActiveStop ? 12 : 5}
          distance={14}
          decay={2}
        />
      )}
    </group>
  );
};

export const WorldLandmarks: React.FC<WorldLandmarksProps> = React.memo(({
  curve,
  pitCurve: pitCurveProp,
  isNight,
  wetRoad = false,
  activeStationId,
  loadSceneryProps = true,
}) => {
  const profile = useMemo(() => getDeviceProfile(), []);
  const pitCurve = useMemo(
    () => pitCurveProp ?? createPitLaneCurve(curve),
    [pitCurveProp, curve]
  );
  const roadBundle = useMemo(
    () =>
      buildJourneyRoadGeometries(curve, pitCurve, {
        roadSegments: profile.roadSegments,
        terrainGridSegs: profile.terrainGridSegs,
      }),
    [curve, pitCurve, profile.roadSegments, profile.terrainGridSegs]
  );
  const sampleTerrain = useMemo(
    () => buildTerrainSampler(curve, pitCurve),
    [curve, pitCurve]
  );
  // Built ONCE so toggling Day <-> Night swaps ZERO textures or meshes (0ms toggle!)
  const highwayMaps = useMemo(
    () => createHighwayAsphaltTexture(true, profile.textureSize, profile.textureAnisotropy),
    [profile.textureSize, profile.textureAnisotropy]
  );
  const kerbTex = useMemo(
    () => createFiaKerbTexture(false, profile.textureAnisotropy),
    [profile.textureAnisotropy]
  );
  const terrainMaps = useMemo(
    () => createTerrainMaps(false, profile.textureSize, profile.textureAnisotropy),
    [profile.textureSize, profile.textureAnisotropy]
  );
  const startGridTex = useMemo(() => createStartFinishGridTexture(), []);
  const gantrySignTex = useMemo(() => createGantrySignTexture(), []);
  const brakeBoardTextures = useMemo(
    () => [createBrakeBoardTexture(150), createBrakeBoardTexture(100), createBrakeBoardTexture(50)],
    []
  );

  const stationTransforms = useMemo(() => {
    const up = new THREE.Vector3(0, 1, 0);
    return STATIONS.map((s) => {
      const pos = curve.getPointAt(s.u);
      const tan = curve.getTangentAt(s.u);
      const right = new THREE.Vector3().crossVectors(tan, up).normalize();
      const yaw = Math.atan2(-tan.x, -tan.z);

      const bannerU = (s.u + 0.011) % 1;
      const bannerPos = curve.getPointAt(bannerU);
      const bannerTan = curve.getTangentAt(bannerU);
      const bannerYaw = Math.atan2(-bannerTan.x, -bannerTan.z);

      const sidePos = pos.clone().addScaledVector(right, s.shoulderSide);
      const sideTerrainY = sampleTerrain(sidePos.x, sidePos.z).height;

      // Placed at -7.4m left of road — well CLEAR of the -4.35m guardrail so nothing goes "into the grill"!
      const tvPos = pos.clone().addScaledVector(right, -7.4).addScaledVector(tan, 3.2);
      const tvTerrainY = sampleTerrain(tvPos.x, tvPos.z).height;

      return { spec: s, pos, bannerPos, bannerYaw, yaw, sidePos, sideTerrainY, tvPos, tvTerrainY };
    });
  }, [curve, sampleTerrain]);

  const stationTextures = useMemo(
    () =>
      STATIONS.map((s) =>
        createGroundTopicTexture(s.shortLabel, `STATION ${s.code}`, s.accentHex, true)
      ),
    []
  );

  // Scenery keeping generous clearance (> 10.5m) away from EVERY station TV, monument, and gantry!
  const circuitScenery = useMemo(() => {
    const lamps: { x: number; y: number; z: number; rotY: number; hasLight: boolean }[] = [];
    const barrierPosts: { x: number; y: number; z: number; yaw: number }[] = [];
    const trees: { x: number; y: number; z: number; rotY: number; url: string; size: number }[] = [];
    const brakeBoards: { x: number; y: number; z: number; yaw: number; texIdx: number }[] = [];

    const up = new THREE.Vector3(0, 1, 0);
    const pt = new THREE.Vector3();
    const tan = new THREE.Vector3();
    const right = new THREE.Vector3();

    const isNearStation = (wx: number, wz: number, minClearance: number) =>
      stationTransforms.some((st) => {
        const dPos = Math.hypot(wx - st.pos.x, wz - st.pos.z);
        const dTv = Math.hypot(wx - st.tvPos.x, wz - st.tvPos.z);
        const dSide = Math.hypot(wx - st.sidePos.x, wz - st.sidePos.z);
        return dPos < minClearance || dTv < minClearance || dSide < minClearance;
      });

    const treeModels = [
      { url: '/models/palm_1.glb', size: 6.4 },
      { url: '/models/pine_1.glb', size: 6.2 },
      { url: '/models/palm_1.glb', size: 5.5 },
      { url: '/models/pine_1.glb', size: 6.8 },
    ];

    const stepCount = profile.scenerySteps;
    for (let i = 0; i < stepCount; i++) {
      const u = i / stepCount;
      curve.getPointAt(u, pt);
      curve.getTangentAt(u, tan);
      right.crossVectors(tan, up).normalize();
      const yaw = Math.atan2(-tan.x, -tan.z);

      const inPitForkGap = u >= PIT_ENTRY_U - 0.01 && u <= PIT_EXIT_U + 0.01;
      if (!inPitForkGap) {
        barrierPosts.push({ x: pt.x + right.x * 4.35, y: pt.y, z: pt.z + right.z * 4.35, yaw });
      }
      barrierPosts.push({ x: pt.x - right.x * 4.35, y: pt.y, z: pt.z - right.z * 4.35, yaw });

      if (i % 2 === 0) {
        const side = inPitForkGap ? -1 : i % 4 === 0 ? 1 : -1;
        const lx = pt.x + right.x * side * 4.85;
        const lz = pt.z + right.z * side * 4.85;
        if (!isNearStation(lx, lz, 8.5)) {
          lamps.push({
            x: lx,
            y: pt.y - 0.08,
            z: lz,
            // Lamp head extends along local +Z, so rotate -90 deg on right side and +90 deg on left side to point INWARD over the track
            rotY: yaw + (side > 0 ? -Math.PI / 2 : Math.PI / 2),
            hasLight: lamps.length % 4 === 0,
          });
        }
      }

      const dist = 14.5 + (i % 5) * 4.5;
      const sideSign = inPitForkGap ? -1 : i % 2 === 0 ? 1 : -1;
      const tx = pt.x + right.x * sideSign * dist;
      const tz = pt.z + right.z * sideSign * dist;
      const tInfo = sampleTerrain(tx, tz);
      if (tInfo.roadDist > 12.5 && !isNearStation(tx, tz, 9.5)) {
        const tm = treeModels[i % treeModels.length];
        trees.push({
          x: tx,
          y: tInfo.height - 0.2,
          z: tz,
          rotY: (i * 1.73) % (Math.PI * 2),
          url: tm.url,
          size: tm.size,
        });
      }
    }

    // Authentic F1 Braking Countdown Boards (150m / 100m / 50m) upstream of major braking zones (kept clear of pit fork)
    [0.065, 0.305, 0.485, 0.645].forEach((zoneStartU) => {
      [0, 1, 2].forEach((stepIdx) => {
        const bu = (zoneStartU + stepIdx * 0.02) % 1;
        if (bu >= PIT_ENTRY_U - 0.015 && bu <= PIT_EXIT_U + 0.015) return;
        curve.getPointAt(bu, pt);
        curve.getTangentAt(bu, tan);
        right.crossVectors(tan, up).normalize();
        const yaw = Math.atan2(-tan.x, -tan.z);
        const bx = pt.x + right.x * 5.05;
        const bz = pt.z + right.z * 5.05;
        if (!isNearStation(bx, bz, 7.2)) {
          brakeBoards.push({
            x: bx,
            y: pt.y,
            z: bz,
            yaw,
            texIdx: stepIdx,
          });
        }
      });
    });

    return { lamps, barrierPosts, trees, brakeBoards };
  }, [curve, sampleTerrain, stationTransforms, profile.scenerySteps]);

  const gantries = useMemo(() => {
    return [0.002, 0.455].map((u) => {
      const pos = curve.getPointAt(u);
      const tan = curve.getTangentAt(u);
      const yaw = Math.atan2(-tan.x, -tan.z);
      return { pos, yaw };
    });
  }, [curve]);

  const pitTvTransform = useMemo(() => {
    const pitPos = pitCurve.getPointAt(PIT_BOX_T);
    const pitTan = pitCurve.getTangentAt(PIT_BOX_T);
    const pitYaw = Math.atan2(-pitTan.x, -pitTan.z);
    const pitRight = new THREE.Vector3().crossVectors(pitTan, new THREE.Vector3(0, 1, 0)).normalize();
    const pitTvPos = pitPos.clone().addScaledVector(pitRight, -6.0).addScaledVector(pitTan, 4.4);
    return { pitTvPos, terrainY: pitPos.y, pitYaw };
  }, [pitCurve]);

  const barriersInstancedRef = useRef<THREE.InstancedMesh>(null);
  useEffect(() => {
    const mesh = barriersInstancedRef.current;
    if (!mesh) return;
    const dummy = new THREE.Object3D();
    circuitScenery.barrierPosts.forEach((bp, i) => {
      dummy.position.set(bp.x, bp.y + 0.3, bp.z);
      dummy.rotation.set(0, bp.yaw, 0);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
  }, [circuitScenery.barrierPosts]);

  useEffect(() => {
    return () => {
      roadBundle.asphaltGeo.dispose();
      roadBundle.shoulderGeo.dispose();
      roadBundle.kerbLeftGeo.dispose();
      roadBundle.kerbRightGeo.dispose();
      roadBundle.barrierLeftGeo.dispose();
      roadBundle.barrierRightGeo.dispose();
      roadBundle.pitAsphaltGeo.dispose();
      roadBundle.pitBlendLineGeo.dispose();
      roadBundle.pitWallGeo.dispose();
      roadBundle.terrainGeo.dispose();
    };
  }, [roadBundle]);

  useEffect(() => {
    return () => {
      highwayMaps.map.dispose();
      highwayMaps.bumpMap.dispose();
      kerbTex.dispose();
      terrainMaps.map.dispose();
      terrainMaps.bumpMap.dispose();
      startGridTex.dispose();
      gantrySignTex.dispose();
      brakeBoardTextures.forEach((t) => t.dispose());
    };
  }, [highwayMaps, kerbTex, terrainMaps, startGridTex, gantrySignTex, brakeBoardTextures]);

  useEffect(() => {
    return () => {
      stationTextures.forEach((tex) => tex.dispose());
    };
  }, [stationTextures]);

  return (
    <>
      <mesh geometry={roadBundle.terrainGeo} receiveShadow>
        <meshStandardMaterial
          vertexColors
          map={terrainMaps.map}
          bumpMap={terrainMaps.bumpMap}
          bumpScale={0.12}
          roughness={0.96}
          metalness={0}
          envMapIntensity={isNight ? 0.12 : 0.85}
        />
      </mesh>

      <mesh geometry={roadBundle.shoulderGeo} receiveShadow>
        <meshStandardMaterial
          color={isNight ? '#161e2b' : '#64748b'}
          roughness={0.88}
          envMapIntensity={isNight ? 0.2 : 0.75}
        />
      </mesh>

      <mesh geometry={roadBundle.kerbLeftGeo} receiveShadow>
        <meshStandardMaterial map={kerbTex} roughness={0.62} envMapIntensity={isNight ? 0.35 : 0.85} />
      </mesh>
      <mesh geometry={roadBundle.kerbRightGeo} receiveShadow>
        <meshStandardMaterial map={kerbTex} roughness={0.62} envMapIntensity={isNight ? 0.35 : 0.85} />
      </mesh>

      <mesh geometry={roadBundle.asphaltGeo} receiveShadow>
        <meshStandardMaterial
          map={highwayMaps.map}
          bumpMap={highwayMaps.bumpMap}
          bumpScale={0.03}
          roughness={wetRoad ? 0.14 : isNight ? 0.25 : 0.44}
          metalness={wetRoad ? 0.42 : isNight ? 0.24 : 0.08}
          envMapIntensity={wetRoad ? (isNight ? 0.65 : 1.05) : isNight ? 0.32 : 0.9}
        />
      </mesh>

      <mesh geometry={roadBundle.barrierLeftGeo} castShadow receiveShadow>
        <meshStandardMaterial color="#cbd5e1" metalness={0.85} roughness={0.28} />
      </mesh>
      <mesh geometry={roadBundle.barrierRightGeo} castShadow receiveShadow>
        <meshStandardMaterial color="#cbd5e1" metalness={0.85} roughness={0.28} />
      </mesh>
      <mesh geometry={roadBundle.pitAsphaltGeo} receiveShadow>
        <meshStandardMaterial
          map={highwayMaps.map}
          bumpMap={highwayMaps.bumpMap}
          bumpScale={0.03}
          roughness={wetRoad ? 0.14 : isNight ? 0.25 : 0.46}
          metalness={wetRoad ? 0.42 : isNight ? 0.22 : 0.08}
          envMapIntensity={wetRoad ? (isNight ? 0.65 : 1.05) : isNight ? 0.32 : 0.9}
        />
      </mesh>
      <mesh geometry={roadBundle.pitBlendLineGeo}>
        <meshBasicMaterial color="#facc15" />
      </mesh>
      <PitLaneComplex3D
        pitCurve={pitCurve}
        isNight={isNight}
        isActiveStop={activeStationId === 'pitstop'}
      />
      <StationTVBillboard
        spec={PIT_STOP_SPEC}
        position={pitTvTransform.pitTvPos}
        terrainY={pitTvTransform.terrainY}
        rotationY={pitTvTransform.pitYaw}
        isNight={isNight}
        isActiveStop={activeStationId === 'pitstop'}
        extraHeight={1.45}
      />
      <instancedMesh
        ref={barriersInstancedRef}
        args={[undefined, undefined, circuitScenery.barrierPosts.length]}
        castShadow
      >
        <boxGeometry args={[0.08, 0.6, 0.1]} />
        <meshStandardMaterial color="#64748b" metalness={0.82} roughness={0.32} />
      </instancedMesh>

      {loadSceneryProps && (
        <ModelErrorBoundary fallback={null}>
          <Suspense fallback={null}>
            {circuitScenery.trees.map((t, i) => (
              <group key={`rtree-${i}`} position={[t.x, t.y, t.z]}>
                <NormalizedGLBProp url={t.url} targetMaxDim={t.size} rotationY={t.rotY} />
              </group>
            ))}
            {circuitScenery.lamps.map((lamp, idx) => (
              <TracksideFloodLamp
                key={`glamp-${idx}`}
                x={lamp.x}
                y={lamp.y}
                z={lamp.z}
                rotY={lamp.rotY}
                isNight={isNight}
                hasLight={lamp.hasLight}
              />
            ))}
          </Suspense>
        </ModelErrorBoundary>
      )}

      {/* Authentic FIA Distance Braking Boards (150m / 100m / 50m) */}
      {circuitScenery.brakeBoards.map((bb, bi) => (
        <group key={`bb-${bi}`} position={[bb.x, bb.y, bb.z]} rotation={[0, bb.yaw - 0.12, 0]}>
          {[-0.36, 0.36].map((px, pi) => (
            <mesh key={pi} position={[px, 0.55, 0]} castShadow>
              <cylinderGeometry args={[0.04, 0.04, 1.15, 8]} />
              <meshStandardMaterial color="#475569" metalness={0.85} roughness={0.3} />
            </mesh>
          ))}
          <mesh position={[0, 1.25, 0]} castShadow>
            <boxGeometry args={[1.1, 0.82, 0.08]} />
            <meshStandardMaterial color="#0f172a" roughness={0.35} metalness={0.5} />
          </mesh>
          <mesh position={[0, 1.25, 0.045]}>
            <planeGeometry args={[1.02, 0.76]} />
            <meshBasicMaterial map={brakeBoardTextures[bb.texIdx]} />
          </mesh>
        </group>
      ))}

      {gantries.map((g, gi) => (
        <group key={`gantry-${gi}`} position={[g.pos.x, g.pos.y, g.pos.z]} rotation={[0, g.yaw, 0]}>
          {gi === 0 && (
            <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.055, 0]}>
              <planeGeometry args={[7.4, 2.7]} />
              <meshBasicMaterial
                map={startGridTex}
                polygonOffset
                polygonOffsetFactor={-4}
                depthWrite={false}
              />
            </mesh>
          )}
          {[-4.35, 4.35].map((gx, pi) => (
            <mesh key={pi} position={[gx, 2.65, 0]} castShadow>
              <cylinderGeometry args={[0.16, 0.24, 5.3, 12]} />
              <meshStandardMaterial color="#1e293b" metalness={0.88} roughness={0.22} />
            </mesh>
          ))}
          {/* Lower starting-light truss beam */}
          <mesh position={[0, 3.82, 0]} castShadow>
            <boxGeometry args={[9.0, 0.32, 0.38]} />
            <meshStandardMaterial color="#0f172a" metalness={0.86} roughness={0.26} />
          </mesh>
          {/* Architectural ARTH KADIYA Overhead Signboard Bridge (front & rear faces) */}
          <mesh position={[0, 4.72, 0]} castShadow>
            <boxGeometry args={[8.55, 1.38, 0.34]} />
            <meshStandardMaterial color="#0f172a" metalness={0.88} roughness={0.22} />
          </mesh>
          <mesh position={[0, 4.72, 0.175]}>
            <planeGeometry args={[8.35, 1.28]} />
            <meshBasicMaterial map={gantrySignTex} />
          </mesh>
          <mesh position={[0, 4.72, -0.175]} rotation={[0, Math.PI, 0]}>
            <planeGeometry args={[8.35, 1.28]} />
            <meshBasicMaterial map={gantrySignTex} />
          </mesh>
          {[-1.6, -0.8, 0, 0.8, 1.6].map((lx, li) => (
            <mesh key={li} position={[lx, 3.65, 0.21]}>
              <sphereGeometry args={[0.11, 10, 10]} />
              <meshStandardMaterial
                color={gi === 0 ? '#10b981' : '#3b82f6'}
                emissive={gi === 0 ? '#10b981' : '#3b82f6'}
                emissiveIntensity={isNight ? 3.5 : 1.4}
              />
            </mesh>
          ))}
          {isNight && (
            <pointLight position={[0, 4.4, 0]} color="#e0f2fe" intensity={22} distance={28} decay={1.7} />
          )}
        </group>
      ))}

      {stationTransforms.map((st, idx) => {
        const isArch = st.spec.id === 'education';
        const lookAtAngle = st.yaw + (st.spec.shoulderSide > 0 ? Math.PI * 0.15 : -Math.PI * 0.15);
        return (
          <group key={st.spec.id}>
            <group position={[st.pos.x, st.pos.y + 0.06, st.pos.z]} rotation={[0, st.yaw, 0]}>
              <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, -2.5]}>
                <planeGeometry args={[2.3, 0.14]} />
                <meshBasicMaterial color={st.spec.accentHex} transparent opacity={0.88} />
              </mesh>
            </group>

            <group
              position={[st.bannerPos.x, st.bannerPos.y + 0.06, st.bannerPos.z]}
              rotation={[0, st.bannerYaw, 0]}
            >
              <mesh rotation={[-Math.PI / 2, 0, 0]}>
                <planeGeometry args={[5.4, 2.1]} />
                <meshBasicMaterial
                  map={stationTextures[idx]}
                  transparent
                  polygonOffset
                  polygonOffsetFactor={-6}
                  depthWrite={false}
                />
              </mesh>
            </group>

            {/* Right-Side / Over-Road 3D Exhibit Monument safely normalized by maxDim */}
            <group
              position={
                isArch
                  ? [st.bannerPos.x, st.bannerPos.y, st.bannerPos.z]
                  : [st.sidePos.x, st.sideTerrainY, st.sidePos.z]
              }
              rotation={[0, isArch ? st.bannerYaw : lookAtAngle, 0]}
            >
              {st.spec.id === 'about' && <AboutOpticalExhibit isNight={isNight} />}

              {st.spec.id === 'research' && (
                <StationPlinth accentHex="#10b981" isNight={isNight}>
                  <ModelErrorBoundary fallback={null}>
                    <Suspense fallback={null}>
                      <NormalizedGLBProp
                        url="/models/research_pc.glb"
                        targetMaxDim={3.2}
                        spinSpeed={0.35}
                      />
                    </Suspense>
                  </ModelErrorBoundary>
                </StationPlinth>
              )}

              {st.spec.id === 'education' && (
                <group>
                  <EducationOverRoadArch isNight={isNight} />
                  <group position={[7.4, st.sideTerrainY - st.bannerPos.y, 0]}>
                    <StationPlinth radius={2.0} accentHex="#eab308" isNight={isNight}>
                      <ModelErrorBoundary fallback={null}>
                        <Suspense fallback={null}>
                          <NormalizedGLBProp
                            url="/models/book_open.glb"
                            targetMaxDim={2.1}
                            spinSpeed={0.5}
                          />
                        </Suspense>
                      </ModelErrorBoundary>
                    </StationPlinth>
                  </group>
                </group>
              )}

              {st.spec.id === 'experience' && <SurgicalRoboticsExhibit isNight={isNight} />}

              {st.spec.id === 'projects' && (
                <StationPlinth accentHex="#6366f1" isNight={isNight}>
                  <ModelErrorBoundary fallback={null}>
                    <Suspense fallback={null}>
                      <NormalizedGLBProp
                        url="/models/projects_pc.glb"
                        targetMaxDim={3.2}
                        spinSpeed={0.35}
                      />
                    </Suspense>
                  </ModelErrorBoundary>
                </StationPlinth>
              )}

              {st.spec.id === 'contact' && (
                <StationPlinth radius={2.6} accentHex="#3b82f6" isNight={isNight}>
                  <ModelErrorBoundary fallback={null}>
                    <Suspense fallback={null}>
                      <group position={[-0.75, 0, 0]}>
                        <NormalizedGLBProp
                          url="/models/antenna.glb"
                          targetMaxDim={4.2}
                        />
                      </group>
                      <group position={[0.9, 0, 0]}>
                        <NormalizedGLBProp
                          url="/models/radar.glb"
                          targetMaxDim={2.6}
                          spinSpeed={0.65}
                        />
                      </group>
                    </Suspense>
                  </ModelErrorBoundary>
                </StationPlinth>
              )}
            </group>

            <StationTVBillboard
              spec={st.spec}
              position={st.tvPos}
              terrainY={st.tvTerrainY}
              rotationY={st.yaw}
              isNight={isNight}
              isActiveStop={activeStationId === st.spec.id}
            />
          </group>
        );
      })}
    </>
  );
});
