import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { createTubeCurveGeometry } from './sculptedGeometries';

interface VictoryCelebration3DProps {
  active: boolean;
  carPosition: THREE.Vector3;
  carYaw: number;
}

interface ConfettiPiece {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  rx: number;
  ry: number;
  vr: number;
  color: THREE.Color;
}

const CONFETTI_COUNT = 180;
const PALETTE = ['#facc15', '#ef4444', '#ffffff', '#10b981', '#38bdf8', '#f97316'];
const scratchObj = new THREE.Object3D();

/**
 * 3D Formula 1 Podium Celebration: sculpted Golden Championship Trophy,
 * dual roadside confetti & champagne cannons, and triumphant spotlight beams around the F1 car.
 */
export const VictoryCelebration3D: React.FC<VictoryCelebration3DProps> = React.memo(({
  active,
  carPosition,
  carYaw,
}) => {
  const trophyRef = useRef<THREE.Group>(null);
  const confettiRef = useRef<THREE.InstancedMesh>(null);
  const clockRef = useRef(0);

  const cupGeo = useMemo(() => {
    const pts = [
      new THREE.Vector2(0.01, 0.0),
      new THREE.Vector2(0.32, 0.0),
      new THREE.Vector2(0.28, 0.14),
      new THREE.Vector2(0.11, 0.25),
      new THREE.Vector2(0.12, 0.58),
      new THREE.Vector2(0.42, 0.88),
      new THREE.Vector2(0.52, 1.38),
      new THREE.Vector2(0.47, 1.4),
      new THREE.Vector2(0.37, 0.92),
    ];
    return new THREE.LatheGeometry(pts, 28);
  }, []);

  const leftHandleGeo = useMemo(
    () =>
      createTubeCurveGeometry(
        [
          [-0.42, 1.28, 0],
          [-0.68, 1.24, 0],
          [-0.65, 0.9, 0],
          [-0.36, 0.78, 0],
        ],
        0.045,
        16,
        8
      ),
    []
  );

  const rightHandleGeo = useMemo(
    () =>
      createTubeCurveGeometry(
        [
          [0.42, 1.28, 0],
          [0.68, 1.24, 0],
          [0.65, 0.9, 0],
          [0.36, 0.78, 0],
        ],
        0.045,
        16,
        8
      ),
    []
  );

  useEffect(() => {
    return () => {
      cupGeo.dispose();
      leftHandleGeo.dispose();
      rightHandleGeo.dispose();
    };
  }, [cupGeo, leftHandleGeo, rightHandleGeo]);

  const pieces = useMemo<ConfettiPiece[]>(() => {
    return Array.from({ length: CONFETTI_COUNT }, (_, i) => ({
      x: 0,
      y: -50,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      rx: i * 0.4,
      ry: i * 0.7,
      vr: 3 + (i % 5) * 1.6,
      color: new THREE.Color(PALETTE[i % PALETTE.length]),
    }));
  }, []);

  // Re-launch dual cannons whenever active turns true
  useEffect(() => {
    if (!active) return;
    clockRef.current = 0;
    const mesh = confettiRef.current;

    pieces.forEach((p, idx) => {
      const side = idx % 2 === 0 ? -1 : 1;
      const spread = ((idx % 17) - 8) * 0.12;
      p.x = side * 2.3 + spread * 0.4;
      p.y = 0.35 + (idx % 5) * 0.1;
      p.z = -1.6 + ((idx % 9) - 4) * 0.25;
      p.vx = -side * (1.2 + Math.random() * 2.6) + (Math.random() - 0.5) * 2.4;
      p.vy = 6.5 + Math.random() * 6.5;
      p.vz = -1.2 + (Math.random() - 0.5) * 2.4;
      if (mesh) mesh.setColorAt(idx, p.color);
    });
    if (mesh?.instanceColor) mesh.instanceColor.needsUpdate = true;
  }, [active, pieces]);

  useFrame((_, rawDelta) => {
    if (!active) return;
    const dt = Math.min(rawDelta, 0.05);
    clockRef.current += dt;

    if (trophyRef.current) {
      trophyRef.current.rotation.y += dt * 1.1;
      trophyRef.current.position.y = 0.68 + Math.sin(clockRef.current * 2.5) * 0.08;
    }

    const mesh = confettiRef.current;
    if (!mesh) return;

    for (let i = 0; i < CONFETTI_COUNT; i++) {
      const p = pieces[i];
      p.vy -= 5.8 * dt;
      p.vx *= Math.exp(-1.1 * dt);
      p.vz *= Math.exp(-1.1 * dt);
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      p.rx += p.vr * dt;
      p.ry += p.vr * 0.8 * dt;

      // Keep confetti forward of chase camera so strips never slice across the lens
      if (p.z > 2.0) {
        p.z = 2.0;
        p.vz = -Math.abs(p.vz);
      }

      // Fountain continuously for the first 5 seconds so it stays lively
      if (p.y < -0.2 && clockRef.current < 5.5) {
        const side = i % 2 === 0 ? -1 : 1;
        p.x = side * 2.4;
        p.y = 0.25;
        p.z = -1.6 + (Math.random() - 0.5) * 1.8;
        p.vx = -side * (1.0 + Math.random() * 2.4) + (Math.random() - 0.5) * 2.0;
        p.vy = 6.2 + Math.random() * 5.8;
        p.vz = -1.0 + (Math.random() - 0.5) * 2.2;
      }

      scratchObj.position.set(p.x, Math.max(-5, p.y), p.z);
      scratchObj.rotation.set(p.rx, p.ry, 0);
      scratchObj.scale.set(1, 0.2, 0.65);
      scratchObj.updateMatrix();
      mesh.setMatrixAt(i, scratchObj.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  });

  if (!active) return null;

  return (
    <group position={[carPosition.x, carPosition.y, carPosition.z]} rotation={[0, carYaw, 0]}>
      {/* P1 Illuminated Checkered Podium Stage slightly ahead & left of F1 car */}
      <group position={[-1.9, 0.05, -2.1]}>
        <mesh position={[0, 0.22, 0]} castShadow receiveShadow>
          <cylinderGeometry args={[0.92, 1.05, 0.44, 24]} />
          <meshStandardMaterial color="#0f172a" metalness={0.85} roughness={0.24} />
        </mesh>
        <mesh position={[0, 0.46, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[0.72, 0.88, 32]} />
          <meshStandardMaterial
            color="#facc15"
            emissive="#facc15"
            emissiveIntensity={1.45}
            metalness={0.85}
            roughness={0.22}
          />
        </mesh>

        {/* Sculpted Golden Grand Prix Championship Trophy */}
        <group ref={trophyRef} position={[0, 0.68, 0]} scale={[1.15, 1.15, 1.15]}>
          <mesh geometry={cupGeo} castShadow>
            <meshPhysicalMaterial
              color="#fbbf24"
              metalness={0.95}
              roughness={0.14}
              clearcoat={0.85}
              emissive="#f59e0b"
              emissiveIntensity={0.28}
            />
          </mesh>
          <mesh geometry={leftHandleGeo} castShadow>
            <meshPhysicalMaterial color="#fbbf24" metalness={0.95} roughness={0.14} clearcoat={0.8} />
          </mesh>
          <mesh geometry={rightHandleGeo} castShadow>
            <meshPhysicalMaterial color="#fbbf24" metalness={0.95} roughness={0.14} clearcoat={0.8} />
          </mesh>
        </group>

        <pointLight position={[0, 3.0, 0]} color="#fde047" intensity={18} distance={14} decay={2} />
      </group>

      {/* Dual Confetti & Champagne Sparkle Cannons */}
      <instancedMesh ref={confettiRef} args={[undefined, undefined, CONFETTI_COUNT]}>
        <boxGeometry args={[0.14, 0.14, 0.14]} />
        <meshStandardMaterial roughness={0.35} metalness={0.5} />
      </instancedMesh>
    </group>
  );
});
