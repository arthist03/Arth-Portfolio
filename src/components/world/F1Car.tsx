import React, { Component, Suspense, useEffect, useMemo } from 'react';
import { useGLTF } from '@react-three/drei';
import * as THREE from 'three';
import { getDeviceProfile } from '../../utils/deviceTier';

export const WHEEL_RADIUS = 0.33;

interface F1CarProps {
  carGroupRef: React.RefObject<THREE.Group>;
  bodyChassisRef: React.RefObject<THREE.Group>;
  flKnuckleRef: React.RefObject<THREE.Group>;
  frKnuckleRef: React.RefObject<THREE.Group>;
  wheelSpinRefs: React.MutableRefObject<(THREE.Group | null)[]>;
  isBraking: boolean;
  isNight: boolean;
  lightweightCar?: boolean;
}

class GLBErrorBoundary extends Component<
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
 * Fallback procedural F1 car shown during GLB streaming or on error (Rosso Corsa livery).
 */
const FallbackF1Body: React.FC<{
  isBraking: boolean;
  isNight: boolean;
  flKnuckleRef: React.RefObject<THREE.Group>;
  frKnuckleRef: React.RefObject<THREE.Group>;
  wheelSpinRefs: React.MutableRefObject<(THREE.Group | null)[]>;
}> = ({ isBraking, isNight, flKnuckleRef, frKnuckleRef, wheelSpinRefs }) => (
  <group position={[0, 0.14, 0]}>
    <mesh position={[0, 0.24, -0.4]} castShadow receiveShadow>
      <boxGeometry args={[0.58, 0.28, 3.6]} />
      <meshPhysicalMaterial color="#dc2626" roughness={0.18} metalness={0.2} clearcoat={0.95} />
    </mesh>
    <mesh position={[0, 0.1, -2.3]} castShadow>
      <boxGeometry args={[1.65, 0.06, 0.45]} />
      <meshStandardMaterial color="#18181b" roughness={0.3} metalness={0.5} />
    </mesh>
    <mesh position={[0, 0.65, 1.5]} castShadow>
      <boxGeometry args={[1.05, 0.06, 0.35]} />
      <meshStandardMaterial color="#18181b" roughness={0.3} metalness={0.5} />
    </mesh>
    {/* Front-Left Steerable Wheel */}
    <group ref={flKnuckleRef} position={[-0.78, 0.2, -1.55]}>
      <group
        ref={(el) => {
          wheelSpinRefs.current[0] = el;
        }}
      >
        <mesh rotation={[0, 0, Math.PI / 2]} castShadow>
          <cylinderGeometry args={[WHEEL_RADIUS, WHEEL_RADIUS, 0.32, 18]} />
          <meshStandardMaterial color="#171717" roughness={0.65} metalness={0.15} />
        </mesh>
      </group>
    </group>
    {/* Front-Right Steerable Wheel */}
    <group ref={frKnuckleRef} position={[0.78, 0.2, -1.55]}>
      <group
        ref={(el) => {
          wheelSpinRefs.current[1] = el;
        }}
      >
        <mesh rotation={[0, 0, Math.PI / 2]} castShadow>
          <cylinderGeometry args={[WHEEL_RADIUS, WHEEL_RADIUS, 0.32, 18]} />
          <meshStandardMaterial color="#171717" roughness={0.65} metalness={0.15} />
        </mesh>
      </group>
    </group>
    {/* Rear-Left Wheel */}
    <group
      position={[-0.82, 0.2, 1.35]}
      ref={(el) => {
        wheelSpinRefs.current[2] = el;
      }}
    >
      <mesh rotation={[0, 0, Math.PI / 2]} castShadow>
        <cylinderGeometry args={[WHEEL_RADIUS, WHEEL_RADIUS, 0.38, 18]} />
        <meshStandardMaterial color="#171717" roughness={0.65} metalness={0.15} />
      </mesh>
    </group>
    {/* Rear-Right Wheel */}
    <group
      position={[0.82, 0.2, 1.35]}
      ref={(el) => {
        wheelSpinRefs.current[3] = el;
      }}
    >
      <mesh rotation={[0, 0, Math.PI / 2]} castShadow>
        <cylinderGeometry args={[WHEEL_RADIUS, WHEEL_RADIUS, 0.38, 18]} />
        <meshStandardMaterial color="#171717" roughness={0.65} metalness={0.15} />
      </mesh>
    </group>
    <mesh position={[0, 0.35, 1.55]}>
      <boxGeometry args={[0.14, 0.1, 0.05]} />
      <meshStandardMaterial
        color="#ef4444"
        emissive="#ef4444"
        emissiveIntensity={isBraking ? 4 : isNight ? 1.8 : 0.6}
      />
    </mesh>
  </group>
);

const FerrariF1GLBMesh: React.FC<{
  flKnuckleRef: React.RefObject<THREE.Group>;
  frKnuckleRef: React.RefObject<THREE.Group>;
  wheelSpinRefs: React.MutableRefObject<(THREE.Group | null)[]>;
}> = ({ flKnuckleRef, frKnuckleRef, wheelSpinRefs }) => {
  const { scene } = useGLTF('/models/ferrari-f1.glb', '/draco/');

  const { preparedRoot, wheelPivots, flKnuckle, frKnuckle } = useMemo(() => {
    const clone = scene.clone(true);
    clone.updateMatrixWorld(true);

    // Group wheel tire + rim meshes per corner so each wheel spins around its axle,
    // and wrap front wheels + calipers inside steering knuckles for authentic Y steering.
    const cornerPrefixes: {
      key: 'RF' | 'LF' | 'RR' | 'LR';
      meshes: THREE.Mesh[];
      calipers: THREE.Mesh[];
    }[] = [
      { key: 'LF', meshes: [], calipers: [] },
      { key: 'RF', meshes: [], calipers: [] },
      { key: 'LR', meshes: [], calipers: [] },
      { key: 'RR', meshes: [], calipers: [] },
    ];

    clone.traverse((obj) => {
      if (!(obj instanceof THREE.Mesh)) return;
      obj.castShadow = true;
      obj.receiveShadow = true;

      if (obj.material) {
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        mats.forEach((m) => {
          if (m instanceof THREE.MeshStandardMaterial) {
            m.envMapIntensity = 1.85;
          }
        });
      }

      const n = obj.name.toUpperCase();
      if (n.includes('CALIPER')) {
        if (n.includes('_LF')) cornerPrefixes[0].calipers.push(obj);
        else if (n.includes('_RF')) cornerPrefixes[1].calipers.push(obj);
      } else if (n.includes('TYRE_') || n.includes('RIM_')) {
        if (n.includes('_LF')) cornerPrefixes[0].meshes.push(obj);
        else if (n.includes('_RF')) cornerPrefixes[1].meshes.push(obj);
        else if (n.includes('_LR')) cornerPrefixes[2].meshes.push(obj);
        else if (n.includes('_RR')) cornerPrefixes[3].meshes.push(obj);
      }
    });

    const pivots: THREE.Group[] = [];
    let frontLeftKnuckle: THREE.Group | null = null;
    let frontRightKnuckle: THREE.Group | null = null;
    const box = new THREE.Box3();
    const cornerBox = new THREE.Box3();
    const center = new THREE.Vector3();

    cornerPrefixes.forEach((corner) => {
      if (corner.meshes.length === 0) return;
      cornerBox.makeEmpty();
      corner.meshes.forEach((m) => {
        box.setFromObject(m);
        cornerBox.union(box);
      });
      cornerBox.getCenter(center);

      if (corner.key === 'LF' || corner.key === 'RF') {
        const knuckle = new THREE.Group();
        knuckle.name = `wheel_knuckle_${corner.key}`;
        knuckle.position.copy(center);
        clone.add(knuckle);
        knuckle.updateMatrixWorld(true);

        corner.calipers.forEach((c) => {
          knuckle.attach(c);
        });

        const pivot = new THREE.Group();
        pivot.name = `wheel_pivot_${corner.key}`;
        pivot.position.set(0, 0, 0);
        knuckle.add(pivot);
        pivot.updateMatrixWorld(true);

        corner.meshes.forEach((m) => {
          pivot.attach(m);
        });
        pivots.push(pivot);

        if (corner.key === 'LF') frontLeftKnuckle = knuckle;
        else frontRightKnuckle = knuckle;
      } else {
        const pivot = new THREE.Group();
        pivot.name = `wheel_pivot_${corner.key}`;
        pivot.position.copy(center);
        clone.add(pivot);
        pivot.updateMatrixWorld(true);
        corner.meshes.forEach((m) => {
          pivot.attach(m);
        });
        pivots.push(pivot);
      }
    });

    return {
      preparedRoot: clone,
      wheelPivots: pivots,
      flKnuckle: frontLeftKnuckle,
      frKnuckle: frontRightKnuckle,
    };
  }, [scene]);

  useEffect(() => {
    const refs = wheelSpinRefs.current;
    wheelPivots.forEach((p, idx) => {
      if (idx < 4) refs[idx] = p;
    });
    const flMutable = flKnuckleRef as React.MutableRefObject<THREE.Group | null>;
    const frMutable = frKnuckleRef as React.MutableRefObject<THREE.Group | null>;
    flMutable.current = flKnuckle;
    frMutable.current = frKnuckle;
    return () => {
      for (let i = 0; i < 4; i++) refs[i] = null;
      flMutable.current = null;
      frMutable.current = null;
    };
  }, [wheelPivots, flKnuckle, frKnuckle, wheelSpinRefs, flKnuckleRef, frKnuckleRef]);

  // Notice: in ferrari-f1.glb raw space, FWING is at +Z (~5.4m), width ~4.03m, bottom at Y=0.
  // Rotating Y by Math.PI aligns FWING straight toward -Z (forward along highway tangent),
  // and scaling 0.47 renders it at true Formula 1 proportions (1.90m wide x 5.09m long).
  return (
    <group rotation={[0, Math.PI, 0]} scale={[0.47, 0.47, 0.47]}>
      <primitive object={preparedRoot} />
    </group>
  );
};

const preloadProfile = getDeviceProfile();
if (preloadProfile.webglSupported && preloadProfile.loadHeroGlb && preloadProfile.preloadModels) {
  useGLTF.preload('/models/ferrari-f1.glb', '/draco/');
}

/**
 * Photorealistic Ferrari F1-75 hero vehicle locked smoothly to the fixed track spline,
 * with FIA LED rain brake bar, night spotlight & track beams, and spinning Pirelli slicks.
 */
export const F1Car: React.FC<F1CarProps> = React.memo(({
  carGroupRef,
  bodyChassisRef,
  flKnuckleRef,
  frKnuckleRef,
  wheelSpinRefs,
  isBraking,
  isNight,
  lightweightCar = false,
}) => {
  const beamLeftTarget = useMemo(() => new THREE.Object3D(), []);
  const beamRightTarget = useMemo(() => new THREE.Object3D(), []);

  return (
    <group ref={carGroupRef}>
      <group ref={bodyChassisRef} position={[0, 0.0, 0]}>
        {lightweightCar ? (
          <FallbackF1Body
            isBraking={isBraking}
            isNight={isNight}
            flKnuckleRef={flKnuckleRef}
            frKnuckleRef={frKnuckleRef}
            wheelSpinRefs={wheelSpinRefs}
          />
        ) : (
          <GLBErrorBoundary
            fallback={
              <FallbackF1Body
                isBraking={isBraking}
                isNight={isNight}
                flKnuckleRef={flKnuckleRef}
                frKnuckleRef={frKnuckleRef}
                wheelSpinRefs={wheelSpinRefs}
              />
            }
          >
            <Suspense
              fallback={
                <FallbackF1Body
                  isBraking={isBraking}
                  isNight={isNight}
                  flKnuckleRef={flKnuckleRef}
                  frKnuckleRef={frKnuckleRef}
                  wheelSpinRefs={wheelSpinRefs}
                />
              }
            >
              <FerrariF1GLBMesh
                flKnuckleRef={flKnuckleRef}
                frKnuckleRef={frKnuckleRef}
                wheelSpinRefs={wheelSpinRefs}
              />
            </Suspense>
          </GLBErrorBoundary>
        )}

        {/* FIA Rear LED Rain Light (pulses bright red when braking at a station) */}
        <mesh position={[0, 0.34, 2.48]}>
          <boxGeometry args={[0.14, 0.08, 0.04]} />
          <meshStandardMaterial
            color="#ef4444"
            emissive="#ff1e1e"
            emissiveIntensity={isBraking ? 4.8 : isNight ? 2.4 : 0.7}
          />
        </mesh>

        {/* Long-Range Focused Forward Headlight Throw Beams + Subtle Rim Fill at Night */}
        {isNight && (
          <>
            <primitive object={beamLeftTarget} position={[-1.4, -0.35, -38]} />
            <primitive object={beamRightTarget} position={[1.4, -0.35, -38]} />
            <spotLight
              position={[-0.42, 0.42, -2.1]}
              target={beamLeftTarget}
              color="#fff8eb"
              intensity={135}
              distance={82}
              angle={0.44}
              penumbra={0.68}
              decay={1.32}
            />
            <spotLight
              position={[0.42, 0.42, -2.1]}
              target={beamRightTarget}
              color="#fff8eb"
              intensity={135}
              distance={82}
              angle={0.44}
              penumbra={0.68}
              decay={1.32}
            />
            {/* Subtle rear red diffuser bounce + soft aero rim fill (avoids harsh wet-track glare spot) */}
            <pointLight position={[0, 0.42, 2.7]} color="#ef4444" intensity={2.2} distance={5} decay={2} />
            <pointLight position={[0, 1.9, 0.3]} color="#dbeafe" intensity={1.8} distance={7} decay={2} />
          </>
        )}
      </group>
    </group>
  );
});
