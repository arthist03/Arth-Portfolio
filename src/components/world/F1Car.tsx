import React, { Component, Suspense, useEffect, useMemo } from 'react';
import { useGLTF } from '@react-three/drei';
import * as THREE from 'three';
import { getDeviceProfile } from '../../utils/deviceTier';
import { createCarbonFiberPbrMaps } from './pbrTextures';

export const WHEEL_RADIUS = 0.33;

interface F1CarProps {
  carGroupRef: React.RefObject<THREE.Group>;
  bodyChassisRef: React.RefObject<THREE.Group>;
  flKnuckleRef: React.RefObject<THREE.Group>;
  frKnuckleRef: React.RefObject<THREE.Group>;
  wheelSpinRefs: React.MutableRefObject<(THREE.Group | null)[]>;
  wheelHolderRefs: React.MutableRefObject<(THREE.Group | null)[]>;
  isBraking: boolean;
  isNight: boolean;
  isFastSpeed?: boolean;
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
  wheelHolderRefs: React.MutableRefObject<(THREE.Group | null)[]>;
}> = ({ isBraking, isNight, flKnuckleRef, frKnuckleRef, wheelSpinRefs, wheelHolderRefs }) => {
  const carbonPbr = useMemo(() => createCarbonFiberPbrMaps(128, 3, 2, 4), []);
  useEffect(() => {
    return () => {
      carbonPbr.map.dispose();
      carbonPbr.normalMap.dispose();
      carbonPbr.roughnessMap.dispose();
    };
  }, [carbonPbr]);

  const bindHolder = (idx: number, baseX: number, slideOutX: number) => (el: THREE.Group | null) => {
    wheelHolderRefs.current[idx] = el;
    if (el) {
      el.userData.baseX = baseX;
      el.userData.slideOutX = slideOutX;
    }
  };
  return (
    <group position={[0, 0.13, 0]}>
      <mesh position={[0, 0.24, -0.4]} castShadow receiveShadow>
        <boxGeometry args={[0.58, 0.28, 3.6]} />
        <meshPhysicalMaterial
          color="#dc2626"
          roughness={0.16}
          metalness={0.25}
          clearcoat={1}
          clearcoatRoughness={0.08}
          envMapIntensity={1.65}
        />
      </mesh>
      <mesh position={[0, 0.1, -2.3]} castShadow>
        <boxGeometry args={[1.65, 0.06, 0.45]} />
        <meshPhysicalMaterial
          map={carbonPbr.map}
          normalMap={carbonPbr.normalMap}
          roughnessMap={carbonPbr.roughnessMap}
          roughness={0.34}
          metalness={0.45}
          clearcoat={0.75}
          clearcoatRoughness={0.16}
        />
      </mesh>
      <mesh position={[0, 0.65, 1.5]} castShadow>
        <boxGeometry args={[1.05, 0.06, 0.35]} />
        <meshPhysicalMaterial
          map={carbonPbr.map}
          normalMap={carbonPbr.normalMap}
          roughnessMap={carbonPbr.roughnessMap}
          roughness={0.34}
          metalness={0.45}
          clearcoat={0.75}
          clearcoatRoughness={0.16}
        />
      </mesh>
      {/* Front-Left Steerable Wheel */}
      <group ref={flKnuckleRef} position={[-0.78, 0.2, -1.55]}>
        <group ref={bindHolder(0, 0, -0.34)} rotation={[0, Math.PI, 0]}>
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
      </group>
      {/* Front-Right Steerable Wheel */}
      <group ref={frKnuckleRef} position={[0.78, 0.2, -1.55]}>
        <group ref={bindHolder(1, 0, 0.34)} rotation={[0, Math.PI, 0]}>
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
      </group>
      {/* Rear-Left Wheel */}
      <group position={[-0.82, 0.2, 1.35]}>
        <group ref={bindHolder(2, 0, -0.34)} rotation={[0, Math.PI, 0]}>
          <group
            ref={(el) => {
              wheelSpinRefs.current[2] = el;
            }}
          >
            <mesh rotation={[0, 0, Math.PI / 2]} castShadow>
              <cylinderGeometry args={[WHEEL_RADIUS, WHEEL_RADIUS, 0.38, 18]} />
              <meshStandardMaterial color="#171717" roughness={0.65} metalness={0.15} />
            </mesh>
          </group>
        </group>
      </group>
      {/* Rear-Right Wheel */}
      <group position={[0.82, 0.2, 1.35]}>
        <group ref={bindHolder(3, 0, 0.34)} rotation={[0, Math.PI, 0]}>
          <group
            ref={(el) => {
              wheelSpinRefs.current[3] = el;
            }}
          >
            <mesh rotation={[0, 0, Math.PI / 2]} castShadow>
              <cylinderGeometry args={[WHEEL_RADIUS, WHEEL_RADIUS, 0.38, 18]} />
              <meshStandardMaterial color="#171717" roughness={0.65} metalness={0.15} />
            </mesh>
          </group>
        </group>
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
};

const FerrariF1GLBMesh: React.FC<{
  flKnuckleRef: React.RefObject<THREE.Group>;
  frKnuckleRef: React.RefObject<THREE.Group>;
  wheelSpinRefs: React.MutableRefObject<(THREE.Group | null)[]>;
  wheelHolderRefs: React.MutableRefObject<(THREE.Group | null)[]>;
  isFastSpeed?: boolean;
}> = ({ flKnuckleRef, frKnuckleRef, wheelSpinRefs, wheelHolderRefs, isFastSpeed = false }) => {
  const { scene } = useGLTF('/models/ferrari-f1.glb', '/draco/');

  const { preparedRoot, wheelPivots, wheelHolders, flKnuckle, frKnuckle, rimBlurPairs } = useMemo(() => {
    const clone = scene.clone(true);
    clone.updateMatrixWorld(true);

    // Group wheel tire + rim meshes per corner cleanly so each wheel spins concentrically around
    // its true cambered/toed spindle axis, eliminating eccentric/camber wobble.
    const cornerPrefixes: {
      key: 'RF' | 'LF' | 'RR' | 'LR';
      meshes: THREE.Mesh[];
      calipers: THREE.Mesh[];
      sharpRims: THREE.Mesh[];
      blurRims: THREE.Mesh[];
      treadMesh: THREE.Mesh | null;
    }[] = [
      { key: 'LF', meshes: [], calipers: [], sharpRims: [], blurRims: [], treadMesh: null },
      { key: 'RF', meshes: [], calipers: [], sharpRims: [], blurRims: [], treadMesh: null },
      { key: 'LR', meshes: [], calipers: [], sharpRims: [], blurRims: [], treadMesh: null },
      { key: 'RR', meshes: [], calipers: [], sharpRims: [], blurRims: [], treadMesh: null },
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
      // Keep radial RIM_BLUR_*_RIM_0 overlays for high-speed swap; hide duplicate non-rim blur meshes to prevent Z-fighting
      if (n.startsWith('RIM_BLUR_')) {
        let bIdx = -1;
        if (n.includes('_LF')) bIdx = 0;
        else if (n.includes('_RF')) bIdx = 1;
        else if (n.includes('_LR')) bIdx = 2;
        else if (n.includes('_RR')) bIdx = 3;
        if (bIdx >= 0 && n.endsWith('_RIM_0')) {
          obj.visible = false;
          cornerPrefixes[bIdx].meshes.push(obj);
          cornerPrefixes[bIdx].blurRims.push(obj);
          return;
        }
        if (!n.includes('_LF') || n.endsWith('_RIM_0')) {
          obj.visible = false;
          return;
        }
      }

      if (n.startsWith('CALIPER_')) {
        if (n.includes('_LF')) cornerPrefixes[0].calipers.push(obj);
        else if (n.includes('_RF')) cornerPrefixes[1].calipers.push(obj);
      } else if (n.startsWith('TYRE_') || n.startsWith('RIM_')) {
        let idx = -1;
        if (n.includes('_LF')) idx = 0;
        else if (n.includes('_RF')) idx = 1;
        else if (n.includes('_LR')) idx = 2;
        else if (n.includes('_RR')) idx = 3;
        if (idx >= 0) {
          cornerPrefixes[idx].meshes.push(obj);
          if (n.startsWith('RIM_') && !n.startsWith('RIM_BLUR_') && n.endsWith('_RIM_0')) {
            cornerPrefixes[idx].sharpRims.push(obj);
          }
          if (n.startsWith('TYRE_') && n.includes('TREAD')) {
            cornerPrefixes[idx].treadMesh = obj;
          }
        }
      }
    });

    const pivots: THREE.Group[] = [];
    const holders: THREE.Group[] = [];
    let frontLeftKnuckle: THREE.Group | null = null;
    let frontRightKnuckle: THREE.Group | null = null;
    const box = new THREE.Box3();
    const center = new THREE.Vector3();
    const tmpVert = new THREE.Vector3();
    const xAxis = new THREE.Vector3(1, 0, 0);
    const axleDir = new THREE.Vector3(1, 0, 0);

    const computeWheelAxle = (tread: THREE.Mesh): THREE.Vector3 => {
      const posAttr = tread.geometry.attributes.position;
      if (!posAttr || posAttr.count < 12) return new THREE.Vector3(1, 0, 0);
      tread.updateMatrixWorld(true);
      const step = Math.max(1, Math.floor(posAttr.count / 900));
      let mx = 0;
      let my = 0;
      let mz = 0;
      let count = 0;
      for (let i = 0; i < posAttr.count; i += step) {
        tmpVert.fromBufferAttribute(posAttr, i).applyMatrix4(tread.matrixWorld);
        mx += tmpVert.x;
        my += tmpVert.y;
        mz += tmpVert.z;
        count++;
      }
      mx /= count;
      my /= count;
      mz /= count;
      let cxx = 0;
      let cxy = 0;
      let cxz = 0;
      let cyy = 0;
      let cyz = 0;
      let czz = 0;
      for (let i = 0; i < posAttr.count; i += step) {
        tmpVert.fromBufferAttribute(posAttr, i).applyMatrix4(tread.matrixWorld);
        const dx = tmpVert.x - mx;
        const dy = tmpVert.y - my;
        const dz = tmpVert.z - mz;
        cxx += dx * dx;
        cxy += dx * dy;
        cxz += dx * dz;
        cyy += dy * dy;
        cyz += dy * dz;
        czz += dz * dz;
      }
      const varAlong = (ay: number, az: number) => {
        const len = Math.hypot(1, ay, az);
        const nx = 1 / len;
        const ny = ay / len;
        const nz = az / len;
        return (
          nx * (cxx * nx + cxy * ny + cxz * nz) +
          ny * (cxy * nx + cyy * ny + cyz * nz) +
          nz * (cxz * nx + cyz * ny + czz * nz)
        );
      };
      let bestY = 0;
      let bestZ = 0;
      let bestV = Infinity;
      for (let ay = -0.18; ay <= 0.18; ay += 0.01) {
        for (let az = -0.18; az <= 0.18; az += 0.01) {
          const v = varAlong(ay, az);
          if (v < bestV) {
            bestV = v;
            bestY = ay;
            bestZ = az;
          }
        }
      }
      const cy = bestY;
      const cz = bestZ;
      for (let ay = cy - 0.012; ay <= cy + 0.012; ay += 0.0005) {
        for (let az = cz - 0.012; az <= cz + 0.012; az += 0.0005) {
          const v = varAlong(ay, az);
          if (v < bestV) {
            bestV = v;
            bestY = ay;
            bestZ = az;
          }
        }
      }
      return new THREE.Vector3(1, bestY, bestZ).normalize();
    };

    cornerPrefixes.forEach((corner) => {
      if (corner.meshes.length === 0) return;
      const refMesh = corner.treadMesh ?? corner.meshes[0];
      box.setFromObject(refMesh);
      box.getCenter(center);
      axleDir.copy(computeWheelAxle(refMesh));

      if (corner.key === 'LF' || corner.key === 'RF') {
        const knuckle = new THREE.Group();
        knuckle.name = `wheel_knuckle_${corner.key}`;
        knuckle.position.copy(center);
        clone.add(knuckle);
        knuckle.updateMatrixWorld(true);

        corner.calipers.forEach((c) => {
          knuckle.attach(c);
        });

        const axisHolder = new THREE.Group();
        axisHolder.name = `wheel_axle_${corner.key}`;
        axisHolder.position.set(0, 0, 0);
        axisHolder.userData.baseX = 0;
        axisHolder.userData.slideOutX = Math.sign(center.x || 1) * 0.72;
        axisHolder.quaternion.setFromUnitVectors(xAxis, axleDir);
        knuckle.add(axisHolder);
        axisHolder.updateMatrixWorld(true);
        holders.push(axisHolder);

        const pivot = new THREE.Group();
        pivot.name = `wheel_pivot_${corner.key}`;
        pivot.position.set(0, 0, 0);
        axisHolder.add(pivot);
        pivot.updateMatrixWorld(true);

        corner.meshes.forEach((m) => {
          pivot.attach(m);
        });
        pivots.push(pivot);

        if (corner.key === 'LF') frontLeftKnuckle = knuckle;
        else frontRightKnuckle = knuckle;
      } else {
        const axisHolder = new THREE.Group();
        axisHolder.name = `wheel_axle_${corner.key}`;
        axisHolder.position.copy(center);
        axisHolder.userData.baseX = center.x;
        axisHolder.userData.slideOutX = Math.sign(center.x || 1) * 0.72;
        axisHolder.quaternion.setFromUnitVectors(xAxis, axleDir);
        clone.add(axisHolder);
        axisHolder.updateMatrixWorld(true);
        holders.push(axisHolder);

        const pivot = new THREE.Group();
        pivot.name = `wheel_pivot_${corner.key}`;
        pivot.position.set(0, 0, 0);
        axisHolder.add(pivot);
        pivot.updateMatrixWorld(true);
        corner.meshes.forEach((m) => {
          pivot.attach(m);
        });
        pivots.push(pivot);
      }
    });

    const rimBlurPairs = cornerPrefixes
      .filter((c) => c.sharpRims.length > 0 && c.blurRims.length > 0)
      .map((c) => ({ sharpRims: c.sharpRims, blurRims: c.blurRims }));

    return {
      preparedRoot: clone,
      wheelPivots: pivots,
      wheelHolders: holders,
      flKnuckle: frontLeftKnuckle,
      frKnuckle: frontRightKnuckle,
      rimBlurPairs,
    };
  }, [scene]);

  useEffect(() => {
    rimBlurPairs.forEach(({ sharpRims, blurRims }) => {
      sharpRims.forEach((m) => {
        m.visible = !isFastSpeed;
      });
      blurRims.forEach((m) => {
        m.visible = Boolean(isFastSpeed);
      });
    });
  }, [rimBlurPairs, isFastSpeed]);

  useEffect(() => {
    const refs = wheelSpinRefs.current;
    const hRefs = wheelHolderRefs.current;
    wheelPivots.forEach((p, idx) => {
      if (idx < 4) refs[idx] = p;
    });
    wheelHolders.forEach((h, idx) => {
      if (idx < 4) hRefs[idx] = h;
    });
    const flMutable = flKnuckleRef as React.MutableRefObject<THREE.Group | null>;
    const frMutable = frKnuckleRef as React.MutableRefObject<THREE.Group | null>;
    flMutable.current = flKnuckle;
    frMutable.current = frKnuckle;
    return () => {
      for (let i = 0; i < 4; i++) {
        refs[i] = null;
        hRefs[i] = null;
      }
      flMutable.current = null;
      frMutable.current = null;
    };
  }, [wheelPivots, wheelHolders, flKnuckle, frKnuckle, wheelSpinRefs, wheelHolderRefs, flKnuckleRef, frKnuckleRef]);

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
if (
  typeof window !== 'undefined' &&
  preloadProfile.webglSupported &&
  preloadProfile.loadHeroGlb &&
  preloadProfile.preloadModels
) {
  window.setTimeout(() => {
    useGLTF.preload('/models/ferrari-f1.glb', '/draco/');
  }, 140);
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
  wheelHolderRefs,
  isBraking,
  isNight,
  isFastSpeed = false,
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
            wheelHolderRefs={wheelHolderRefs}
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
                wheelHolderRefs={wheelHolderRefs}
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
                  wheelHolderRefs={wheelHolderRefs}
                />
              }
            >
              <FerrariF1GLBMesh
                flKnuckleRef={flKnuckleRef}
                frKnuckleRef={frKnuckleRef}
                wheelSpinRefs={wheelSpinRefs}
                wheelHolderRefs={wheelHolderRefs}
                isFastSpeed={isFastSpeed}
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
