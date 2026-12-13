import React, { Component, useEffect, useMemo, useRef, useState, useCallback } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Environment, Lightformer, OrbitControls, Sky, Stars, useProgress } from '@react-three/drei';
import * as THREE from 'three';
import { AnimatePresence, motion } from 'framer-motion';
import {
  X,
  RotateCcw,
  User,
  BookOpen,
  Briefcase,
  GraduationCap,
  Layers,
  Radio,
  ChevronRight,
  ChevronLeft,
  ChevronDown,
  Minimize2,
  Maximize2,
  Trophy,
  CheckCircle2,
  AlertTriangle,
  Flag,
  Clock,
  Sun,
  Sunrise,
  Sunset,
  Moon,
  Check,
  Play,
  Rewind,
  Camera,
} from 'lucide-react';
import { ProjectItem } from '../data/projects';
import { getDeviceProfile } from '../utils/deviceTier';
import {
  IndiaAtmosphere,
  IndiaDayPhase,
  IndiaWeatherState,
  TIME_OF_DAY_PRESETS,
  TimeOfDayPresetId,
  computeIndiaAtmosphere,
  fetchLiveIndiaWeather,
  getFallbackIndiaWeather,
  getSystemTimeSnapshot,
} from '../utils/indiaAtmosphere';
import { WorldLandmarks } from './world/WorldLandmarks';
import { F1Car, WHEEL_RADIUS } from './world/F1Car';
import {
  BRAIN_AERO_TOP_SPEED_MPS,
  BRAIN_MAX_STEER_RAD,
  BRAIN_WHEELBASE_M,
  buildTrackLut,
  createNeuralPilotState,
  runNeuralPilotFrame,
  updatePostStepTrackPose,
  wrapAngleRad,
} from './world/f1NeuralPilot';
import { SpotlightTour } from './world/SpotlightTour';
import { CircuitMinimap } from './world/CircuitMinimap';
import { StationContentView } from './world/StationContentView';
import { VictoryCelebration3D } from './world/VictoryCelebration3D';
import { AKBrandEmblem } from './world/RoboticsF1Loader';
import {
  buildRacingLineSampler,
  createJourneyCurve,
  createPitLaneCurve,
  PIT_BOX_T,
  PIT_ENTRY_U,
  PIT_EXIT_U,
  PIT_STOP_SPEC,
  STATIONS,
  StationId,
  StationSpec,
} from './world/journeySpline';

export interface MedTechRoverWorldProps {
  isOpen: boolean;
  onSelectProject: (project: ProjectItem) => void;
  isModalOpen?: boolean;
  onSceneReady?: () => void;
  onReplayBoot?: () => void;
  onEnterPitStop?: () => void;
  pitExitSignal?: number;
}

type SubmitSequencePhase =
  | 'idle'
  | 'submitted'
  | 'driving'
  | 'celebrating'
  | 'failed_tx'
  | 'crash_driving'
  | 'crashed';

function DayPhaseIcon({
  phase,
  className = 'w-3.5 h-3.5 shrink-0',
}: {
  phase: IndiaDayPhase;
  className?: string;
}) {
  if (phase === 'Dawn') return <Sunrise className={`${className} text-amber-400`} />;
  if (phase === 'Morning' || phase === 'Noon' || phase === 'Afternoon') {
    return <Sun className={`${className} text-amber-400`} />;
  }
  if (phase === 'Evening') return <Sunset className={`${className} text-orange-400`} />;
  return <Moon className={`${className} text-sky-400`} />;
}

interface RailDriveInput {
  forward: boolean;
  backward: boolean;
}

interface DustParticle {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  age: number;
  maxAge: number;
}

interface RainDrop {
  x: number;
  y: number;
  z: number;
  speed: number;
}

function wrapUnit(u: number): number {
  return ((u % 1) + 1) % 1;
}

function shortestLoopDelta(target: number, current: number): number {
  let d = target - current;
  if (d > 0.5) d -= 1;
  if (d < -0.5) d += 1;
  return d;
}

const NORMAL_MAX_MPS = BRAIN_AERO_TOP_SPEED_MPS; // Road-adaptive F1 speed (no artificial limit!)
const HYPER_MAX_MPS = BRAIN_AERO_TOP_SPEED_MPS;  // Full aerodynamic terminal velocity (~353 km/h)
const PIT_MAX_MPS = 80 / 3.6;                    // 80 km/h FIA F1 Pit Lane speed limit
const PIT_SERVICE_SEC = 2.0;                     // 2.0s Pit Crew Tyre Change hold before green-light launch

export type PitLaneGoal = 'none' | 'pit_stop' | 'pit_exit';
export type CameraAngleId = 'chase' | 'tcam' | 'nose' | 'heli' | 'free';

const CAMERA_OPTIONS: {
  id: CameraAngleId;
  label: string;
  shortLabel: string;
  hint: string;
}[] = [
  { id: 'chase', label: 'Chase Cam', shortLabel: 'Chase', hint: 'Dynamic F1 follow camera' },
  { id: 'tcam', label: 'TV Pod Cam', shortLabel: 'TV Pod', hint: 'Overhead airbox onboard view' },
  { id: 'nose', label: 'Nose Cam', shortLabel: 'Nose', hint: 'Low front wing asphalt view' },
  { id: 'heli', label: 'Aerial Heli', shortLabel: 'Heli', hint: 'High sweeping circuit angle' },
  { id: 'free', label: 'Free Orbit', shortLabel: 'Free', hint: 'Drag to orbit · Scroll/pinch zoom' },
];

const scratchDummy = new THREE.Object3D();
const scratchPos = new THREE.Vector3();
const scratchTan = new THREE.Vector3();
const scratchTanAhead = new THREE.Vector3();
const scratchTanMid = new THREE.Vector3();
const scratchTanFar = new THREE.Vector3();
const scratchRight = new THREE.Vector3();
const scratchCarFwd = new THREE.Vector3();
const scratchCarRight = new THREE.Vector3();
const scratchCamDesired = new THREE.Vector3();
const scratchLookDesired = new THREE.Vector3();
const scratchCurrentLook = new THREE.Vector3(0, 1.4, 0);
const UP_VEC = new THREE.Vector3(0, 1, 0);

interface JourneySceneProps {
  curve: THREE.CatmullRomCurve3;
  pitCurve: THREE.CatmullRomCurve3;
  inputRef: React.MutableRefObject<RailDriveInput>;
  uTargetRef: React.MutableRefObject<number | null>;
  travelDirRef: React.MutableRefObject<1 | -1 | 0>;
  currentURef: React.MutableRefObject<number>;
  targetSpeedMpsRef: React.MutableRefObject<number>;
  wheelDeltaRef: React.MutableRefObject<number>;
  pitLaneGoalRef: React.MutableRefObject<PitLaneGoal>;
  atmosphere: IndiaAtmosphere;
  isBraking: boolean;
  victoryActive: boolean;
  crashPhase: 'none' | 'approaching' | 'crashed';
  onTriggerCrash: () => void;
  activeStationId: StationId | null;
  onStationChange: (id: StationId | null) => void;
  onTelemetryUpdate: (
    speedKmh: number,
    lapPct: number,
    isDocked: boolean,
    isActivelyBraking: boolean,
    inPitLane: boolean,
    nearPitFork: boolean,
    carU: number,
    carPitT: number
  ) => void;
  resetSignal: number;
  pitExitSignal?: number;
  paused: boolean;
  dustCapacity: number;
  rainCount: number;
  starCount: number;
  shadowResolution: number;
  shadowsEnabled: boolean;
  loadSceneryProps: boolean;
  lightweightCar: boolean;
  envResolution: number;
  telemetryIntervalSec: number;
  isDesktop: boolean;
  baseFov: number;
  cameraMode: CameraAngleId;
}

const JourneyScene: React.FC<JourneySceneProps> = React.memo(({
  curve,
  pitCurve,
  inputRef,
  uTargetRef,
  travelDirRef,
  currentURef,
  targetSpeedMpsRef,
  wheelDeltaRef,
  pitLaneGoalRef,
  atmosphere,
  isBraking,
  victoryActive,
  crashPhase,
  onTriggerCrash,
  activeStationId,
  onStationChange,
  onTelemetryUpdate,
  resetSignal,
  pitExitSignal = 0,
  paused,
  dustCapacity,
  rainCount,
  starCount,
  shadowResolution,
  shadowsEnabled,
  loadSceneryProps,
  lightweightCar,
  envResolution,
  telemetryIntervalSec,
  isDesktop,
  baseFov,
  cameraMode,
}) => {
  const { camera, gl } = useThree();
  const slowFramesRef = useRef(0);
  const dprDowngradedRef = useRef(false);
  const curveLength = useMemo(() => curve.getLength(), [curve]);
  const pitCurveLength = useMemo(() => pitCurve.getLength(), [pitCurve]);
  const sampleRacingLine = useMemo(() => buildRacingLineSampler(curve), [curve]);
  const trackLut = useMemo(() => buildTrackLut(curve), [curve]);
  const pilotRef = useRef(createNeuralPilotState());
  const initPose = useMemo(() => {
    const p = curve.getPointAt(STATIONS[0].u);
    const t = curve.getTangentAt(STATIONS[0].u);
    const rVec = new THREE.Vector3().crossVectors(t, UP_VEC).normalize();
    return {
      x: p.x,
      y: p.y,
      z: p.z,
      tx: t.x,
      ty: t.y,
      tz: t.z,
      rx: rVec.x,
      rz: rVec.z,
      yaw: Math.atan2(-t.x, -t.z),
    };
  }, [curve]);

  const carGroupRef = useRef<THREE.Group>(null);
  const bodyChassisRef = useRef<THREE.Group>(null);
  const sunLightRef = useRef<THREE.DirectionalLight>(null);
  const dustMeshRef = useRef<THREE.InstancedMesh>(null);
  const rainMeshRef = useRef<THREE.InstancedMesh>(null);

  const rainPool = useMemo<RainDrop[]>(
    () =>
      Array.from({ length: rainCount }, (_, i) => ({
        x: ((i * 37) % 36) - 18,
        y: (i * 19) % 16,
        z: ((i * 53) % 36) - 18,
        speed: 19 + (i % 7) * 1.4,
      })),
    [rainCount]
  );

  const flKnuckleRef = useRef<THREE.Group>(null);
  const frKnuckleRef = useRef<THREE.Group>(null);
  const wheelSpinRefs = useRef<(THREE.Group | null)[]>([null, null, null, null]);
  const wheelHolderRefs = useRef<(THREE.Group | null)[]>([null, null, null, null]);
  const orbitControlsRef = useRef<React.ComponentRef<typeof OrbitControls> | null>(null);
  const prevCarPosRef = useRef(new THREE.Vector3(initPose.x, initPose.y, initPose.z));
  const prevCamModeRef = useRef<CameraAngleId>(cameraMode);
  const camTransitionRef = useRef(0);

  const railRef = useRef({
    u: STATIONS[0].u,
    uVel: 0,
    x: initPose.x,
    z: initPose.z,
    headingYaw: initPose.yaw,
    steerFiltered: 0,
    nearestIdx: Math.round(STATIONS[0].u * trackLut.n),
    inPitLane: false,
    pitT: PIT_BOX_T,
    pitSpeedMps: 0,
    pitServiceRemaining: 0,
    wheelSpin: 0,
    distanceTravelled: 0,
    driftSlip: 0,
    crashSpin: 0,
    crashLateral: 0,
    longAccel: 0,
    isBrakingNow: true,
    dustCooldown: 0,
    telemetryClock: 0,
    lastStation: 'about' as StationId | null,
    camInitialized: false,
  });
  const crashClockRef = useRef(0);

  const dustPool = useMemo<DustParticle[]>(() => {
    const arr: DustParticle[] = [];
    for (let i = 0; i < dustCapacity; i++) {
      arr.push({ x: 0, y: -20, z: 0, vx: 0, vy: 0, vz: 0, age: 1, maxAge: 1 });
    }
    return arr;
  }, [dustCapacity]);

  const dustCursorRef = useRef(0);

  const [victoryPos, setVictoryPos] = useState(() => new THREE.Vector3());
  const [victoryYaw, setVictoryYaw] = useState(0);
  const victoryClockRef = useRef(0);

  useEffect(() => {
    if (crashPhase === 'crashed') crashClockRef.current = 0;
  }, [crashPhase]);

  useEffect(() => {
    if (victoryActive) {
      victoryClockRef.current = 0;
      const p = new THREE.Vector3();
      const t = new THREE.Vector3();
      curve.getPointAt(railRef.current.u, p);
      curve.getTangentAt(railRef.current.u, t);
      setVictoryPos(p);
      setVictoryYaw(Math.atan2(-t.x, -t.z));
    }
  }, [victoryActive, curve]);

  useEffect(() => {
    if (resetSignal === 0) return;
    const r = railRef.current;
    const initIdx = Math.min(trackLut.n - 1, Math.max(0, Math.round(STATIONS[0].u * trackLut.n)));
    r.u = STATIONS[0].u;
    r.uVel = 0;
    r.x = initPose.x;
    r.z = initPose.z;
    r.headingYaw = initPose.yaw;
    r.steerFiltered = 0;
    r.nearestIdx = initIdx;
    r.inPitLane = false;
    r.pitT = PIT_BOX_T;
    r.pitSpeedMps = 0;
    r.pitServiceRemaining = 0;
    pitLaneGoalRef.current = 'none';
    r.driftSlip = 0;
    r.crashSpin = 0;
    r.crashLateral = 0;
    r.longAccel = 0;
    r.isBrakingNow = true;
    r.camInitialized = false;
    prevCarPosRef.current.set(initPose.x, initPose.y, initPose.z);
    for (let i = 0; i < 4; i++) {
      const h = wheelHolderRefs.current[i];
      if (h) h.position.x = (h.userData.baseX as number | undefined) ?? h.position.x;
    }
    crashClockRef.current = 0;
    r.lastStation = 'about';
    currentURef.current = STATIONS[0].u;
    uTargetRef.current = null;
    travelDirRef.current = 0;
    wheelDeltaRef.current = 0;
    targetSpeedMpsRef.current = NORMAL_MAX_MPS;
    inputRef.current.forward = false;
    inputRef.current.backward = false;

    const pilot = pilotRef.current;
    pilot.u = STATIONS[0].u;
    pilot.y = initPose.y;
    pilot.nearestIdx = initIdx;
    pilot.latOffset = 0;
    pilot.steerCmd = 0;
    pilot.throttleCmd = 0;
    pilot.brakeCmd = 1;
    pilot.optimalSpeedMps = BRAIN_AERO_TOP_SPEED_MPS;
    pilot.tx = initPose.tx;
    pilot.ty = initPose.ty;
    pilot.tz = initPose.tz;
    pilot.rx = initPose.rx;
    pilot.rz = initPose.rz;
    pilot.roadYaw = initPose.yaw;
    pilot.raysNorm.fill(1);

    if (carGroupRef.current) {
      carGroupRef.current.position.set(initPose.x, initPose.y, initPose.z);
      carGroupRef.current.rotation.set(0, initPose.yaw, 0);
    }
    if (bodyChassisRef.current) {
      bodyChassisRef.current.rotation.set(0, 0, 0);
      bodyChassisRef.current.position.y = 0;
    }
    if (flKnuckleRef.current) flKnuckleRef.current.rotation.y = 0;
    if (frKnuckleRef.current) frKnuckleRef.current.rotation.y = 0;

    onStationChange('about');
    onTelemetryUpdate(0, Math.round(STATIONS[0].u * 100), true, true, false, false, STATIONS[0].u, 0);
  }, [resetSignal, initPose, trackLut.n, pitLaneGoalRef, currentURef, uTargetRef, travelDirRef, wheelDeltaRef, targetSpeedMpsRef, inputRef, onStationChange, onTelemetryUpdate]);

  // Snap car right inside the Pit Stop Box on the side Pit Road whenever exiting Classic Website:
  // hold for 2.0s Pit Stop Tyre Change service, then automatically launch forward out of Pit Exit!
  useEffect(() => {
    if (pitExitSignal === 0) return;
    const r = railRef.current;
    r.inPitLane = true;
    r.pitT = PIT_BOX_T;
    r.pitSpeedMps = 0;
    r.pitServiceRemaining = PIT_SERVICE_SEC;
    r.u = PIT_STOP_SPEC.u;
    r.uVel = 0;
    r.driftSlip = 0;
    r.crashSpin = 0;
    r.crashLateral = 0;
    r.longAccel = 0;
    r.isBrakingNow = true;
    r.camInitialized = false;
    r.lastStation = 'pitstop';
    pitLaneGoalRef.current = 'pit_exit';
    currentURef.current = PIT_STOP_SPEC.u;
    uTargetRef.current = null;
    travelDirRef.current = 0;
    targetSpeedMpsRef.current = NORMAL_MAX_MPS;
    if (flKnuckleRef.current) flKnuckleRef.current.rotation.y = 0;
    if (frKnuckleRef.current) frKnuckleRef.current.rotation.y = 0;
    pitCurve.getPointAt(PIT_BOX_T, prevCarPosRef.current);
    onStationChange('pitstop');
    onTelemetryUpdate(0, Math.round(PIT_STOP_SPEC.u * 100), true, true, true, false, PIT_STOP_SPEC.u, PIT_BOX_T);
  }, [pitExitSignal, pitCurve, pitLaneGoalRef, currentURef, uTargetRef, travelDirRef, targetSpeedMpsRef, onStationChange, onTelemetryUpdate]);

  useFrame((_state, rawDelta) => {
    const dt = Math.min(rawDelta, 0.033);
    if (paused) return;

    // Runtime adaptive DPR governor: downshifts pixel ratio once if low/integrated GPU sustains < 21 FPS
    if (!dprDowngradedRef.current) {
      if (rawDelta > 0.048) {
        slowFramesRef.current += 1;
        if (slowFramesRef.current >= 45) {
          dprDowngradedRef.current = true;
          gl.setPixelRatio(Math.min(1, window.devicePixelRatio || 1));
        }
      } else {
        slowFramesRef.current = Math.max(0, slowFramesRef.current - 1);
      }
    }
    if (victoryActive) victoryClockRef.current += dt;
    if (crashPhase === 'crashed') crashClockRef.current += dt;

    const r = railRef.current;
    const input = inputRef.current;

    let activeOffset = 0;
    let activeHeadingDelta = 0;
    let signedSpeedMeters = 0;

    if (r.inPitLane && crashPhase !== 'crashed') {
      const prevSpeed = r.pitSpeedMps;
      const absPrev = Math.abs(prevSpeed);

      if (r.pitServiceRemaining > 0) {
        r.pitServiceRemaining = Math.max(0, r.pitServiceRemaining - dt);
        r.pitSpeedMps = 0;
        r.longAccel = 0;
        r.isBrakingNow = true;
      } else if (input.forward || input.backward) {
        if (pitLaneGoalRef.current === 'pit_stop') pitLaneGoalRef.current = 'none';
        const dir = input.forward ? 1 : -1;
        const accel = (dir < 0 && prevSpeed > 1) || (dir > 0 && prevSpeed < -1) ? 28.0 : absPrev < 10 ? 11.5 : 17.5;
        const nextSpeed = THREE.MathUtils.clamp(prevSpeed + dir * accel * dt, -PIT_MAX_MPS * 0.45, PIT_MAX_MPS);
        r.pitSpeedMps = nextSpeed;
        r.longAccel = (nextSpeed - prevSpeed) / Math.max(0.001, dt);
        r.isBrakingNow = (dir < 0 && prevSpeed > 1) || Math.abs(nextSpeed) < 1.1;
      } else if (pitLaneGoalRef.current === 'pit_stop') {
        const diffT = PIT_BOX_T - r.pitT;
        const distM = Math.abs(diffT) * pitCurveLength;
        if (distM < 1.1 && absPrev < 1.4) {
          r.pitT = PIT_BOX_T;
          r.pitSpeedMps = 0;
          r.longAccel = 0;
          r.isBrakingNow = true;
        } else {
          let cap = PIT_MAX_MPS;
          let zone = 0;
          if (distM <= 6.5) {
            cap = Math.max(1.6, Math.sqrt(2 * 13.0 * Math.max(0.2, distM)));
            zone = 3;
          } else if (distM <= 20.0) {
            cap = Math.sqrt(2 * 18.0 * Math.max(0.4, distM));
            zone = 2;
          } else if (distM <= 38.0) {
            cap = THREE.MathUtils.lerp(Math.sqrt(2 * 18.0 * 20.0), PIT_MAX_MPS, (distM - 20.0) / 18.0);
            zone = 1;
          }
          const targetSigned = Math.sign(diffT) * Math.min(PIT_MAX_MPS, cap);
          const diffSpd = targetSigned - prevSpeed;
          const isDecel = (Math.sign(diffT) > 0 && diffSpd < -0.25) || (Math.sign(diffT) < 0 && diffSpd > 0.25);
          const rate = isDecel ? (zone >= 3 ? 28.0 : zone === 2 ? 19.0 : 10.5) : absPrev < 10 ? 12.0 : 18.5;
          const step = Math.min(Math.abs(diffSpd), rate * dt);
          r.pitSpeedMps = THREE.MathUtils.clamp(prevSpeed + Math.sign(diffSpd) * step, -PIT_MAX_MPS, PIT_MAX_MPS);
          r.longAccel = (r.pitSpeedMps - prevSpeed) / Math.max(0.001, dt);
          r.isBrakingNow = isDecel && zone >= 2;
        }
      } else if (pitLaneGoalRef.current === 'pit_exit') {
        const accel = absPrev < 10 ? 12.5 : 21.0;
        const nextSpeed = Math.min(PIT_MAX_MPS, prevSpeed + accel * dt);
        r.pitSpeedMps = nextSpeed;
        r.longAccel = (nextSpeed - prevSpeed) / Math.max(0.001, dt);
        r.isBrakingNow = false;
      } else {
        const nextSpeed = prevSpeed * Math.exp(-3.0 * dt);
        r.pitSpeedMps = Math.abs(nextSpeed) < 0.35 ? 0 : nextSpeed;
        r.longAccel = (r.pitSpeedMps - prevSpeed) / Math.max(0.001, dt);
        r.isBrakingNow = Math.abs(r.pitSpeedMps) < 1.1;
      }

      r.pitT += (r.pitSpeedMps * dt) / pitCurveLength;
      if (r.pitT >= 1.0 && r.pitSpeedMps >= 0) {
        // Exact arc-length overshoot handoff back onto Main Road right before Contact (Station 06)
        const exitOvershootM = Math.max(0, (r.pitT - 1.0) * pitCurveLength);
        r.inPitLane = false;
        r.u = wrapUnit(PIT_EXIT_U + exitOvershootM / curveLength);
        r.uVel = r.pitSpeedMps / curveLength;
        currentURef.current = r.u;
        curve.getPointAt(r.u, scratchPos);
        curve.getTangentAt(r.u, scratchTan);
        r.x = scratchPos.x;
        r.z = scratchPos.z;
        r.headingYaw = Math.atan2(-scratchTan.x, -scratchTan.z);
        r.nearestIdx = Math.round(r.u * trackLut.n);
        if (pitLaneGoalRef.current === 'pit_exit') {
          const contactStation = STATIONS[STATIONS.length - 1];
          uTargetRef.current = contactStation.u;
          travelDirRef.current = 1;
          targetSpeedMpsRef.current = NORMAL_MAX_MPS;
        }
        pitLaneGoalRef.current = 'none';
      } else if (r.pitT <= 0.0 && r.pitSpeedMps < 0) {
        const backOvershootM = Math.max(0, -r.pitT * pitCurveLength);
        r.inPitLane = false;
        r.u = wrapUnit(PIT_ENTRY_U - backOvershootM / curveLength);
        r.uVel = r.pitSpeedMps / curveLength;
        curve.getPointAt(r.u, scratchPos);
        curve.getTangentAt(r.u, scratchTan);
        r.x = scratchPos.x;
        r.z = scratchPos.z;
        r.headingYaw = Math.atan2(-scratchTan.x, -scratchTan.z);
        r.nearestIdx = Math.round(r.u * trackLut.n);
        pitLaneGoalRef.current = 'none';
      } else {
        r.pitT = Math.max(0.0, Math.min(1.0, r.pitT));
      }
    }

    let usingFreeBrain = false;
    if (!r.inPitLane) {
      if (crashPhase === 'crashed') {
        uTargetRef.current = null;
        travelDirRef.current = 0;
        r.uVel *= Math.exp(-5.5 * dt);
        if (Math.abs(r.uVel) < 0.0005) r.uVel = 0;
        r.longAccel = 0;
        r.isBrakingNow = true;
        r.crashSpin = THREE.MathUtils.lerp(r.crashSpin, 2.75, 1 - Math.exp(-7.5 * dt));
        r.crashLateral = THREE.MathUtils.lerp(r.crashLateral, 3.05, 1 - Math.exp(-8.5 * dt));
        r.u = wrapUnit(r.u + r.uVel * dt);
        currentURef.current = r.u;
      } else {
        if (Math.abs(wheelDeltaRef.current) > 0.0001) {
          const stepDelta = THREE.MathUtils.clamp(wheelDeltaRef.current, -0.12, 0.12);
          wheelDeltaRef.current = 0;
          // Anchor from live car position whenever reversing scroll/swipe direction so backward never keeps pushing forward
          const reversingTargetDir =
            (stepDelta < 0 && travelDirRef.current === 1) ||
            (stepDelta > 0 && travelDirRef.current === -1);
          const base =
            !reversingTargetDir &&
            uTargetRef.current !== null &&
            Math.abs(shortestLoopDelta(uTargetRef.current, r.u)) <= 0.22
              ? uTargetRef.current
              : r.u;
          const candidate = wrapUnit(base + stepDelta);
          const offsetFromCar = THREE.MathUtils.clamp(
            shortestLoopDelta(candidate, r.u),
            -0.18,
            0.18
          );
          if (Math.abs(offsetFromCar) > 0.0005) {
            uTargetRef.current = wrapUnit(r.u + offsetFromCar);
            travelDirRef.current = offsetFromCar >= 0 ? 1 : -1;
            targetSpeedMpsRef.current = NORMAL_MAX_MPS;
          } else {
            uTargetRef.current = r.u;
            travelDirRef.current = 0;
          }
        }

        const prevSpeedMps = r.uVel * curveLength;
        const currentSpeedAbs = Math.abs(prevSpeedMps);
        const wantsManualReverse = input.backward && !input.forward;
        if (wantsManualReverse) {
          uTargetRef.current = null;
          travelDirRef.current = 0;
          wheelDeltaRef.current = 0;
        }
        const wantsReverseTarget =
          travelDirRef.current === -1 && uTargetRef.current !== null && !input.forward;
        const isReversingFlow =
          wantsManualReverse || wantsReverseTarget || prevSpeedMps < -0.15;

        if (!isReversingFlow) {
          usingFreeBrain = true;
          const isCompletelyParked =
            uTargetRef.current === null &&
            !input.forward &&
            !input.backward &&
            currentSpeedAbs < 0.05;

          if (!isCompletelyParked) {
            const pilot = runNeuralPilotFrame(
              trackLut,
              r.x,
              r.z,
              r.headingYaw,
              Math.max(0, prevSpeedMps),
              r.nearestIdx,
              pilotRef.current
            );
            r.nearestIdx = pilot.nearestIdx;
            r.u = pilot.u;
            currentURef.current = r.u;

            let nextSpeed = prevSpeedMps;
            let dockBlendDist = -1;

            if (input.forward) {
              uTargetRef.current = null;
              travelDirRef.current = 0;
              targetSpeedMpsRef.current = HYPER_MAX_MPS;
              const drag = 0.0028 * prevSpeedMps * prevSpeedMps;
              const enginePush = prevSpeedMps < 35.0 ? 28.0 : prevSpeedMps < 65.0 ? 24.0 : 19.0;
              const manualAccel = Math.max(4.0, enginePush - drag);
              // Think automatically according to road & turns: governed only by F1 corner grip
              const roadSafeCap = pilot.optimalSpeedMps;
              if (prevSpeedMps > roadSafeCap + 1.2) {
                const trailDecel = Math.min(prevSpeedMps - roadSafeCap, 36.0 * dt);
                nextSpeed = Math.max(0, prevSpeedMps - trailDecel);
                r.isBrakingNow = true;
              } else {
                nextSpeed = THREE.MathUtils.clamp(
                  prevSpeedMps + manualAccel * dt,
                  0,
                  roadSafeCap
                );
                r.isBrakingNow = nextSpeed < 1.1;
              }
              r.longAccel = (nextSpeed - prevSpeedMps) / Math.max(0.001, dt);
            } else if (uTargetRef.current !== null) {
              const rawShortest = shortestLoopDelta(uTargetRef.current, r.u);
              const forwardArc = ((uTargetRef.current - r.u) % 1 + 1) % 1;
              const err =
                forwardArc <= 0.02 || forwardArc >= 0.985 ? rawShortest : forwardArc;
              const distMeters = Math.abs(err) * curveLength;
              const justCrossed = forwardArc >= 0.996 && forwardArc <= 0.9999;

              if ((distMeters < 0.22 && currentSpeedAbs < 0.85) || justCrossed) {
                if (justCrossed) {
                  const finalU = uTargetRef.current;
                  curve.getPointAt(finalU, scratchPos);
                  curve.getTangentAt(finalU, scratchTan);
                  r.u = finalU;
                  currentURef.current = finalU;
                  r.x = THREE.MathUtils.lerp(r.x, scratchPos.x, 0.35);
                  r.z = THREE.MathUtils.lerp(r.z, scratchPos.z, 0.35);
                  r.headingYaw = wrapAngleRad(
                    r.headingYaw +
                      wrapAngleRad(Math.atan2(-scratchTan.x, -scratchTan.z) - r.headingYaw) * 0.45
                  );
                  updatePostStepTrackPose(trackLut, r.x, r.z, pilotRef.current);
                  r.nearestIdx = pilotRef.current.nearestIdx;
                }
                r.uVel = 0;
                r.longAccel = 0;
                r.isBrakingNow = true;
                nextSpeed = 0;
                uTargetRef.current = null;
                travelDirRef.current = 0;
                targetSpeedMpsRef.current = HYPER_MAX_MPS;
              } else {
                dockBlendDist = distMeters;
                // Uncapped speed governed strictly by Neural Brain road/corner perception + F1 aero physics
                const baseRoadMax = Math.min(HYPER_MAX_MPS, pilot.optimalSpeedMps);

                const isEnteringPit =
                  pitLaneGoalRef.current === 'pit_stop' &&
                  uTargetRef.current !== null &&
                  Math.abs(shortestLoopDelta(uTargetRef.current, PIT_ENTRY_U)) < 0.02;

                let distanceCapMps = baseRoadMax;
                let brakingZone = 0;
                if (isEnteringPit) {
                  if (distMeters <= 125.0) {
                    const pitTaper = THREE.MathUtils.clamp(distMeters / 125.0, 0, 1);
                    distanceCapMps = THREE.MathUtils.lerp(PIT_MAX_MPS * 0.96, baseRoadMax, pitTaper);
                    brakingZone = prevSpeedMps > PIT_MAX_MPS ? 2 : 0;
                  }
                } else if (distMeters <= 12.0) {
                  distanceCapMps =
                    distMeters <= 0.18 ? 0 : Math.sqrt(2 * 14.0 * Math.max(0, distMeters - 0.14));
                  brakingZone = 3;
                } else if (distMeters <= 52.0) {
                  distanceCapMps = Math.sqrt(2 * 26.0 * distMeters);
                  brakingZone = 2;
                } else if (distMeters <= 145.0) {
                  const liftT = (distMeters - 52.0) / 93.0;
                  const trailEntryMps = Math.sqrt(2 * 26.0 * 52.0);
                  distanceCapMps = THREE.MathUtils.lerp(
                    Math.min(baseRoadMax, trailEntryMps),
                    baseRoadMax,
                    liftT
                  );
                  brakingZone = 1;
                }

                const desiredSpeedAbs = Math.min(baseRoadMax, distanceCapMps);
                const speedDiff = desiredSpeedAbs - prevSpeedMps;
                if (speedDiff < -0.2) {
                  const decelMps2 =
                    brakingZone >= 3 ? 42.0 : brakingZone === 2 ? 34.0 : 24.0;
                  const step = Math.min(Math.abs(speedDiff), decelMps2 * dt);
                  nextSpeed = Math.max(0, prevSpeedMps - step);
                  r.isBrakingNow = brakingZone >= 1 || Math.abs(speedDiff) > 1.8;
                } else {
                  const drag = 0.0028 * prevSpeedMps * prevSpeedMps;
                  const enginePush =
                    currentSpeedAbs < 35.0 ? 28.0 : currentSpeedAbs < 65.0 ? 24.0 : 19.0;
                  const accelMps2 = Math.max(4.0, enginePush - drag);
                  const step = Math.min(Math.max(0, speedDiff), accelMps2 * dt);
                  nextSpeed = Math.min(HYPER_MAX_MPS, prevSpeedMps + step);
                  r.isBrakingNow = pilot.brakeCmd > 0.28;
                }
                r.longAccel = (nextSpeed - prevSpeedMps) / Math.max(0.001, dt);
              }
            } else {
              nextSpeed = prevSpeedMps * Math.exp(-2.8 * dt);
              if (Math.abs(nextSpeed) < 0.2) nextSpeed = 0;
              r.longAccel = (nextSpeed - prevSpeedMps) / Math.max(0.001, dt);
              r.isBrakingNow = nextSpeed < 1.1;
            }

            nextSpeed = THREE.MathUtils.clamp(nextSpeed, 0, HYPER_MAX_MPS);
            r.uVel = nextSpeed / curveLength;

            // Smooth filtered AI Neural Pilot steering + strict barrier clearance clamp
            r.steerFiltered +=
              (pilot.steerCmd - r.steerFiltered) * (1 - Math.exp(-8.5 * dt));
            const steerAngleRad =
              THREE.MathUtils.clamp(r.steerFiltered, -1, 1) * BRAIN_MAX_STEER_RAD;
            const avgSpd = 0.5 * (Math.max(0, prevSpeedMps) + nextSpeed);
            if (avgSpd > 0.05) {
              const yawRate = (avgSpd / BRAIN_WHEELBASE_M) * Math.tan(steerAngleRad);
              const midYaw = wrapAngleRad(r.headingYaw + 0.5 * yawRate * dt);
              r.headingYaw = wrapAngleRad(r.headingYaw + yawRate * dt);
              r.x -= Math.sin(midYaw) * avgSpd * dt;
              r.z -= Math.cos(midYaw) * avgSpd * dt;

              // Strict lateral tarmac clamp (1.75m center + 0.95m half-car = 2.70m, well clear of 4.35m barrier)
              const idxClamp = r.nearestIdx;
              const dcx = r.x - trackLut.xs[idxClamp];
              const dcz = r.z - trackLut.zs[idxClamp];
              const latClamp = dcx * trackLut.rxs[idxClamp] + dcz * trackLut.rzs[idxClamp];
              if (Math.abs(latClamp) > 1.75) {
                const corr = Math.sign(latClamp) * 1.75 - latClamp;
                r.x += trackLut.rxs[idxClamp] * corr;
                r.z += trackLut.rzs[idxClamp] * corr;
                const yawDiffClamp = wrapAngleRad(trackLut.yaws[idxClamp] - r.headingYaw);
                r.headingYaw = wrapAngleRad(r.headingYaw + yawDiffClamp * 0.35);
              }

              // Final 2.8m precision docking glide onto painted station plate (no discrete jump)
              if (dockBlendDist >= 0 && dockBlendDist < 2.8 && uTargetRef.current !== null) {
                curve.getPointAt(uTargetRef.current, scratchPos);
                curve.getTangentAt(uTargetRef.current, scratchTan);
                const targetYaw = Math.atan2(-scratchTan.x, -scratchTan.z);
                const dockW = (1 - dockBlendDist / 2.8) * (1 - Math.exp(-7.5 * dt));
                const alongTarget =
                  (r.x - scratchPos.x) * scratchTan.x + (r.z - scratchPos.z) * scratchTan.z;
                const idealX = scratchPos.x + scratchTan.x * alongTarget;
                const idealZ = scratchPos.z + scratchTan.z * alongTarget;
                r.x = THREE.MathUtils.lerp(r.x, idealX, dockW);
                r.z = THREE.MathUtils.lerp(r.z, idealZ, dockW);
                r.headingYaw = wrapAngleRad(
                  r.headingYaw + wrapAngleRad(targetYaw - r.headingYaw) * dockW
                );
              }

              // Lightweight O(1) track projection after step (no second raycast!)
              updatePostStepTrackPose(trackLut, r.x, r.z, pilotRef.current);
              r.nearestIdx = pilotRef.current.nearestIdx;
              r.u = pilotRef.current.u;
              currentURef.current = r.u;
            }
          } else {
            r.uVel = 0;
            r.longAccel = 0;
            r.isBrakingNow = true;
            r.steerFiltered += (0 - r.steerFiltered) * (1 - Math.exp(-8.0 * dt));
            updatePostStepTrackPose(trackLut, r.x, r.z, pilotRef.current);
            r.nearestIdx = pilotRef.current.nearestIdx;
            r.u = pilotRef.current.u;
            currentURef.current = r.u;
          }
        } else {
          // Smooth reverse 1-station step or manual reverse, continuous in (x, z, headingYaw) with zero jump
          const lookSign = -1;
          curve.getTangentAt(r.u, scratchTan);
          curve.getTangentAt(wrapUnit(r.u + lookSign * 0.024), scratchTanMid);
          curve.getTangentAt(wrapUnit(r.u + lookSign * 0.052), scratchTanFar);
          const midAngle = scratchTan.angleTo(scratchTanMid);
          const farAngle = scratchTanMid.angleTo(scratchTanFar);
          const upcomingCornerSeverity = THREE.MathUtils.clamp(
            Math.max(midAngle, farAngle * 0.85) / 0.68,
            0,
            1
          );
          const MAX_REVERSE_MPS = 24.0;
          if (input.forward && !input.backward) {
            const nextSpd = Math.min(0, prevSpeedMps + 72.0 * dt);
            r.uVel = nextSpd / curveLength;
            r.longAccel = (nextSpd - prevSpeedMps) / Math.max(0.001, dt);
            r.isBrakingNow = true;
          } else if (wantsManualReverse) {
            const revCap = -MAX_REVERSE_MPS;
            const revAccel = prevSpeedMps > 0 ? 72.0 : 26.0;
            const nextSpd = THREE.MathUtils.clamp(prevSpeedMps - revAccel * dt, revCap, HYPER_MAX_MPS);
            r.uVel = nextSpd / curveLength;
            r.longAccel = (nextSpd - prevSpeedMps) / Math.max(0.001, dt);
            r.isBrakingNow = prevSpeedMps > 0.2;
          } else if (travelDirRef.current === -1 && uTargetRef.current !== null) {
            if (prevSpeedMps > 0.25) {
              const nextSpd = Math.max(0, prevSpeedMps - 52.0 * dt);
              r.uVel = nextSpd / curveLength;
              r.longAccel = (nextSpd - prevSpeedMps) / Math.max(0.001, dt);
              r.isBrakingNow = true;
            } else {
              const rawShortest = shortestLoopDelta(uTargetRef.current, r.u);
              const backwardArc = ((r.u - uTargetRef.current) % 1 + 1) % 1;
              const err =
                backwardArc <= 0.02 || backwardArc >= 0.96 ? rawShortest : -backwardArc;
              const distMeters = Math.abs(err) * curveLength;
              const justCrossedRev = backwardArc >= 0.996 && backwardArc <= 0.9999;

              if ((distMeters < 0.22 && Math.abs(prevSpeedMps) < 0.85) || justCrossedRev) {
                r.u = uTargetRef.current;
                r.uVel = 0;
                r.longAccel = 0;
                r.isBrakingNow = true;
                uTargetRef.current = null;
                travelDirRef.current = 0;
              } else {
                const safeBrakeCap =
                  distMeters <= 0.18 ? 0 : Math.sqrt(2 * 10.5 * Math.max(0, distMeters - 0.14));
                const cap = Math.min(
                  MAX_REVERSE_MPS * (1 - upcomingCornerSeverity * 0.25),
                  safeBrakeCap
                );
                const desired = -cap;
                const diff = desired - prevSpeedMps;
                const decelRate = diff > 0 ? 34.0 : 20.0;
                const step = Math.min(Math.abs(diff), decelRate * dt);
                const nextSpd = prevSpeedMps + Math.sign(diff) * step;
                r.uVel = nextSpd / curveLength;
                r.longAccel = (nextSpd - prevSpeedMps) / Math.max(0.001, dt);
                r.isBrakingNow = diff > 0 || distMeters < 14;
              }
            }
          } else {
            // Smooth coast/brake to full stop when reverse input released
            const brakeStep = Math.min(
              Math.abs(prevSpeedMps),
              (input.forward || travelDirRef.current === 1 ? 56.0 : 26.0) * dt
            );
            const nextSpd =
              Math.abs(prevSpeedMps) < 0.25
                ? 0
                : prevSpeedMps - Math.sign(prevSpeedMps) * brakeStep;
            r.uVel = nextSpd / curveLength;
            r.longAccel = (nextSpd - prevSpeedMps) / Math.max(0.001, dt);
            r.isBrakingNow = true;
          }
          r.u = wrapUnit(r.u + r.uVel * dt);
          currentURef.current = r.u;
          curve.getPointAt(r.u, scratchPos);
          curve.getTangentAt(r.u, scratchTan);
          scratchRight.crossVectors(scratchTan, UP_VEC).normalize();
          const curLat =
            (r.x - scratchPos.x) * scratchRight.x + (r.z - scratchPos.z) * scratchRight.z;
          const nextLat = curLat * Math.exp(-3.2 * dt);
          r.x = scratchPos.x + scratchRight.x * nextLat;
          r.z = scratchPos.z + scratchRight.z * nextLat;
          const targetRevYaw = Math.atan2(-scratchTan.x, -scratchTan.z);
          r.headingYaw = wrapAngleRad(
            r.headingYaw + wrapAngleRad(targetRevYaw - r.headingYaw) * (1 - Math.exp(-8.5 * dt))
          );
          updatePostStepTrackPose(trackLut, r.x, r.z, pilotRef.current);
          r.nearestIdx = pilotRef.current.nearestIdx;
        }
      }

      // Zero-jerk arc-length continuous branch onto tangent-locked Pit Lane at PIT_ENTRY_U
      if (
        pitLaneGoalRef.current === 'pit_stop' &&
        r.u >= PIT_ENTRY_U &&
        r.u <= PIT_ENTRY_U + 0.018 &&
        r.uVel >= 0
      ) {
        const overshootMeters = Math.max(0, (r.u - PIT_ENTRY_U) * curveLength);
        r.inPitLane = true;
        r.pitT = Math.min(0.18, overshootMeters / pitCurveLength);
        r.pitSpeedMps = r.uVel * curveLength;
        r.uVel = 0;
        uTargetRef.current = null;
        travelDirRef.current = 0;
      }

      // Trigger barrier crash while approaching About Station after failed message transmission
      if (crashPhase === 'approaching' && r.u >= 0.004 && r.u < 0.045) {
        onTriggerCrash();
      }
    }

    if (r.inPitLane) {
      pitCurve.getPointAt(r.pitT, scratchPos);
      pitCurve.getTangentAt(r.pitT, scratchTan);
      const lookPit = Math.min(1, r.pitT + 9.0 / pitCurveLength);
      pitCurve.getTangentAt(lookPit, scratchTanAhead);
      signedSpeedMeters = r.pitSpeedMps;
      activeOffset = 0;
      r.u = PIT_ENTRY_U + (PIT_EXIT_U - PIT_ENTRY_U) * r.pitT;
      currentURef.current = r.u;
    } else if (usingFreeBrain) {
      const pilot = pilotRef.current;
      scratchPos.set(r.x, pilot.y, r.z);
      scratchTan.set(pilot.tx, pilot.ty, pilot.tz);
      const lookU = wrapUnit(r.u + 9.0 / curveLength);
      curve.getTangentAt(lookU, scratchTanAhead);
      signedSpeedMeters = r.uVel * curveLength;
      activeOffset = 0;
      activeHeadingDelta = 0;
    } else {
      curve.getPointAt(r.u, scratchPos);
      curve.getTangentAt(r.u, scratchTan);
      const lookU = wrapUnit(r.u + 9.0 / curveLength);
      curve.getTangentAt(lookU, scratchTanAhead);
      signedSpeedMeters = r.uVel * curveLength;
      const racingSample = sampleRacingLine(r.u);
      activeOffset = racingSample.offset;
      activeHeadingDelta = racingSample.headingDeltaRad;
    }

    scratchRight.crossVectors(scratchTan, UP_VEC).normalize();
    const speedMag = Math.abs(signedSpeedMeters);

    const turnSigned =
      (scratchTanAhead.x - scratchTan.x) * scratchRight.x +
      (scratchTanAhead.z - scratchTan.z) * scratchRight.z;
    const isHighSpeed = !r.inPitLane && speedMag >= 38.0;
    const speedFactor = isHighSpeed ? Math.min(1.0, (speedMag - 34.0) / 22.0) : 0;
    // Pure high-downforce mechanical grip: eliminate artificial lateral drift slip so car never crabs/drags sideways
    r.driftSlip += (0 - r.driftSlip) * (1 - Math.exp(-12.0 * dt));
    if (Math.abs(r.driftSlip) < 0.001) r.driftSlip = 0;

    const yaw = usingFreeBrain ? r.headingYaw : Math.atan2(-scratchTan.x, -scratchTan.z);
    const slopePitch = Math.asin(Math.max(-0.5, Math.min(0.5, scratchTan.y)));
    const isCrashing = crashPhase === 'crashed';

    const trackOffset = usingFreeBrain
      ? 0
      : isCrashing
        ? THREE.MathUtils.clamp(activeOffset + r.crashLateral, -3.2, 3.25)
        : 0;

    r.wheelSpin -= (signedSpeedMeters * dt) / WHEEL_RADIUS;
    r.distanceTravelled += speedMag * dt;

    // Smooth visual front-tyre steering angle (turns tyres smoothly with Ackermann response & zero flutter)
    const rawFrontSteer = usingFreeBrain
      ? r.steerFiltered * BRAIN_MAX_STEER_RAD * 0.72
      : THREE.MathUtils.clamp(-turnSigned * 0.85, -BRAIN_MAX_STEER_RAD, BRAIN_MAX_STEER_RAD);
    const frontSteerRad =
      (speedMag < 0.12 && !input.forward && !input.backward) || Math.abs(rawFrontSteer) < 0.004
        ? 0
        : THREE.MathUtils.clamp(rawFrontSteer, -BRAIN_MAX_STEER_RAD * 0.78, BRAIN_MAX_STEER_RAD * 0.78);

    if (carGroupRef.current) {
      if (!r.inPitLane && !isCrashing) {
        carGroupRef.current.position.set(r.x, scratchPos.y, r.z);
        carGroupRef.current.rotation.set(0, r.headingYaw - r.driftSlip, 0);
      } else {
        carGroupRef.current.position
          .copy(scratchPos)
          .addScaledVector(scratchRight, trackOffset);
        carGroupRef.current.rotation.set(
          0,
          yaw - activeHeadingDelta * 0.72 - r.driftSlip - r.crashSpin,
          0
        );
      }
    }

    // 2.0s Pit Crew Tyre Change sequence: air-jack lift, old tyres slide off, fresh tyres torque on, jack drop
    const isPitServicing = r.inPitLane && r.pitServiceRemaining > 0;
    let pitJackLift = 0;
    let pitWheelSlide = 0;
    if (isPitServicing) {
      const s = PIT_SERVICE_SEC - r.pitServiceRemaining; // 0.0 -> 2.0
      if (s < 0.22) {
        pitJackLift = Math.sin((s / 0.22) * (Math.PI * 0.5)) * 0.085;
      } else if (s < 1.62) {
        pitJackLift = 0.085;
      } else if (s < 1.9) {
        pitJackLift = Math.cos(((s - 1.62) / 0.28) * (Math.PI * 0.5)) * 0.085;
      } else {
        pitJackLift = -Math.sin(((s - 1.9) / 0.1) * Math.PI) * 0.016;
      }

      if (s >= 0.22 && s < 0.72) {
        const u = (s - 0.22) / 0.5;
        pitWheelSlide = u * u * (3 - 2 * u);
      } else if (s >= 0.72 && s < 0.92) {
        pitWheelSlide = 1;
        r.wheelSpin += dt * 16;
      } else if (s >= 0.92 && s < 1.48) {
        const u = 1 - (s - 0.92) / 0.56;
        pitWheelSlide = u * u * (3 - 2 * u);
      } else if (s >= 1.48 && s < 1.64) {
        r.wheelSpin -= dt * 18;
      }
    }

    if (bodyChassisRef.current) {
      const accelPitch = THREE.MathUtils.clamp(-r.longAccel * 0.00055, -0.015, 0.011);
      const pitch = isCrashing ? -0.09 : slopePitch + accelPitch;
      const roll = isCrashing
        ? 0.14
        : THREE.MathUtils.clamp(turnSigned * 0.38 * speedFactor, -0.052, 0.052);
      const heave =
        !isCrashing && speedMag > 1.0 ? Math.sin(r.distanceTravelled * 3.8) * 0.004 : 0;
      const suspensionBlend = 1 - Math.exp(-10 * dt);
      bodyChassisRef.current.rotation.x +=
        (pitch - bodyChassisRef.current.rotation.x) * suspensionBlend;
      bodyChassisRef.current.rotation.z +=
        (roll - bodyChassisRef.current.rotation.z) * suspensionBlend;
      bodyChassisRef.current.position.y = heave + pitJackLift;
    }

    // Rotate front steering knuckles (FL/FR) with subtle Ackermann inner-wheel lead
    const targetFlSteer = isPitServicing
      ? 0
      : frontSteerRad + (frontSteerRad > 0 ? 0.05 * frontSteerRad : 0);
    const targetFrSteer = isPitServicing
      ? 0
      : frontSteerRad + (frontSteerRad < 0 ? 0.05 * frontSteerRad : 0);
    const steerVisBlend = 1 - Math.exp(-10.0 * dt);
    if (flKnuckleRef.current) {
      flKnuckleRef.current.rotation.y +=
        (targetFlSteer - flKnuckleRef.current.rotation.y) * steerVisBlend;
    }
    if (frKnuckleRef.current) {
      frKnuckleRef.current.rotation.y +=
        (targetFrSteer - frKnuckleRef.current.rotation.y) * steerVisBlend;
    }

    for (let i = 0; i < 4; i++) {
      const ref = wheelSpinRefs.current[i];
      if (ref) ref.rotation.x = -r.wheelSpin;
      const holder = wheelHolderRefs.current[i];
      if (holder) {
        const baseX = (holder.userData.baseX as number | undefined) ?? 0;
        const slideOutX = (holder.userData.slideOutX as number | undefined) ?? 0;
        holder.position.x = baseX + slideOutX * pitWheelSlide;
      }
    }

    r.dustCooldown -= dt;
    const wetSprayActive = !isCrashing && atmosphere.rainIntensity > 0.2 && speedMag > 16.0;
    const pitGunSpark =
      isPitServicing &&
      ((PIT_SERVICE_SEC - r.pitServiceRemaining >= 0.25 &&
        PIT_SERVICE_SEC - r.pitServiceRemaining <= 0.55) ||
        (PIT_SERVICE_SEC - r.pitServiceRemaining >= 1.32 &&
          PIT_SERVICE_SEC - r.pitServiceRemaining <= 1.62));
    if (
      (isCrashing && crashClockRef.current < 2.2 && r.dustCooldown <= 0) ||
      (pitGunSpark && r.dustCooldown <= 0) ||
      (wetSprayActive && r.dustCooldown <= 0)
    ) {
      r.dustCooldown = pitGunSpark ? 0.022 : isCrashing ? 0.014 : 0.028;
      const tireTrackHalf = pitGunSpark ? 0.92 : isCrashing ? 0.65 : 0.56;
      const side = (dustCursorRef.current % 2 === 0 ? tireTrackHalf : -tireTrackHalf) + trackOffset;
      const axleFore = pitGunSpark ? (dustCursorRef.current % 4 < 2 ? 1.45 : -1.55) : isCrashing ? 0.2 : -2.15;
      const driftSlideVel = isCrashing
        ? (Math.random() - 0.5) * 2.4
        : pitGunSpark
          ? Math.sign(side) * (0.9 + Math.random() * 0.7)
          : (Math.random() - 0.5) * 0.25;
      const pt = dustPool[dustCursorRef.current];
      pt.x = scratchPos.x + scratchTan.x * axleFore + scratchRight.x * side;
      pt.y = scratchPos.y + (isCrashing ? 0.35 : pitGunSpark ? 0.28 : 0.13);
      pt.z = scratchPos.z + scratchTan.z * axleFore + scratchRight.z * side;
      pt.vx =
        (isCrashing ? (Math.random() - 0.5) * 1.8 : pitGunSpark ? 0 : -scratchTan.x * 1.4) +
        scratchRight.x * driftSlideVel;
      pt.vy = (isCrashing ? 1.65 : pitGunSpark ? 0.75 : 0.55) + Math.random() * 0.45;
      pt.vz =
        (isCrashing ? (Math.random() - 0.5) * 1.8 : pitGunSpark ? 0 : -scratchTan.z * 1.4) +
        scratchRight.z * driftSlideVel;
      pt.age = 0;
      pt.maxAge = isCrashing ? 0.85 : pitGunSpark ? 0.24 : 0.28;
      dustCursorRef.current = (dustCursorRef.current + 1) % dustCapacity;
    }

    if (dustMeshRef.current) {
      for (let i = 0; i < dustCapacity; i++) {
        const pt = dustPool[i];
        if (pt.age < pt.maxAge) {
          pt.age += dt;
          pt.x += pt.vx * dt;
          pt.y += pt.vy * dt;
          pt.z += pt.vz * dt;
          const growth = pt.maxAge > 0.4 ? 0.65 + (pt.age / pt.maxAge) * 0.45 : 0.34;
          const s = Math.max(0.001, (1 - pt.age / pt.maxAge * 0.72) * growth);
          scratchDummy.position.set(pt.x, pt.y, pt.z);
          scratchDummy.rotation.set(pt.age * 3, pt.age * 2, 0);
          scratchDummy.scale.set(s, s, s);
        } else {
          scratchDummy.position.set(0, -30, 0);
          scratchDummy.scale.set(0.001, 0.001, 0.001);
        }
        scratchDummy.updateMatrix();
        dustMeshRef.current.setMatrixAt(i, scratchDummy.matrix);
      }
      dustMeshRef.current.instanceMatrix.needsUpdate = true;
    }

    let matchedStation: StationId | null = null;
    if (r.inPitLane) {
      if (Math.abs(r.pitT - PIT_BOX_T) < 0.065) {
        matchedStation = 'pitstop';
      }
    } else {
      for (let i = 0; i < STATIONS.length; i++) {
        if (Math.abs(shortestLoopDelta(STATIONS[i].u, r.u)) < 0.009) {
          matchedStation = STATIONS[i].id;
          break;
        }
      }
    }
    if (matchedStation !== r.lastStation) {
      r.lastStation = matchedStation;
      onStationChange(matchedStation);
    }

    const speedRatio = Math.min(1, Math.abs(signedSpeedMeters) / HYPER_MAX_MPS);
    if (camera instanceof THREE.PerspectiveCamera) {
      const fovBoost =
        cameraMode === 'free'
          ? 4
          : cameraMode === 'tcam' || cameraMode === 'nose'
            ? 8
            : 10;
      const targetFov = baseFov + speedRatio * fovBoost;
      if (Math.abs(camera.fov - targetFov) > 0.05) {
        camera.fov = THREE.MathUtils.lerp(camera.fov, targetFov, 1 - Math.exp(-5 * dt));
        camera.updateProjectionMatrix();
      }
    }

    const isDockedAtStop =
      matchedStation !== null &&
      (r.inPitLane ? pitLaneGoalRef.current !== 'pit_exit' : uTargetRef.current === null) &&
      Math.abs(signedSpeedMeters) < 0.55 &&
      !input.forward &&
      !input.backward;

    const carYaw = !r.inPitLane && !isCrashing ? r.headingYaw : yaw - activeHeadingDelta * 0.72;
    scratchCarFwd.set(-Math.sin(carYaw), scratchTan.y, -Math.cos(carYaw)).normalize();
    scratchCarRight.set(Math.cos(carYaw), 0, -Math.sin(carYaw)).normalize();
    const carWorldX =
      !r.inPitLane && !isCrashing ? r.x : scratchPos.x + scratchRight.x * trackOffset;
    const carWorldY = scratchPos.y;
    const carWorldZ =
      !r.inPitLane && !isCrashing ? r.z : scratchPos.z + scratchRight.z * trackOffset;

    if (prevCamModeRef.current !== cameraMode) {
      camTransitionRef.current = 0.32;
    } else if (camTransitionRef.current > 0) {
      camTransitionRef.current = Math.max(0, camTransitionRef.current - dt);
    }

    const freeOrbitActive =
      cameraMode === 'free' && crashPhase !== 'crashed' && !victoryActive;

    scratchRight.crossVectors(scratchTan, UP_VEC).normalize();
    if (crashPhase === 'crashed') {
      const trauma = Math.exp(-crashClockRef.current * 3.8);
      const shakeX = Math.sin(crashClockRef.current * 44) * 0.28 * trauma;
      const shakeY = Math.cos(crashClockRef.current * 37) * 0.18 * trauma;
      scratchCamDesired
        .copy(scratchPos)
        .addScaledVector(scratchTan, -7.2)
        .addScaledVector(scratchRight, -1.6 + shakeX);
      scratchCamDesired.y = scratchPos.y + 2.4 + shakeY;

      scratchLookDesired
        .copy(scratchPos)
        .addScaledVector(scratchRight, 2.2)
        .addScaledVector(scratchTan, 0.8);
      scratchLookDesired.y = scratchPos.y + 0.65;
    } else if (victoryActive) {
      // Smooth slow cinema crane glide framing Ferrari F1-75, P1 Golden Trophy & Confetti at About!
      const t = Math.min(1, victoryClockRef.current / 4.2);
      const ease = t * t * (3 - 2 * t);
      const sideSweep = THREE.MathUtils.lerp(2.4, -2.1, ease);
      const backDist = THREE.MathUtils.lerp(7.8, 6.2, ease);
      scratchCamDesired
        .copy(scratchPos)
        .addScaledVector(scratchTan, -backDist)
        .addScaledVector(scratchRight, sideSweep);
      scratchCamDesired.y = scratchPos.y + THREE.MathUtils.lerp(2.55, 1.95, ease);

      scratchLookDesired
        .copy(scratchPos)
        .addScaledVector(scratchTan, 1.4)
        .addScaledVector(scratchRight, -0.5);
      scratchLookDesired.y = scratchPos.y + 1.05;
    } else if (freeOrbitActive) {
      if (orbitControlsRef.current) {
        if (prevCamModeRef.current !== 'free') {
          if (prevCamModeRef.current === 'tcam' || prevCamModeRef.current === 'nose') {
            camera.position
              .set(carWorldX, carWorldY + 2.6, carWorldZ)
              .addScaledVector(scratchCarFwd, -6.8)
              .addScaledVector(scratchCarRight, 2.6);
          }
          orbitControlsRef.current.target.set(carWorldX, carWorldY + 0.75, carWorldZ);
        } else {
          camera.position.x += carWorldX - prevCarPosRef.current.x;
          camera.position.y += carWorldY - prevCarPosRef.current.y;
          camera.position.z += carWorldZ - prevCarPosRef.current.z;
          orbitControlsRef.current.target.set(carWorldX, carWorldY + 0.75, carWorldZ);
        }
        orbitControlsRef.current.update();
      }
      scratchCurrentLook.set(carWorldX, carWorldY + 0.75, carWorldZ);
    } else if (cameraMode === 'tcam') {
      // Authentic Ferrari airbox TV Pod above Halo (TVCAM top Y=1.12m, Z=+0.35m) — strictly external
      scratchCamDesired
        .set(carWorldX, carWorldY + 1.24, carWorldZ)
        .addScaledVector(scratchCarFwd, -0.22);
      scratchLookDesired
        .set(carWorldX, carWorldY + 0.62, carWorldZ)
        .addScaledVector(scratchCarFwd, 14.0);
    } else if (cameraMode === 'nose') {
      // Front Wing Nosecone tip camera ahead of chassis tip (FWING ends at -2.543m) — never inside nose
      scratchCamDesired
        .set(carWorldX, carWorldY + 0.56, carWorldZ)
        .addScaledVector(scratchCarFwd, 2.58);
      scratchLookDesired
        .set(carWorldX, carWorldY + 0.44, carWorldZ)
        .addScaledVector(scratchCarFwd, 22.0);
    } else if (cameraMode === 'heli') {
      scratchCamDesired
        .copy(scratchPos)
        .addScaledVector(scratchTan, -15.5)
        .addScaledVector(scratchRight, 10.5);
      scratchCamDesired.y = scratchPos.y + 13.5;

      scratchLookDesired.copy(scratchPos).addScaledVector(scratchTanAhead, 6.0);
      scratchLookDesired.y = scratchPos.y + 0.8;
    } else if (isDockedAtStop && isDesktop) {
      // Shift look gently LEFT (-1.85m) so the entire Ferrari & 3D Exhibit remain cleanly framed on the RIGHT
      // while the compact Interactive Left TV Panel docks on the LEFT half without clipping the car!
      scratchCamDesired
        .copy(scratchPos)
        .addScaledVector(scratchTan, -8.2)
        .addScaledVector(scratchRight, -0.75);
      scratchCamDesired.y = scratchPos.y + 2.65;

      scratchLookDesired
        .copy(scratchPos)
        .addScaledVector(scratchTan, 3.6)
        .addScaledVector(scratchRight, -1.85);
      scratchLookDesired.y = scratchPos.y + 1.25;
    } else if (!isDesktop) {
      // Portrait mobile framing: center slightly higher and closer so the Ferrari F1 car sits
      // prominently in the open upper-center screen window above the bottom sheet & drive controls.
      const mobileBack = isDockedAtStop ? 6.8 : 7.4 + speedRatio * 1.1;
      const mobileHeight = isDockedAtStop ? 2.55 : 2.75;
      const mobileRight = isDockedAtStop ? 0.35 : 0.55;
      scratchCamDesired
        .copy(scratchPos)
        .addScaledVector(scratchTan, -mobileBack)
        .addScaledVector(scratchRight, mobileRight);
      scratchCamDesired.y = scratchPos.y + mobileHeight;

      scratchLookDesired
        .copy(scratchPos)
        .addScaledVector(scratchTanAhead, isDockedAtStop ? 0.6 : 2.4);
      scratchLookDesired.y = scratchPos.y + (isDockedAtStop ? -0.25 : 0.15);
    } else {
      scratchCamDesired
        .copy(scratchPos)
        .addScaledVector(scratchTan, -(8.4 + speedRatio * 1.4))
        .addScaledVector(scratchRight, 2.1);
      scratchCamDesired.y = scratchPos.y + 2.85;

      scratchLookDesired.copy(scratchPos).addScaledVector(scratchTanAhead, 9.5);
      scratchLookDesired.y = scratchPos.y + 0.78;
    }

    if (!freeOrbitActive) {
      if (!r.camInitialized) {
        camera.position.copy(scratchCamDesired);
        scratchCurrentLook.copy(scratchLookDesired);
        camera.lookAt(scratchCurrentLook);
        r.camInitialized = true;
      } else {
        // First co-move camera & look target by the car's frame displacement so speed (0..355 km/h)
        // causes ZERO translational lag on ANY camera angle, then blend smoothly for angle/turn changes!
        const cdx = carWorldX - prevCarPosRef.current.x;
        const cdy = carWorldY - prevCarPosRef.current.y;
        const cdz = carWorldZ - prevCarPosRef.current.z;
        camera.position.x += cdx;
        camera.position.y += cdy;
        camera.position.z += cdz;
        scratchCurrentLook.x += cdx;
        scratchCurrentLook.y += cdy;
        scratchCurrentLook.z += cdz;

        const isRigidOnboard = cameraMode === 'tcam' || cameraMode === 'nose';
        if (isRigidOnboard && camTransitionRef.current <= 0 && !victoryActive && crashPhase !== 'crashed') {
          camera.position.copy(scratchCamDesired);
          scratchCurrentLook.copy(scratchLookDesired);
        } else {
          const blendRate =
            isRigidOnboard
              ? 18.0
              : cameraMode === 'heli'
                ? 6.0
                : isDockedAtStop
                  ? 4.2
                  : 7.5;
          const camBlend = 1 - Math.exp(-blendRate * dt);
          camera.position.lerp(scratchCamDesired, camBlend);
          scratchCurrentLook.lerp(scratchLookDesired, camBlend);
        }
        camera.lookAt(scratchCurrentLook);
      }
    }
    prevCarPosRef.current.set(carWorldX, carWorldY, carWorldZ);
    prevCamModeRef.current = cameraMode;

    if (sunLightRef.current) {
      sunLightRef.current.position.set(scratchPos.x + 28, scratchPos.y + 34, scratchPos.z - 22);
      sunLightRef.current.target.position.copy(scratchPos);
      sunLightRef.current.target.updateMatrixWorld();
    }

    if (rainMeshRef.current && atmosphere.rainIntensity > 0) {
      const windX = -3.2 * atmosphere.rainIntensity;
      for (let i = 0; i < rainCount; i++) {
        const drop = rainPool[i];
        drop.y -= drop.speed * dt;
        drop.x += windX * dt;
        if (drop.y < -0.5) {
          drop.y = 15 + (i % 5);
          drop.x = ((i * 37) % 38) - 19;
        }
        scratchDummy.position.set(scratchPos.x + drop.x, scratchPos.y + drop.y, scratchPos.z + drop.z);
        scratchDummy.rotation.set(0, 0, -0.14);
        scratchDummy.scale.set(1, atmosphere.rainIntensity, 1);
        scratchDummy.updateMatrix();
        rainMeshRef.current.setMatrixAt(i, scratchDummy.matrix);
      }
      rainMeshRef.current.instanceMatrix.needsUpdate = true;
    }

    r.telemetryClock += dt;
    if (r.telemetryClock >= telemetryIntervalSec) {
      r.telemetryClock = 0;
      const pct = Math.max(0, Math.min(100, Math.round(r.u * 100)));
      const kmh = Math.round(Math.abs(signedSpeedMeters) * 3.6);
      const nearFork = !r.inPitLane && r.u >= PIT_ENTRY_U - 0.048 && r.u <= PIT_ENTRY_U + 0.004;
      const quantU = Math.round(r.u * 400) / 400;
      const quantPitT = Math.round(r.pitT * 100) / 100;
      onTelemetryUpdate(
        kmh,
        pct,
        isDockedAtStop,
        r.isBrakingNow,
        r.inPitLane,
        nearFork,
        quantU,
        quantPitT
      );
    }
  });

  return (
    <>
      <color attach="background" args={[atmosphere.skyColor]} />
      <fog
        attach="fog"
        args={[atmosphere.fogColor, atmosphere.fogNear, atmosphere.fogFar]}
      />

      {atmosphere.isDaylightUI ? (
        <>
          <Sky
            distance={520}
            sunPosition={atmosphere.sunPos}
            turbidity={atmosphere.turbidity}
            rayleigh={atmosphere.rayleigh}
            mieCoefficient={atmosphere.mieCoefficient}
            mieDirectionalG={0.92}
          />
          {atmosphere.showSunDisc && (
            <group position={atmosphere.sunPos}>
              <mesh>
                <sphereGeometry args={[7.5, 24, 24]} />
                <meshBasicMaterial color={atmosphere.sunColor} fog={false} />
              </mesh>
              <mesh>
                <sphereGeometry args={[14.0, 24, 24]} />
                <meshBasicMaterial color={atmosphere.sunColor} transparent opacity={0.26} fog={false} />
              </mesh>
            </group>
          )}
        </>
      ) : (
        <>
          {starCount > 0 && atmosphere.showStars && (
            <Stars
              radius={190}
              depth={90}
              count={starCount}
              factor={4.0}
              saturation={0.25}
              fade
              speed={0.25}
            />
          )}
          <group position={atmosphere.sunPos}>
            <mesh>
              <sphereGeometry args={[5.2, 24, 24]} />
              <meshBasicMaterial color="#f0f9ff" fog={false} />
            </mesh>
            <mesh>
              <sphereGeometry args={[9.5, 24, 24]} />
              <meshBasicMaterial color="#bae6fd" transparent opacity={0.18} fog={false} />
            </mesh>
          </group>
        </>
      )}

      {/* Stable neutral studio IBL environment guarded so fallback lighting always holds */}
      <SceneErrorBoundary fallback={null}>
        <Environment resolution={envResolution} frames={1}>
          <Lightformer
            form="rect"
            intensity={1.85}
            color="#f8fafc"
            position={[0, 16, 0]}
            rotation={[Math.PI / 2, 0, 0]}
            scale={[40, 40, 1]}
          />
          <Lightformer
            form="rect"
            intensity={1.35}
            color="#fef3c7"
            position={[-18, 8, 14]}
            rotation={[0, Math.PI / 3, 0]}
            scale={[22, 12, 1]}
          />
          <Lightformer
            form="rect"
            intensity={1.25}
            color="#bae6fd"
            position={[18, 9, -14]}
            rotation={[0, -Math.PI / 3, 0]}
            scale={[22, 12, 1]}
          />
        </Environment>
      </SceneErrorBoundary>

      <ambientLight intensity={atmosphere.ambientIntensity} color={atmosphere.ambientColor} />
      <hemisphereLight
        args={[atmosphere.hemiSky, atmosphere.hemiGround, atmosphere.hemiIntensity]}
      />
      <directionalLight
        ref={sunLightRef}
        position={[28, 34, -22]}
        intensity={atmosphere.sunIntensity}
        color={atmosphere.sunColor}
        castShadow={shadowsEnabled}
        shadow-mapSize-width={shadowResolution}
        shadow-mapSize-height={shadowResolution}
        shadow-camera-near={4}
        shadow-camera-far={120}
        shadow-camera-left={-38}
        shadow-camera-right={38}
        shadow-camera-top={38}
        shadow-camera-bottom={-38}
        shadow-bias={-0.0004}
      />

      <WorldLandmarks
        curve={curve}
        pitCurve={pitCurve}
        isNight={atmosphere.lightsOn}
        wetRoad={atmosphere.wetRoad}
        activeStationId={activeStationId}
        loadSceneryProps={loadSceneryProps}
      />

      {atmosphere.rainIntensity > 0 && (
        <instancedMesh ref={rainMeshRef} args={[undefined, undefined, rainCount]}>
          <boxGeometry args={[0.025, 0.72, 0.025]} />
          <meshBasicMaterial color="#cbd5e1" transparent opacity={0.48} />
        </instancedMesh>
      )}

      <instancedMesh ref={dustMeshRef} args={[undefined, undefined, dustCapacity]}>
        <icosahedronGeometry args={[0.16, 0]} />
        <meshStandardMaterial
          color="#e2e8f0"
          roughness={0.96}
          transparent
          opacity={0.58}
        />
      </instancedMesh>

      <F1Car
        carGroupRef={carGroupRef}
        bodyChassisRef={bodyChassisRef}
        flKnuckleRef={flKnuckleRef}
        frKnuckleRef={frKnuckleRef}
        wheelSpinRefs={wheelSpinRefs}
        wheelHolderRefs={wheelHolderRefs}
        isBraking={isBraking}
        isNight={atmosphere.lightsOn}
        lightweightCar={lightweightCar}
      />

      {cameraMode === 'free' && !victoryActive && crashPhase !== 'crashed' && (
        <OrbitControls
          ref={orbitControlsRef}
          makeDefault
          target={[prevCarPosRef.current.x, prevCarPosRef.current.y + 0.75, prevCarPosRef.current.z]}
          enableDamping
          dampingFactor={0.08}
          enablePan={false}
          minDistance={3.2}
          maxDistance={42}
          minPolarAngle={0.08}
          maxPolarAngle={Math.PI * 0.465}
        />
      )}

      <VictoryCelebration3D
        active={victoryActive}
        carPosition={victoryPos}
        carYaw={victoryYaw}
      />
    </>
  );
});

const STATION_ICONS: Record<StationId, React.FC<{ className?: string }>> = {
  about: User,
  research: BookOpen,
  education: GraduationCap,
  experience: Briefcase,
  projects: Layers,
  contact: Radio,
  pitstop: Flag,
};

interface SceneErrorBoundaryProps {
  fallback: React.ReactNode;
  onError?: () => void;
  children: React.ReactNode;
}

class SceneErrorBoundary extends Component<
  SceneErrorBoundaryProps,
  { hasError: boolean }
> {
  constructor(props: SceneErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false };
  }
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  componentDidCatch() {
    this.props.onError?.();
  }
  render() {
    return this.state.hasError ? this.props.fallback : this.props.children;
  }
}

interface BootSnapshot {
  progress: number;
  loaded: number;
  total: number;
  active: boolean;
  seenActive: boolean;
  framesRendered: number;
}

const SceneBootBridge: React.FC<{
  onSnapshot: (snap: BootSnapshot) => void;
}> = ({ onSnapshot }) => {
  const { progress, loaded, total, active } = useProgress();
  const seenActiveRef = useRef(false);
  const framesRef = useRef(0);
  const lastKeyRef = useRef('');

  useFrame(() => {
    if (framesRef.current < 4) {
      framesRef.current += 1;
      if (framesRef.current === 2) {
        onSnapshot({
          progress,
          loaded,
          total,
          active,
          seenActive: seenActiveRef.current,
          framesRendered: framesRef.current,
        });
      }
    }
  });

  useEffect(() => {
    if (active) seenActiveRef.current = true;
    const key = `${Math.round(progress)}-${loaded}-${total}-${active}-${seenActiveRef.current}-${framesRef.current}`;
    if (key !== lastKeyRef.current) {
      lastKeyRef.current = key;
      onSnapshot({
        progress,
        loaded,
        total,
        active,
        seenActive: seenActiveRef.current,
        framesRendered: framesRef.current,
      });
    }
  }, [progress, loaded, total, active, onSnapshot]);

  return null;
};

const MedTechRoverWorld: React.FC<MedTechRoverWorldProps> = ({
  isOpen,
  onSelectProject,
  isModalOpen = false,
  onSceneReady,
  onReplayBoot,
  onEnterPitStop,
  pitExitSignal = 0,
}) => {
  const profile = useMemo(() => getDeviceProfile(), []);
  const journeyCurve = useMemo(() => createJourneyCurve(), []);
  const pitCurve = useMemo(() => createPitLaneCurve(journeyCurve), [journeyCurve]);

  const [activeStationId, setActiveStationId] = useState<StationId | null>('about');
  const [isExpanded, setIsExpanded] = useState<boolean>(false);
  const [leftTvMinimized, setLeftTvMinimized] = useState<boolean>(false);
  const [mobileSheetMinimized, setMobileSheetMinimized] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth < 768 : false
  );
  const [sectorMenuOpen, setSectorMenuOpen] = useState<boolean>(false);
  const sectorMenuRef = useRef<HTMLDivElement | null>(null);
  const [timeMenuOpen, setTimeMenuOpen] = useState<boolean>(false);
  const [timePreset, setTimePreset] = useState<TimeOfDayPresetId>('auto');
  const timeMenuRef = useRef<HTMLDivElement | null>(null);
  const [cameraMode, setCameraMode] = useState<CameraAngleId>('chase');
  const [cameraMenuOpen, setCameraMenuOpen] = useState<boolean>(false);
  const cameraMenuRef = useRef<HTMLDivElement | null>(null);
  const [showTour, setShowTour] = useState<boolean>(false);
  const [systemTime, setSystemTime] = useState(() => getSystemTimeSnapshot());
  const [indiaWeather, setIndiaWeather] = useState<IndiaWeatherState>(() =>
    getFallbackIndiaWeather(systemTime.month, systemTime.decimalHour)
  );
  const [telemetry, setTelemetry] = useState({
    speedKmh: 0,
    lapPct: 2,
    isDocked: true,
    isBraking: true,
    inPitLane: false,
    nearPitFork: false,
    carU: STATIONS[0].u,
    carPitT: 0,
  });
  const [pitArmedUi, setPitArmedUi] = useState(false);
  const [victory, setVictory] = useState<{ phase: SubmitSequencePhase; senderName: string }>({
    phase: 'idle',
    senderName: '',
  });
  const victoryTimerRef = useRef<number | null>(null);
  const victoryLaunchTimerRef = useRef<number | null>(null);
  const [resetSignal, setResetSignal] = useState(0);

  const bootTargetRef = useRef<BootSnapshot>({
    progress: 0,
    loaded: 0,
    total: 0,
    active: false,
    seenActive: false,
    framesRendered: 0,
  });
  const glReadyRef = useRef(false);
  const bootCompletedRef = useRef(false);
  const glCleanupRef = useRef<(() => void) | null>(null);
  const [webglLost, setWebglLost] = useState(false);
  const [canvasRetryKey, setCanvasRetryKey] = useState(0);

  useEffect(() => {
    return () => {
      glCleanupRef.current?.();
      glCleanupRef.current = null;
    };
  }, []);

  const handleSceneBootSnapshot = useCallback((snap: BootSnapshot) => {
    bootTargetRef.current = snap;
  }, []);

  const handleReplayBoot = useCallback(() => {
    onReplayBoot?.();
  }, [onReplayBoot]);

  useEffect(() => {
    const mountedAt = performance.now();
    const tick = window.setInterval(() => {
      if (bootCompletedRef.current) return;
      const elapsed = performance.now() - mountedAt;
      const snap = bootTargetRef.current;

      // Surface WebGL fallback cleanly if GPU context fails to initialize rather than leaving a blank dark void
      if (elapsed >= 4500 && !glReadyRef.current) {
        bootCompletedRef.current = true;
        window.clearInterval(tick);
        setWebglLost(true);
        onSceneReady?.();
        return;
      }

      const assetsDone =
        (snap.seenActive && !snap.active && snap.loaded >= snap.total) ||
        (!snap.active && snap.loaded > 0 && snap.progress >= 99) ||
        (!snap.active && snap.total === 0 && elapsed >= 650) ||
        elapsed >= 2600;
      const gpuDone = glReadyRef.current && snap.framesRendered >= 2;
      const domDone =
        typeof document === 'undefined' || document.readyState === 'complete';

      if ((assetsDone && gpuDone && domDone) || elapsed >= 7500) {
        bootCompletedRef.current = true;
        window.clearInterval(tick);
        onSceneReady?.();
        try {
          if (window.localStorage.getItem('ak_f1_tour_seen') !== '1') {
            window.setTimeout(() => setShowTour(true), 850);
          }
        } catch {
          // Ignore storage restrictions in private browsing
        }
      }
    }, 80);

    return () => window.clearInterval(tick);
  }, [onSceneReady]);

  const handleCloseTour = useCallback(() => {
    setShowTour(false);
    try {
      window.localStorage.setItem('ak_f1_tour_seen', '1');
    } catch {
      // Ignore storage restrictions
    }
  }, []);

  const [isTabVisible, setIsTabVisible] = useState(
    typeof document !== 'undefined' ? !document.hidden : true
  );
  const [viewport, setViewport] = useState(() => ({
    w: typeof window !== 'undefined' ? window.innerWidth : 1280,
    h: typeof window !== 'undefined' ? window.innerHeight : 800,
  }));

  useEffect(() => {
    const onResize = () => setViewport({ w: window.innerWidth, h: window.innerHeight });
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  // Side console & horizontal FOV layout activate only on landscape screens >= 1024px;
  // iPad/tablet portrait (e.g. 768x1024, 820x1180, 1024x1366) uses centered car + compact bottom card.
  const isDesktop = viewport.w >= 1024 && viewport.w >= viewport.h * 1.12;
  const viewportAspect = viewport.h > 0 ? viewport.w / viewport.h : 1.6;
  const baseFov =
    viewportAspect < 0.85
      ? 56
      : viewportAspect < 1.15
        ? 52
        : viewportAspect < 1.45
          ? 46
          : 42;

  useEffect(() => {
    const syncSystemClock = () => {
      const next = getSystemTimeSnapshot();
      setSystemTime((prev) =>
        prev.formatted === next.formatted &&
        Math.floor(prev.decimalHour * 60) === Math.floor(next.decimalHour * 60) &&
        prev.month === next.month
          ? prev
          : next
      );
    };
    const onVisibility = () => {
      if (!document.hidden) syncSystemClock();
    };
    const id = window.setInterval(syncSystemClock, 2000);
    window.addEventListener('focus', syncSystemClock);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.clearInterval(id);
      window.removeEventListener('focus', syncSystemClock);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, []);

  useEffect(() => {
    if (!timeMenuOpen && !cameraMenuOpen && !sectorMenuOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Node;
      if (timeMenuRef.current && !timeMenuRef.current.contains(target)) {
        setTimeMenuOpen(false);
      }
      if (cameraMenuRef.current && !cameraMenuRef.current.contains(target)) {
        setCameraMenuOpen(false);
      }
      if (sectorMenuRef.current && !sectorMenuRef.current.contains(target)) {
        setSectorMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setTimeMenuOpen(false);
        setCameraMenuOpen(false);
        setSectorMenuOpen(false);
      }
    };
    document.addEventListener('pointerdown', onPointerDown, true);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown, true);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [timeMenuOpen, cameraMenuOpen, sectorMenuOpen]);

  const activeCameraOption = useMemo(
    () => CAMERA_OPTIONS.find((c) => c.id === cameraMode) ?? CAMERA_OPTIONS[0],
    [cameraMode]
  );

  useEffect(() => {
    let active = true;
    const loadWeather = () => {
      const snap = getSystemTimeSnapshot();
      void fetchLiveIndiaWeather(snap.month, snap.decimalHour).then((w) => {
        if (active) setIndiaWeather(w);
      });
    };
    loadWeather();
    const id = window.setInterval(loadWeather, 600000);
    return () => {
      active = false;
      window.clearInterval(id);
    };
  }, []);

  const activePreset = useMemo(
    () => TIME_OF_DAY_PRESETS.find((p) => p.id === timePreset) ?? null,
    [timePreset]
  );

  const effectiveTime = useMemo(
    () => (activePreset ? getSystemTimeSnapshot(activePreset.decimalHour) : systemTime),
    [activePreset, systemTime]
  );

  const atmosphere = useMemo(
    () => computeIndiaAtmosphere(effectiveTime, indiaWeather),
    [effectiveTime, indiaWeather]
  );
  const isNight = !atmosphere.isDaylightUI;

  const inputRef = useRef<RailDriveInput>({
    forward: false,
    backward: false,
  });
  const uTargetRef = useRef<number | null>(null);
  const travelDirRef = useRef<1 | -1 | 0>(0);
  const currentURef = useRef<number>(STATIONS[0].u);
  const targetSpeedMpsRef = useRef<number>(NORMAL_MAX_MPS);
  const wheelDeltaRef = useRef<number>(0);
  const pitLaneGoalRef = useRef<PitLaneGoal>('none');

  const clearVictoryTimers = useCallback(() => {
    if (victoryLaunchTimerRef.current !== null) {
      window.clearTimeout(victoryLaunchTimerRef.current);
      victoryLaunchTimerRef.current = null;
    }
    if (victoryTimerRef.current !== null) {
      window.clearTimeout(victoryTimerRef.current);
      victoryTimerRef.current = null;
    }
  }, []);

  const setInputFlag = useCallback(
    (key: keyof RailDriveInput, pressed: boolean) => {
      if (pressed) {
        clearVictoryTimers();
        setSectorMenuOpen(false);
        setVictory((v) => (v.phase !== 'idle' ? { phase: 'idle', senderName: '' } : v));
      }
      inputRef.current[key] = pressed;
    },
    [clearVictoryTimers]
  );

  const pendingPitEnterRef = useRef(false);
  const [pitExitPhase, setPitExitPhase] = useState<'idle' | 'tyre_swap' | 'launch'>('idle');
  const [pitServiceSecLeft, setPitServiceSecLeft] = useState<number>(PIT_SERVICE_SEC);

  const handleStationChange = useCallback(
    (stationId: StationId | null) => {
      setActiveStationId(stationId);
      if (stationId) {
        const navAct = (
          navigator as Navigator & { userActivation?: { hasBeenActive?: boolean } }
        ).userActivation;
        if (
          navAct?.hasBeenActive &&
          typeof navigator !== 'undefined' &&
          typeof navigator.vibrate === 'function'
        ) {
          try {
            navigator.vibrate(8);
          } catch {
            // Ignore vibration restriction
          }
        }
        setLeftTvMinimized(false);
        setMobileSheetMinimized(false);
        if (stationId === 'pitstop' && pendingPitEnterRef.current) {
          pendingPitEnterRef.current = false;
          window.setTimeout(() => {
            onEnterPitStop?.();
          }, 240);
        }
      } else {
        setIsExpanded(false);
      }
    },
    [onEnterPitStop]
  );

  const handleTelemetryUpdate = useCallback(
    (
      speedKmh: number,
      lapPct: number,
      isDocked: boolean,
      isActivelyBraking: boolean,
      inPitLane: boolean,
      nearPitFork: boolean,
      carU: number,
      carPitT: number
    ) => {
      setTelemetry((prev) =>
        prev.speedKmh === speedKmh &&
        prev.lapPct === lapPct &&
        prev.isDocked === isDocked &&
        prev.isBraking === isActivelyBraking &&
        prev.inPitLane === inPitLane &&
        prev.nearPitFork === nearPitFork &&
        prev.carU === carU &&
        prev.carPitT === carPitT
          ? prev
          : {
              speedKmh,
              lapPct,
              isDocked,
              isBraking: isActivelyBraking,
              inPitLane,
              nearPitFork,
              carU,
              carPitT,
            }
      );
      if (!nearPitFork && pitLaneGoalRef.current !== 'pit_stop') {
        setPitArmedUi(false);
      }
    },
    []
  );

  // Strict F1 circuit rule: max 1 station back (-1); any other jump drives strictly FORWARD around the full circuit.
  const goToStation = useCallback(
    (station: StationSpec, forceOverdrive = false, keepVictory = false) => {
      // If driving toward Main Road station while parked inside side Pit Lane, release through Pit Exit first
      if (station.id !== 'pitstop') {
        pitLaneGoalRef.current = telemetry.inPitLane ? 'pit_exit' : 'none';
        setPitArmedUi(false);
        pendingPitEnterRef.current = false;
      }
      const n = STATIONS.length;
      const targetIdx = STATIONS.findIndex((s) => s.id === station.id);

      if (activeStationId && activeStationId !== 'pitstop' && targetIdx >= 0) {
        const currentIdx = STATIONS.findIndex((s) => s.id === activeStationId);
        const forwardSteps = (targetIdx - currentIdx + n) % n;
        const backwardSteps = (currentIdx - targetIdx + n) % n;

        if (targetIdx === currentIdx) {
          travelDirRef.current = 0;
          targetSpeedMpsRef.current = NORMAL_MAX_MPS;
        } else if (backwardSteps === 1 && !forceOverdrive) {
          travelDirRef.current = -1;
          targetSpeedMpsRef.current = NORMAL_MAX_MPS;
        } else {
          travelDirRef.current = 1;
          targetSpeedMpsRef.current =
            forceOverdrive || forwardSteps >= 2 ? HYPER_MAX_MPS : NORMAL_MAX_MPS;
        }
      } else {
        const uNow = currentURef.current;
        const forwardArc = ((station.u - uNow) % 1 + 1) % 1;
        const backwardArc = ((uNow - station.u) % 1 + 1) % 1;
        if (!forceOverdrive && backwardArc > 0.005 && backwardArc <= 0.35) {
          travelDirRef.current = -1;
          targetSpeedMpsRef.current = NORMAL_MAX_MPS;
        } else {
          travelDirRef.current = 1;
          targetSpeedMpsRef.current =
            forceOverdrive || forwardArc >= 0.24 ? HYPER_MAX_MPS : NORMAL_MAX_MPS;
        }
      }

      if (!keepVictory) {
        clearVictoryTimers();
        setVictory((v) => (v.phase !== 'idle' ? { phase: 'idle', senderName: '' } : v));
      }
      setSectorMenuOpen(false);
      setCameraMenuOpen(false);
      setTimeMenuOpen(false);
      setIsExpanded(false);
      setLeftTvMinimized(false);
      setMobileSheetMinimized(false);
      uTargetRef.current = station.u;
    },
    [activeStationId, telemetry.inPitLane, clearVictoryTimers]
  );

  // Open Classic Website directly without driving into Pit Lane first
  const handleDirectClassicSite = useCallback(() => {
    setSectorMenuOpen(false);
    setCameraMenuOpen(false);
    setTimeMenuOpen(false);
    pendingPitEnterRef.current = false;
    onEnterPitStop?.();
  }, [onEnterPitStop]);

  // Trigger Pit Stop: if already parked inside Pit Box on side road, open Classic Website right away;
  // otherwise drive to PIT_ENTRY_U, peel RIGHT into the C-shaped Pit Lane, park in Pit Box, and open Classic Website.
  const handleTriggerClassicPitStop = useCallback(() => {
    setSectorMenuOpen(false);
    setCameraMenuOpen(false);
    setTimeMenuOpen(false);
    if (activeStationId === 'pitstop' && telemetry.isDocked) {
      pendingPitEnterRef.current = false;
      onEnterPitStop?.();
      return;
    }
    pendingPitEnterRef.current = true;
    pitLaneGoalRef.current = 'pit_stop';
    setPitArmedUi(true);
    if (!telemetry.inPitLane) {
      goToStation({ ...PIT_STOP_SPEC, u: PIT_ENTRY_U }, true);
    }
  }, [activeStationId, telemetry.isDocked, telemetry.inPitLane, onEnterPitStop, goToStation]);

  // Pit Exit Release: when exiting Classic Website, hold in Pit Box for 2.0s Pit Stop Tyre Change
  // then show Green Light and launch smoothly out of Pit Lane back onto Main Road toward Contact.
  useEffect(() => {
    if (pitExitSignal === 0) return;
    pendingPitEnterRef.current = false;
    setPitArmedUi(false);
    setPitExitPhase('tyre_swap');
    setPitServiceSecLeft(PIT_SERVICE_SEC);

    const startedAt = performance.now();
    const tick = window.setInterval(() => {
      const rem = Math.max(0, PIT_SERVICE_SEC - (performance.now() - startedAt) / 1000);
      setPitServiceSecLeft(rem);
    }, 50);

    const tLaunch = window.setTimeout(() => {
      window.clearInterval(tick);
      setPitServiceSecLeft(0);
      setPitExitPhase('launch');
    }, PIT_SERVICE_SEC * 1000);

    const tHide = window.setTimeout(() => {
      setPitExitPhase('idle');
    }, PIT_SERVICE_SEC * 1000 + 2300);

    return () => {
      window.clearInterval(tick);
      window.clearTimeout(tLaunch);
      window.clearTimeout(tHide);
    };
  }, [pitExitSignal]);

  // Movie-grade 3-stage F1 finish: (1) Submitted confirmation -> (2) Smooth chase drive to About -> (3) P1 Trophy & Confetti Celebration at About!
  const handleContactVictory = useCallback(
    (senderName: string) => {
      clearVictoryTimers();
      setIsExpanded(false);
      setSectorMenuOpen(false);
      setLeftTvMinimized(true);
      setMobileSheetMinimized(true);
      setVictory({ phase: 'submitted', senderName });

      // Stage 2: Launch smoothly toward Station 01 (About) after 1.15s confirmation pause
      victoryLaunchTimerRef.current = window.setTimeout(() => {
        victoryLaunchTimerRef.current = null;
        setVictory((v) =>
          v.phase === 'submitted' ? { phase: 'driving', senderName: v.senderName } : v
        );
        goToStation(STATIONS[0], true, true);
      }, 1150);
    },
    [clearVictoryTimers, goToStation]
  );

  // Failure DNF Sequence: (1) Relay failed alert -> (2) Drive toward About -> (3) Barrier crash right before About -> (4) Restart everything!
  const handleContactFailure = useCallback(
    (senderName: string) => {
      clearVictoryTimers();
      setIsExpanded(false);
      setSectorMenuOpen(false);
      setLeftTvMinimized(true);
      setMobileSheetMinimized(true);
      setVictory({ phase: 'failed_tx', senderName });

      victoryLaunchTimerRef.current = window.setTimeout(() => {
        victoryLaunchTimerRef.current = null;
        setVictory((v) =>
          v.phase === 'failed_tx' ? { phase: 'crash_driving', senderName: v.senderName } : v
        );
        goToStation(STATIONS[0], true, true);
      }, 1150);
    },
    [clearVictoryTimers, goToStation]
  );

  const handleTriggerCrash = useCallback(() => {
    setVictory((v) => {
      if (v.phase !== 'crash_driving') return v;
      return { phase: 'crashed', senderName: v.senderName };
    });
  }, []);

  // Stage 3: Trigger P1 Golden Trophy, Confetti & slow cinema hero pan ONCE the Ferrari stops at About
  useEffect(() => {
    if (
      victory.phase === 'driving' &&
      activeStationId === 'about' &&
      telemetry.isDocked
    ) {
      setVictory((v) =>
        v.phase === 'driving' ? { phase: 'celebrating', senderName: v.senderName } : v
      );
      if (victoryTimerRef.current !== null) window.clearTimeout(victoryTimerRef.current);
      victoryTimerRef.current = window.setTimeout(() => {
        setVictory({ phase: 'idle', senderName: '' });
        setLeftTvMinimized(false);
        setMobileSheetMinimized(false);
        victoryTimerRef.current = null;
      }, 4200);
    }
  }, [victory.phase, activeStationId, telemetry.isDocked]);

  useEffect(() => clearVictoryTimers, [clearVictoryTimers]);

  const stepStation = useCallback(
    (delta: number) => {
      if (activeStationId === 'pitstop') {
        goToStation(delta > 0 ? STATIONS[STATIONS.length - 1] : STATIONS[STATIONS.length - 2]);
        return;
      }
      let baseIdx = activeStationId
        ? STATIONS.findIndex((s) => s.id === activeStationId)
        : -1;
      if (baseIdx < 0) {
        const uNow = currentURef.current;
        let bestDist = Infinity;
        STATIONS.forEach((s, i) => {
          const d = Math.abs(shortestLoopDelta(s.u, uNow));
          if (d < bestDist) {
            bestDist = d;
            baseIdx = i;
          }
        });
      }
      const nextIdx = (baseIdx + delta + STATIONS.length) % STATIONS.length;
      goToStation(STATIONS[nextIdx]);
    },
    [activeStationId, goToStation]
  );

  const handleReset = useCallback(() => {
    clearVictoryTimers();
    pendingPitEnterRef.current = false;
    pitLaneGoalRef.current = 'none';
    setPitArmedUi(false);
    setPitExitPhase('idle');
    setCameraMenuOpen(false);
    inputRef.current.forward = false;
    inputRef.current.backward = false;
    wheelDeltaRef.current = 0;
    currentURef.current = STATIONS[0].u;
    setResetSignal((n) => n + 1);
    setVictory({ phase: 'idle', senderName: '' });
    setSectorMenuOpen(false);
    setIsExpanded(false);
    setLeftTvMinimized(false);
    setMobileSheetMinimized(!isDesktop);
  }, [clearVictoryTimers, isDesktop]);

  // After barrier crash on failed submission, hold red-flag crash briefly (2.8s) then restart everything cleanly
  useEffect(() => {
    if (victory.phase !== 'crashed') return;
    const id = window.setTimeout(() => {
      handleReset();
    }, 2800);
    return () => window.clearTimeout(id);
  }, [victory.phase, handleReset]);

  const touchSwipeYRef = useRef<number | null>(null);

  const handleWheel = useCallback(
    (e: React.WheelEvent<HTMLDivElement>) => {
      if (isModalOpen || isExpanded || showTour || cameraMode === 'free') return;
      const target = e.target as HTMLElement;
      if (target.closest('[data-tv-console], [role="menu"]')) return;
      const rawDelta = e.deltaMode === 1 ? e.deltaY * 32 : e.deltaY;
      if (Math.abs(rawDelta) < 2) return;
      const clampedPx = THREE.MathUtils.clamp(rawDelta, -90, 90);
      wheelDeltaRef.current = THREE.MathUtils.clamp(
        wheelDeltaRef.current + (clampedPx / 90) * 0.011,
        -0.12,
        0.12
      );
    },
    [isModalOpen, isExpanded, showTour, cameraMode]
  );

  const handleTouchStart = useCallback(
    (e: React.TouchEvent<HTMLDivElement>) => {
      if (isModalOpen || isExpanded || showTour || cameraMode === 'free' || e.touches.length !== 1) {
        touchSwipeYRef.current = null;
        return;
      }
      const target = e.target as HTMLElement;
      if (
        target.closest('button, a, input, textarea, [role="button"], [role="menu"], [data-tv-console]')
      ) {
        touchSwipeYRef.current = null;
        return;
      }
      touchSwipeYRef.current = e.touches[0].clientY;
    },
    [isModalOpen, isExpanded, showTour, cameraMode]
  );

  const handleTouchMove = useCallback(
    (e: React.TouchEvent<HTMLDivElement>) => {
      if (cameraMode === 'free' || touchSwipeYRef.current === null || e.touches.length !== 1) return;
      const curY = e.touches[0].clientY;
      const dy = touchSwipeYRef.current - curY;
      if (Math.abs(dy) < 10) return;
      touchSwipeYRef.current = curY;
      const clampedSwipe = THREE.MathUtils.clamp(dy, -75, 75);
      wheelDeltaRef.current = THREE.MathUtils.clamp(
        wheelDeltaRef.current + (clampedSwipe / 75) * 0.012,
        -0.12,
        0.12
      );
    },
    [cameraMode]
  );

  const handleTouchEnd = useCallback(() => {
    touchSwipeYRef.current = null;
  }, []);

  useEffect(() => {
    const onVis = () => setIsTabVisible(!document.hidden);
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    document.body.classList.add('world-open');
    return () => {
      document.body.style.overflow = prevOverflow;
      document.body.classList.remove('world-open');
    };
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (isModalOpen || showTour) return;
      const activeTag = (document.activeElement as HTMLElement | null)?.tagName;
      if (activeTag === 'INPUT' || activeTag === 'TEXTAREA') {
        if (e.key === 'Escape') (document.activeElement as HTMLElement).blur();
        return;
      }

      const k = e.key.toLowerCase();
      if (e.key === 'Escape') {
        if (isExpanded) {
          e.preventDefault();
          setIsExpanded(false);
        } else if (cameraMode === 'free') {
          e.preventDefault();
          setCameraMode('chase');
        }
        return;
      }
      if (k === 'c') {
        e.preventDefault();
        setCameraMode((cur) => {
          const idx = CAMERA_OPTIONS.findIndex((opt) => opt.id === cur);
          return CAMERA_OPTIONS[(idx + 1) % CAMERA_OPTIONS.length].id;
        });
        return;
      }
      if (e.key === 'Enter' && activeStationId && !isExpanded) {
        e.preventDefault();
        setIsExpanded(true);
        return;
      }
      if (k === 'r') {
        e.preventDefault();
        handleReset();
        return;
      }
      if (e.key >= '1' && e.key <= '6') {
        const idx = Number(e.key) - 1;
        if (STATIONS[idx]) {
          e.preventDefault();
          goToStation(STATIONS[idx]);
          return;
        }
      }
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        stepStation(1);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        stepStation(-1);
      } else if (k === 'w' || e.key === 'ArrowUp') {
        e.preventDefault();
        setIsExpanded(false);
        inputRef.current.forward = true;
      } else if (k === 's' || e.key === 'ArrowDown') {
        e.preventDefault();
        setIsExpanded(false);
        inputRef.current.backward = true;
      }
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (k === 'w' || e.key === 'ArrowUp') inputRef.current.forward = false;
      else if (k === 's' || e.key === 'ArrowDown') inputRef.current.backward = false;
    };

    const clearAll = () => {
      inputRef.current = {
        forward: false,
        backward: false,
      };
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    window.addEventListener('blur', clearAll);
    window.addEventListener('pointerup', clearAll);
    window.addEventListener('pointercancel', clearAll);
    window.addEventListener('touchend', clearAll);
    window.addEventListener('touchcancel', clearAll);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      window.removeEventListener('blur', clearAll);
      window.removeEventListener('pointerup', clearAll);
      window.removeEventListener('pointercancel', clearAll);
      window.removeEventListener('touchend', clearAll);
      window.removeEventListener('touchcancel', clearAll);
    };
  }, [isOpen, isModalOpen, showTour, isExpanded, activeStationId, cameraMode, handleReset, goToStation, stepStation]);

  const activeStation = useMemo(
    () => [...STATIONS, PIT_STOP_SPEC].find((s) => s.id === activeStationId) ?? null,
    [activeStationId]
  );

  const activeIndex = activeStation
    ? STATIONS.findIndex((s) => s.id === activeStation.id)
    : -1;

  const nextStation =
    activeStationId === 'pitstop'
      ? STATIONS[STATIONS.length - 1]
      : activeIndex >= 0
        ? STATIONS[(activeIndex + 1) % STATIONS.length]
        : STATIONS[1];

  const shouldRender = isOpen && isTabVisible && !isModalOpen;
  const ActiveIcon = activeStation ? STATION_ICONS[activeStation.id] : null;
  const showLeftTvConsole =
    isDesktop &&
    activeStation !== null &&
    telemetry.isDocked &&
    !isExpanded &&
    !leftTvMinimized &&
    victory.phase === 'idle';

  const showMobileStationSheet =
    !isDesktop &&
    activeStation !== null &&
    telemetry.isDocked &&
    !isExpanded &&
    !mobileSheetMinimized &&
    victory.phase === 'idle';

  const pillStyle: React.CSSProperties = {
    backgroundColor: isNight ? 'rgba(18, 18, 24, 0.94)' : 'rgba(255, 255, 255, 0.96)',
  };
  const sheetStyle: React.CSSProperties = {
    backgroundColor: isNight ? 'rgba(18, 18, 24, 0.97)' : 'rgba(255, 255, 255, 0.98)',
  };

  const glassPillCls = isNight
    ? 'text-white border border-white/15 shadow-[0_14px_38px_rgba(0,0,0,0.55)]'
    : 'text-slate-900 border border-slate-300 shadow-[0_14px_38px_rgba(15,23,42,0.18)]';

  const revealSheetCls = isNight
    ? 'text-white border border-white/15 shadow-[0_32px_80px_rgba(0,0,0,0.85)]'
    : 'text-slate-900 border border-slate-300 shadow-[0_32px_80px_rgba(15,23,42,0.22)]';

  const secondaryBtn = isNight
    ? 'bg-white/15 hover:bg-white/25 text-white border border-white/20'
    : 'bg-slate-200 hover:bg-slate-300 text-slate-900 border border-slate-300';

  const primaryBtn = isNight
    ? 'bg-white text-slate-950 hover:bg-neutral-200'
    : 'bg-slate-900 text-white hover:bg-black';

  const mutedText = isNight ? 'text-neutral-200' : 'text-slate-700';
  const subtleText = isNight ? 'text-neutral-300' : 'text-slate-600';

  return (
    <div
      onWheel={handleWheel}
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      onTouchCancel={handleTouchEnd}
      className={`fixed inset-0 h-[100dvh] w-screen z-[90] select-none overflow-hidden transition-colors duration-300 ${
        isNight ? 'bg-[#040814]' : 'bg-[#7dd3fc]'
      } ${isOpen ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none invisible'}`}
      role="main"
      aria-hidden={!isOpen}
      aria-label="Arth Kadiya 3D F1 Circuit Portfolio"
    >
      <Canvas
        key={canvasRetryKey}
        className="touch-none"
        shadows={profile.shadowsEnabled}
        dpr={profile.dpr}
        frameloop={shouldRender ? 'always' : 'demand'}
        onCreated={({ gl }) => {
          glReadyRef.current = true;
          glCleanupRef.current?.();
          const canvasEl = gl.domElement;
          const handleLost = (ev: Event) => {
            ev.preventDefault();
            setWebglLost(true);
          };
          const handleRestored = () => {
            setWebglLost(false);
          };
          canvasEl.addEventListener('webglcontextlost', handleLost);
          canvasEl.addEventListener('webglcontextrestored', handleRestored);
          glCleanupRef.current = () => {
            canvasEl.removeEventListener('webglcontextlost', handleLost);
            canvasEl.removeEventListener('webglcontextrestored', handleRestored);
          };
        }}
        camera={{
          position: [2.35, 2.9, -8.4],
          fov: baseFov,
          near: 0.4,
          far: 580,
        }}
        gl={{
          antialias: profile.antialias,
          toneMapping: THREE.ACESFilmicToneMapping,
          toneMappingExposure: 1.14,
          powerPreference: profile.tier === 'low' ? 'low-power' : 'high-performance',
          stencil: false,
        }}
      >
        <SceneBootBridge onSnapshot={handleSceneBootSnapshot} />
        <SceneErrorBoundary
          fallback={null}
          onError={() => {
            setWebglLost(true);
          }}
        >
          <JourneyScene
            curve={journeyCurve}
            pitCurve={pitCurve}
            inputRef={inputRef}
            uTargetRef={uTargetRef}
            travelDirRef={travelDirRef}
            currentURef={currentURef}
            targetSpeedMpsRef={targetSpeedMpsRef}
            wheelDeltaRef={wheelDeltaRef}
            pitLaneGoalRef={pitLaneGoalRef}
            atmosphere={atmosphere}
            isBraking={telemetry.isBraking || telemetry.speedKmh < 4 || victory.phase === 'crashed'}
            victoryActive={victory.phase === 'celebrating'}
            crashPhase={
              victory.phase === 'crash_driving'
                ? 'approaching'
                : victory.phase === 'crashed'
                  ? 'crashed'
                  : 'none'
            }
            onTriggerCrash={handleTriggerCrash}
            activeStationId={activeStationId}
            onStationChange={handleStationChange}
            onTelemetryUpdate={handleTelemetryUpdate}
            resetSignal={resetSignal}
            pitExitSignal={pitExitSignal}
            paused={!shouldRender}
            dustCapacity={profile.dustCapacity}
            rainCount={profile.rainCount}
            starCount={profile.starCount}
            shadowResolution={profile.shadowResolution}
            shadowsEnabled={profile.shadowsEnabled}
            loadSceneryProps={profile.loadSceneryProps}
            lightweightCar={!profile.loadHeroGlb}
            envResolution={profile.envResolution}
            telemetryIntervalSec={profile.telemetryIntervalSec}
            isDesktop={isDesktop}
            baseFov={baseFov}
            cameraMode={cameraMode}
          />
        </SceneErrorBoundary>
      </Canvas>

      {webglLost && (
        <div className="fixed inset-0 z-[100] bg-[#07090d]/92 backdrop-blur-md flex items-center justify-center p-4">
          <div
            style={sheetStyle}
            className={`max-w-sm w-full rounded-2xl p-5 text-center space-y-3 ${revealSheetCls}`}
          >
            <p className="text-[14px] font-semibold">3D Graphics Context Paused</p>
            <p className={`text-[12px] leading-relaxed ${subtleText}`}>
              Your browser reclaimed GPU memory for this tab. Retry 3D rendering or switch to the
              lightweight Classic Portfolio view.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => onEnterPitStop?.()}
                className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-[12px] font-semibold whitespace-nowrap transition-transform active:scale-[0.98]"
              >
                Open Classic View
              </button>
              <button
                type="button"
                onClick={() => {
                  glReadyRef.current = false;
                  setWebglLost(false);
                  setCanvasRetryKey((k) => k + 1);
                }}
                className={`px-3.5 py-2 rounded-xl text-[12px] font-semibold whitespace-nowrap transition-transform active:scale-[0.98] ${secondaryBtn}`}
              >
                Retry 3D
              </button>
            </div>
          </div>
        </div>
      )}

      {/* TOP FLOATING BAR (Compact single-row mobile + full desktop cockpit) */}
      <div className="pointer-events-none fixed top-2.5 sm:top-4 left-2 right-2 min-[360px]:left-2.5 min-[360px]:right-2.5 sm:left-4 sm:right-4 z-50 flex items-center justify-between gap-1 min-[360px]:gap-1.5 sm:gap-3">
        <div
          style={pillStyle}
          className={`pointer-events-auto flex items-center gap-1 min-[360px]:gap-1.5 sm:gap-2.5 px-1.5 min-[360px]:px-2 sm:px-3.5 py-1.5 sm:py-2 rounded-2xl backdrop-blur-2xl shrink-0 ${glassPillCls}`}
        >
          <button
            type="button"
            onClick={handleReplayBoot}
            title="Replay intro loading screen"
            className="flex items-center gap-1.5 sm:gap-2 transition-transform active:scale-[0.98]"
          >
            <span className="w-6 h-5 rounded overflow-hidden border border-white/25 shrink-0 block">
              <AKBrandEmblem className="w-full h-full" />
            </span>
            <span className="hidden sm:inline text-[13px] font-semibold tracking-tight whitespace-nowrap">
              Arth Kadiya
            </span>
          </button>
          <span className={`h-3.5 w-px shrink-0 ${isNight ? 'bg-white/20' : 'bg-slate-300'}`} />
          <span className={`text-[11px] sm:text-[12px] font-semibold tabular-nums whitespace-nowrap shrink-0 ${mutedText}`}>
            {telemetry.speedKmh} km/h
          </span>
          {telemetry.speedKmh >= 205 && (
            <span className="px-1.5 py-0.5 rounded bg-emerald-500 text-white text-[10px] font-bold tracking-wider shrink-0">
              DRS
            </span>
          )}
          <div className="hidden sm:flex items-center gap-2.5 shrink-0">
            <span className={`h-3.5 w-px shrink-0 ${isNight ? 'bg-white/20' : 'bg-slate-300'}`} />
            <CircuitMinimap
              curve={journeyCurve}
              pitCurve={pitCurve}
              lapPct={telemetry.lapPct}
              inPitLane={telemetry.inPitLane}
              carU={telemetry.carU}
              carPitT={telemetry.carPitT}
              activeStationId={activeStationId}
              isNight={isNight}
              surfaceStyle={sheetStyle}
              svgClassName="w-[68px] h-[34px]"
              onSelectStation={(station) => goToStation(station)}
              onSelectPitStop={handleTriggerClassicPitStop}
            />
          </div>
        </div>

        <nav
          data-tour="desktop-sectors"
          aria-label="Portfolio circuit stations"
          style={pillStyle}
          className={`pointer-events-auto hidden xl:flex items-center gap-0.5 2xl:gap-1 p-1.5 rounded-2xl backdrop-blur-2xl ${glassPillCls}`}
        >
          {STATIONS.map((s) => {
            const isActive = activeStationId === s.id;
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => goToStation(s)}
                className={`flex items-center gap-1.5 px-2.5 2xl:px-3 py-1.5 rounded-xl text-[12px] font-medium whitespace-nowrap transition-all duration-300 active:scale-[0.98] ${
                  isActive
                    ? isNight
                      ? 'bg-white text-slate-950 shadow-sm font-semibold'
                      : 'bg-slate-900 text-white shadow-sm font-semibold'
                    : isNight
                      ? 'text-neutral-200 hover:bg-white/10'
                      : 'text-slate-800 hover:bg-slate-200/70'
                }`}
              >
                <span
                  className="w-2 h-2 rounded-full"
                  style={{ backgroundColor: s.accentHex, opacity: isActive ? 1 : 0.65 }}
                />
                {s.shortLabel}
              </button>
            );
          })}
          <span
            className={`w-px h-4 mx-0.5 ${isNight ? 'bg-white/15' : 'bg-slate-300/80'}`}
            aria-hidden="true"
          />
          <button
            type="button"
            onClick={handleTriggerClassicPitStop}
            title="Drive into Pit Lane for Classic Portfolio"
            aria-label="Enter Pit Stop Classic Website"
            className={`flex items-center gap-1.5 px-2.5 2xl:px-3 py-1.5 rounded-xl text-[12px] font-semibold whitespace-nowrap transition-all duration-300 active:scale-[0.98] ${
              activeStationId === 'pitstop' || telemetry.inPitLane || pitArmedUi
                ? 'bg-red-600 text-white shadow-sm'
                : isNight
                  ? 'text-red-300 hover:bg-red-500/20'
                  : 'text-red-700 hover:bg-red-500/15'
            }`}
          >
            <Flag className="w-3.5 h-3.5 shrink-0" />
            <span>Pit Stop</span>
          </button>
        </nav>

        <div className="pointer-events-auto flex items-center gap-1 min-[360px]:gap-1.5 sm:gap-2 shrink-0">
          <div ref={cameraMenuRef} className="relative">
            <button
              type="button"
              onClick={() => {
                setSectorMenuOpen(false);
                setTimeMenuOpen(false);
                setCameraMenuOpen((open) => !open);
              }}
              aria-expanded={cameraMenuOpen}
              aria-haspopup="menu"
              aria-label={`Camera angle: ${activeCameraOption.label}. Tap to change view or enable Free Orbit`}
              title={`Camera: ${activeCameraOption.label} (Press C to cycle)`}
              style={pillStyle}
              className={`inline-flex items-center gap-1 min-[360px]:gap-1.5 px-1.5 min-[360px]:px-2 sm:px-2.5 py-1.5 sm:py-2 rounded-2xl backdrop-blur-2xl text-[11px] sm:text-[12px] font-semibold whitespace-nowrap transition-transform duration-300 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 ${glassPillCls}`}
            >
              <Camera
                className={`w-3.5 h-3.5 shrink-0 ${
                  cameraMode === 'free' ? 'text-amber-400' : 'text-sky-400'
                }`}
              />
              <span className="hidden sm:inline">{activeCameraOption.shortLabel}</span>
              <ChevronDown
                className={`w-3 h-3 shrink-0 transition-transform duration-300 ${
                  cameraMenuOpen ? 'rotate-180' : ''
                } ${subtleText}`}
              />
            </button>

            <AnimatePresence>
              {cameraMenuOpen && (
                <motion.div
                  role="menu"
                  aria-label="Camera angles and Free Orbit"
                  initial={{ opacity: 0, y: -6, scale: 0.97 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -6, scale: 0.97 }}
                  transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                  style={sheetStyle}
                  className={`fixed inset-x-3 top-[54px] mx-auto w-auto max-w-[320px] sm:absolute sm:inset-x-auto sm:top-auto sm:mx-0 sm:right-0 sm:mt-2 sm:w-64 sm:max-w-none p-1.5 rounded-2xl backdrop-blur-2xl shadow-2xl border z-[60] space-y-1 ${
                    isNight
                      ? 'border-white/15 text-neutral-100'
                      : 'border-slate-200 text-slate-900'
                  }`}
                >
                  {CAMERA_OPTIONS.map((camOpt) => {
                    const isSelected = cameraMode === camOpt.id;
                    return (
                      <button
                        key={camOpt.id}
                        type="button"
                        role="menuitemradio"
                        aria-checked={isSelected}
                        onClick={() => {
                          setCameraMode(camOpt.id);
                          setCameraMenuOpen(false);
                        }}
                        className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl text-left transition-colors duration-200 active:scale-[0.98] ${
                          isSelected
                            ? isNight
                              ? 'bg-white text-slate-950 font-semibold'
                              : 'bg-slate-900 text-white font-semibold'
                            : isNight
                              ? 'hover:bg-white/10 text-neutral-200'
                              : 'hover:bg-slate-100 text-slate-800'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="text-[12px] font-semibold leading-tight">
                            {camOpt.label}
                          </div>
                          <div
                            className={`text-[10px] leading-tight mt-0.5 ${
                              isSelected
                                ? isNight
                                  ? 'text-slate-700'
                                  : 'text-slate-300'
                                : subtleText
                            }`}
                          >
                            {camOpt.hint}
                          </div>
                        </div>
                        {isSelected && <Check className="w-3.5 h-3.5 shrink-0" />}
                      </button>
                    );
                  })}
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          <div ref={timeMenuRef} className="relative">
            <button
              type="button"
              onClick={() => {
                setSectorMenuOpen(false);
                setCameraMenuOpen(false);
                setTimeMenuOpen((open) => !open);
              }}
              aria-expanded={timeMenuOpen}
              aria-haspopup="menu"
              aria-label={`Time of day: ${atmosphere.phase}. Tap to change sky lighting`}
              title={
                timePreset === 'auto'
                  ? `System Time (Auto): ${atmosphere.istFormatted} · ${atmosphere.phase} — Tap to change time of day`
                  : `Manual Time: ${atmosphere.phase} (${atmosphere.istFormatted}) — Tap to change or return to Auto`
              }
              style={pillStyle}
              className={`inline-flex items-center gap-1 min-[360px]:gap-1.5 px-2 min-[360px]:px-2.5 sm:px-3 py-1.5 sm:py-2 rounded-2xl backdrop-blur-2xl text-[11px] sm:text-[12px] font-semibold whitespace-nowrap transition-transform duration-300 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 ${glassPillCls}`}
            >
              {timePreset === 'auto' ? (
                <Clock className="w-3.5 h-3.5 text-sky-400 shrink-0" />
              ) : (
                <DayPhaseIcon phase={atmosphere.phase} />
              )}
              <span className="sm:hidden tabular-nums">
                {atmosphere.istFormatted.split(' · ')[1] ?? atmosphere.istFormatted}
              </span>
              <span className="hidden sm:inline tabular-nums">{atmosphere.istFormatted}</span>
              <span className={`hidden xl:inline font-medium ${subtleText}`}>
                · {atmosphere.phase === 'Morning' ? 'Day' : atmosphere.phase}
              </span>
              {timePreset !== 'auto' && (
                <span className="w-1.5 h-1.5 rounded-full bg-amber-400 shrink-0" aria-hidden="true" />
              )}
              <ChevronDown
                className={`w-3 h-3 shrink-0 transition-transform duration-300 ${
                  timeMenuOpen ? 'rotate-180' : ''
                } ${subtleText}`}
              />
            </button>

            <AnimatePresence>
              {timeMenuOpen && (
                <motion.div
                  role="menu"
                  aria-label="Time of day and sky presets"
                  initial={{ opacity: 0, y: -6, scale: 0.97 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -6, scale: 0.97 }}
                  transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                  style={sheetStyle}
                  className={`fixed inset-x-3 top-[54px] mx-auto w-auto max-w-[320px] sm:absolute sm:inset-x-auto sm:top-auto sm:mx-0 sm:right-0 sm:mt-2 sm:w-64 sm:max-w-none p-1.5 rounded-2xl backdrop-blur-2xl shadow-2xl border z-[60] ${
                    isNight
                      ? 'border-white/15 text-neutral-100'
                      : 'border-slate-200 text-slate-900'
                  }`}
                >
                  <button
                    type="button"
                    role="menuitemradio"
                    aria-checked={timePreset === 'auto'}
                    onClick={() => {
                      setTimePreset('auto');
                      setTimeMenuOpen(false);
                    }}
                    className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl text-left transition-colors duration-200 active:scale-[0.98] ${
                      timePreset === 'auto'
                        ? isNight
                          ? 'bg-sky-500/20 text-white border border-sky-400/40'
                          : 'bg-sky-50 text-slate-950 border border-sky-300'
                        : isNight
                          ? 'hover:bg-white/10 text-neutral-200 border border-transparent'
                          : 'hover:bg-slate-100 text-slate-800 border border-transparent'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <Clock className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                      <div className="min-w-0">
                        <div className="text-[12px] font-semibold leading-tight">
                          Auto (System Time)
                        </div>
                        <div className={`text-[10px] leading-tight tabular-nums ${subtleText}`}>
                          {systemTime.formatted} ·{' '}
                          {systemTime.phase === 'Morning' ? 'Day' : systemTime.phase}
                        </div>
                      </div>
                    </div>
                    {timePreset === 'auto' && <Check className="w-3.5 h-3.5 text-sky-400 shrink-0" />}
                  </button>

                  <div className={`my-1.5 h-px ${isNight ? 'bg-white/10' : 'bg-slate-200'}`} />

                  <div className="grid grid-cols-2 gap-1">
                    {TIME_OF_DAY_PRESETS.map((preset) => {
                      const isSelected = timePreset === preset.id;
                      const presetPhase: IndiaDayPhase =
                        preset.label === 'Day' ? 'Morning' : (preset.label as IndiaDayPhase);
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          role="menuitemradio"
                          aria-checked={isSelected}
                          onClick={() => {
                            setTimePreset(preset.id);
                            setTimeMenuOpen(false);
                          }}
                          className={`flex items-center justify-between gap-1.5 px-2.5 py-2 rounded-xl text-left transition-colors duration-200 active:scale-[0.98] ${
                            isSelected
                              ? isNight
                                ? 'bg-white text-slate-950 font-semibold'
                                : 'bg-slate-900 text-white font-semibold'
                              : isNight
                                ? 'hover:bg-white/10 text-neutral-200'
                                : 'hover:bg-slate-100 text-slate-800'
                          }`}
                        >
                          <div className="flex items-center gap-1.5 min-w-0">
                            <DayPhaseIcon phase={presetPhase} />
                            <div className="min-w-0">
                              <div className="text-[11px] font-semibold leading-tight truncate">
                                {preset.label}
                              </div>
                              <div
                                className={`text-[10px] leading-tight tabular-nums ${
                                  isSelected
                                    ? isNight
                                      ? 'text-slate-600'
                                      : 'text-slate-300'
                                    : subtleText
                                }`}
                              >
                                {preset.shortTime}
                              </div>
                            </div>
                          </div>
                          {isSelected && <Check className="w-3 h-3 shrink-0" />}
                        </button>
                      );
                    })}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          <button
            type="button"
            data-tour="pitstop-btn"
            onClick={handleTriggerClassicPitStop}
            title="Drive to Pit Stop for Classic Website"
            aria-label="Enter Pit Stop Classic Website"
            className="xl:hidden inline-flex items-center gap-1 sm:gap-1.5 px-2 min-[360px]:px-2.5 sm:px-3 py-1.5 sm:py-2 rounded-2xl bg-red-600 hover:bg-red-700 text-white border border-red-400/40 text-[11px] sm:text-[12px] font-semibold whitespace-nowrap transition-transform active:scale-[0.98]"
          >
            <Flag className="w-3.5 h-3.5 shrink-0" />
            <span className="hidden min-[360px]:inline">Pit</span>
            <span className="hidden sm:inline">Stop</span>
          </button>

          <button
            type="button"
            data-tour="reset-btn"
            onClick={handleReset}
            title="Restart lap (R)"
            aria-label="Restart lap"
            style={pillStyle}
            className={`p-2 sm:p-2.5 rounded-2xl backdrop-blur-2xl transition-transform active:scale-[0.98] ${glassPillCls}`}
          >
            <RotateCcw className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
          </button>
        </div>
      </div>

      {/* MOBILE / TABLET OUT-OF-THE-BOX MINIMAP + SECTOR TELEMETRY STRIP & 2x3 GRID DRAWER */}
      <div
        ref={sectorMenuRef}
        className="pointer-events-none xl:hidden fixed top-[52px] sm:top-[66px] left-2.5 right-2.5 z-40 flex flex-col items-center"
      >
        <div className="flex items-center justify-center gap-2 w-full max-w-md">
          <div
            style={pillStyle}
            className={`pointer-events-auto sm:hidden flex items-center px-1.5 py-1.5 rounded-2xl backdrop-blur-2xl shrink-0 ${glassPillCls}`}
          >
            <CircuitMinimap
              curve={journeyCurve}
              pitCurve={pitCurve}
              lapPct={telemetry.lapPct}
              inPitLane={telemetry.inPitLane}
              carU={telemetry.carU}
              carPitT={telemetry.carPitT}
              activeStationId={activeStationId}
              isNight={isNight}
              surfaceStyle={sheetStyle}
              svgClassName="w-[58px] h-[30px]"
              onSelectStation={(station) => goToStation(station)}
              onSelectPitStop={handleTriggerClassicPitStop}
            />
          </div>

          <button
            type="button"
            data-tour="sector-pill"
            onClick={() => {
              setCameraMenuOpen(false);
              setTimeMenuOpen(false);
              setSectorMenuOpen((o) => !o);
            }}
            style={pillStyle}
            aria-expanded={sectorMenuOpen}
            aria-label="Open circuit sector selector"
            className={`pointer-events-auto flex flex-col gap-1.5 px-3 sm:px-3.5 py-1.5 rounded-2xl backdrop-blur-2xl flex-1 sm:flex-initial min-w-0 sm:min-w-[220px] max-w-full transition-transform active:scale-[0.98] ${glassPillCls}`}
          >
            <div className="flex items-center justify-between gap-2 sm:gap-3 w-full">
              <div className="flex items-center gap-2 min-w-0">
                <span
                  className="w-2 h-2 rounded-full shrink-0"
                  style={{ backgroundColor: activeStation?.accentHex ?? '#38bdf8' }}
                />
                <span className={`text-[10px] font-bold tabular-nums uppercase tracking-wider shrink-0 ${subtleText}`}>
                  {activeStation
                    ? activeStation.id === 'pitstop'
                      ? 'PIT'
                      : `${activeStation.code}/06`
                    : telemetry.inPitLane
                      ? 'PIT 80'
                      : `${telemetry.lapPct}%`}
                </span>
                <span className="text-[12px] font-semibold truncate">
                  {activeStation ? activeStation.shortLabel : telemetry.inPitLane ? 'Pit Side Road' : 'On Circuit'}
                </span>
              </div>
              <ChevronDown
                className={`w-3.5 h-3.5 shrink-0 transition-transform duration-200 ${mutedText} ${
                  sectorMenuOpen ? 'rotate-180' : ''
                }`}
              />
            </div>

            <div className="grid grid-cols-6 gap-1 w-full">
              {STATIONS.map((s) => {
                const isCurrent = activeStationId === s.id;
                return (
                  <span
                    key={s.id}
                    className="h-1 rounded-full transition-all duration-300"
                    style={{
                      backgroundColor: isCurrent
                        ? s.accentHex
                        : isNight
                          ? 'rgba(255,255,255,0.22)'
                          : 'rgba(15,23,42,0.18)',
                    }}
                  />
                );
              })}
            </div>
          </button>
        </div>

        <AnimatePresence>
          {sectorMenuOpen && (
            <motion.div
              key="sector-drawer"
              initial={{ opacity: 0, y: -8, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -6, scale: 0.96 }}
              transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
              style={sheetStyle}
              className={`pointer-events-auto mt-2 w-full max-w-sm rounded-2xl p-2 grid grid-cols-2 gap-1.5 backdrop-blur-2xl ${revealSheetCls}`}
            >
              {STATIONS.map((s) => {
                const isActive = activeStationId === s.id;
                const SectorIcon = STATION_ICONS[s.id];
                return (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => goToStation(s)}
                    className={`flex items-center gap-2 px-2.5 py-2 rounded-xl text-left transition-transform active:scale-[0.98] ${
                      isActive
                        ? primaryBtn
                        : isNight
                          ? 'bg-white/5 hover:bg-white/15 text-white border border-white/10'
                          : 'bg-slate-100 hover:bg-slate-200 text-slate-900 border border-slate-200'
                    }`}
                  >
                    <SectorIcon className="w-3.5 h-3.5 shrink-0" />
                    <div className="min-w-0">
                      <span
                        className={`block text-[9px] font-bold uppercase tracking-wider leading-none ${
                          isActive ? 'opacity-75' : subtleText
                        }`}
                      >
                        Station {s.code}
                      </span>
                      <span className="block text-[12px] font-semibold truncate mt-0.5">
                        {s.shortLabel}
                      </span>
                    </div>
                  </button>
                );
              })}
              <div className="col-span-2 grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={handleDirectClassicSite}
                  className={`flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-xl text-[12px] font-semibold whitespace-nowrap transition-transform active:scale-[0.98] ${primaryBtn}`}
                >
                  <Layers className="w-3.5 h-3.5 shrink-0" />
                  <span>Classic Site</span>
                </button>
                <button
                  type="button"
                  onClick={handleTriggerClassicPitStop}
                  className="flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-[12px] font-semibold whitespace-nowrap transition-transform active:scale-[0.98]"
                >
                  <Flag className="w-3.5 h-3.5 shrink-0" />
                  <span>Pit Stop</span>
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* DESKTOP / TABLET INTERACTIVE LEFT-SIDE TV MONITOR PANEL (100% Native Hit-Testing & Scrolling!) */}
      <AnimatePresence>
        {showLeftTvConsole && activeStation && (
          <motion.aside
            data-tv-console="true"
            data-tour="tv-console"
            key={`tv-${activeStation.id}`}
            initial={{ opacity: 0, x: -24, scale: 0.98 }}
            animate={{ opacity: 1, x: 0, scale: 1 }}
            exit={{ opacity: 0, x: -20, scale: 0.98 }}
            transition={{ duration: 0.34, ease: [0.22, 1, 0.36, 1] }}
            style={sheetStyle}
            className={`pointer-events-auto fixed left-2.5 lg:left-4 top-[116px] xl:top-20 ${
              profile.isTouch
                ? 'max-h-[calc(100dvh-192px)] xl:max-h-[calc(100dvh-156px)]'
                : 'max-h-[calc(100dvh-140px)] xl:max-h-[calc(100dvh-104px)]'
            } z-30 w-[360px] lg:w-[390px] xl:w-[430px] max-w-[40vw] rounded-3xl backdrop-blur-2xl flex flex-col overflow-hidden ${revealSheetCls}`}
          >
            <div
              className={`px-4 py-3 flex items-center justify-between gap-2 border-b shrink-0 ${
                isNight ? 'border-white/15 bg-white/5' : 'border-slate-200 bg-slate-50/90'
              }`}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                {ActiveIcon && (
                  <div
                    className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                      isNight ? 'bg-white/10 text-white' : 'bg-slate-200 text-slate-900'
                    }`}
                  >
                    <ActiveIcon className="w-4 h-4" />
                  </div>
                )}
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span
                      className="w-2 h-2 rounded-full shrink-0"
                      style={{ backgroundColor: activeStation.accentHex }}
                    />
                    <span className={`text-[10px] font-semibold uppercase tracking-wider ${subtleText}`}>
                      Station {activeStation.code} · {activeStation.shortLabel}
                    </span>
                  </div>
                  <h2 className="text-[14px] font-semibold truncate">{activeStation.title}</h2>
                </div>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => stepStation(-1)}
                  aria-label="Previous station"
                  className={`p-1.5 rounded-xl transition-transform active:scale-95 ${secondaryBtn}`}
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setIsExpanded(true)}
                  title="Expand Fullscreen"
                  className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-[11px] font-semibold transition-transform active:scale-[0.98] ${primaryBtn}`}
                >
                  <Maximize2 className="w-3 h-3" />
                  <span>Full</span>
                </button>
                <button
                  type="button"
                  onClick={() => stepStation(1)}
                  title={`Next: ${nextStation.shortLabel}`}
                  className={`inline-flex items-center gap-0.5 px-2.5 py-1.5 rounded-xl text-[11px] font-semibold transition-transform active:scale-[0.98] ${secondaryBtn}`}
                >
                  <span>Next</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setLeftTvMinimized(true)}
                  aria-label="Minimize side screen"
                  className={`p-1.5 rounded-xl transition-transform active:scale-95 ${secondaryBtn}`}
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-4">
              <StationContentView
                stationId={activeStation.id}
                isNight={isNight}
                compact={true}
                onSelectProject={onSelectProject}
                onContactVictory={handleContactVictory}
                onContactFailure={handleContactFailure}
                onEnterClassicSite={handleTriggerClassicPitStop}
                onOpenClassicDirect={handleDirectClassicSite}
              />
            </div>
          </motion.aside>
        )}
      </AnimatePresence>

      {/* MOBILE / PORTRAIT-TABLET COMPACT BOTTOM STATION DRAWER (Centered & height-bounded above drive bar!) */}
      <AnimatePresence>
        {showMobileStationSheet && activeStation && (
          <div className="pointer-events-none fixed inset-x-2.5 sm:inset-x-4 bottom-[68px] z-30 flex justify-center">
            <motion.section
              data-tv-console="true"
              key={`mobile-sheet-${activeStation.id}`}
              initial={{ opacity: 0, y: 24, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 20, scale: 0.98 }}
              transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
              style={sheetStyle}
              className={`pointer-events-auto w-full max-w-xl max-h-[34dvh] rounded-2xl backdrop-blur-2xl flex flex-col overflow-hidden ${revealSheetCls}`}
            >
            <div
              className={`px-3.5 py-2.5 flex items-center justify-between gap-2 border-b shrink-0 ${
                isNight ? 'border-white/15 bg-white/5' : 'border-slate-200 bg-slate-50/90'
              }`}
            >
              <div className="flex items-center gap-2 min-w-0">
                {ActiveIcon && (
                  <div
                    className={`w-7 h-7 rounded-xl flex items-center justify-center shrink-0 ${
                      isNight ? 'bg-white/10 text-white' : 'bg-slate-200 text-slate-900'
                    }`}
                  >
                    <ActiveIcon className="w-3.5 h-3.5" />
                  </div>
                )}
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span
                      className="w-2 h-2 rounded-full shrink-0"
                      style={{ backgroundColor: activeStation.accentHex }}
                    />
                    <span className={`text-[9px] font-bold uppercase tracking-wider ${subtleText}`}>
                      Station {activeStation.code} · {activeStation.shortLabel}
                    </span>
                  </div>
                  <h2 className="text-[13px] font-semibold truncate">{activeStation.title}</h2>
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setIsExpanded(true)}
                  aria-label="Open full view"
                  className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-[11px] font-semibold transition-transform active:scale-[0.98] ${primaryBtn}`}
                >
                  <Maximize2 className="w-3 h-3" />
                  <span>Full</span>
                </button>
                <button
                  type="button"
                  onClick={() => setMobileSheetMinimized(true)}
                  aria-label="Minimize station info"
                  title="Minimize"
                  className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-[11px] font-semibold transition-transform active:scale-[0.98] ${secondaryBtn}`}
                >
                  <Minimize2 className="w-3 h-3" />
                  <span>Min</span>
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-3.5 overscroll-contain">
              <StationContentView
                stationId={activeStation.id}
                isNight={isNight}
                compact={true}
                onSelectProject={onSelectProject}
                onContactVictory={handleContactVictory}
                onContactFailure={handleContactFailure}
                onEnterClassicSite={handleTriggerClassicPitStop}
                onOpenClassicDirect={handleDirectClassicSite}
              />
            </div>
            </motion.section>
          </div>
        )}
      </AnimatePresence>

      {/* 3-STAGE F1 MOVIE SEQUENCE: SUBMIT VICTORY OR DNF CRASH & RESTART */}
      <AnimatePresence mode="wait">
        {victory.phase !== 'idle' && (
          <motion.div
            key={`victory-${victory.phase}`}
            initial={{ opacity: 0, y: 20, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.96 }}
            transition={{ duration: 0.34, ease: [0.22, 1, 0.36, 1] }}
            className="pointer-events-none fixed bottom-16 sm:bottom-6 left-3 right-3 z-30 flex justify-center"
          >
            <div
              style={sheetStyle}
              className={`pointer-events-auto flex items-center gap-3 px-4 py-3 sm:px-5 sm:py-3.5 rounded-2xl backdrop-blur-2xl max-w-md w-full ${revealSheetCls}`}
            >
              <div
                className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 shadow ${
                  victory.phase === 'failed_tx' ||
                  victory.phase === 'crash_driving' ||
                  victory.phase === 'crashed'
                    ? 'bg-red-600 text-white'
                    : victory.phase === 'submitted'
                      ? 'bg-emerald-500 text-white'
                      : 'bg-amber-400 text-slate-950'
                }`}
              >
                {victory.phase === 'failed_tx' ||
                victory.phase === 'crash_driving' ||
                victory.phase === 'crashed' ? (
                  <AlertTriangle className="w-5 h-5" />
                ) : victory.phase === 'submitted' ? (
                  <CheckCircle2 className="w-5 h-5" />
                ) : (
                  <Trophy className="w-5 h-5" />
                )}
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <span
                    className={`px-1.5 py-0.5 rounded text-[9px] font-bold uppercase tracking-wider ${
                      victory.phase === 'failed_tx' ||
                      victory.phase === 'crash_driving' ||
                      victory.phase === 'crashed'
                        ? 'bg-red-600 text-white'
                        : victory.phase === 'submitted'
                          ? 'bg-emerald-500 text-white'
                          : 'bg-amber-400 text-slate-950'
                    }`}
                  >
                    {victory.phase === 'failed_tx'
                      ? 'Relay Failed'
                      : victory.phase === 'crash_driving'
                        ? 'Telemetry Loss'
                        : victory.phase === 'crashed'
                          ? 'Red Flag · Crash'
                          : victory.phase === 'submitted'
                            ? 'Submitted'
                            : victory.phase === 'driving'
                              ? 'Victory Lap'
                              : 'P1 Podium'}
                  </span>
                  <span className={`text-[10px] font-semibold uppercase tracking-wider ${subtleText}`}>
                    {victory.phase === 'crashed'
                      ? 'DNF · Restarting'
                      : victory.phase === 'failed_tx' || victory.phase === 'crash_driving'
                        ? 'Incident Alert'
                        : victory.phase === 'submitted'
                          ? 'Race Control'
                          : victory.phase === 'driving'
                            ? 'Full Circuit Forward'
                            : 'Checkered Flag'}
                  </span>
                </div>
                <p className="text-[13px] sm:text-[14px] font-semibold truncate mt-0.5">
                  {victory.phase === 'failed_tx'
                    ? `Send failed, ${victory.senderName} — Check relay`
                    : victory.phase === 'crash_driving'
                      ? 'Unstable return toward About...'
                      : victory.phase === 'crashed'
                        ? 'Barrier impact! Restarting circuit...'
                        : victory.phase === 'submitted'
                          ? `Message sent, ${victory.senderName}`
                          : victory.phase === 'driving'
                            ? 'Driving back to About Station...'
                            : `Celebration at About, ${victory.senderName}`}
                </p>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* BOTTOM MINIMIZED ARRIVAL CHIP + MANUAL FORK CHOOSER + MOBILE TOUCH DRIVE CONTROLS */}
      <div className="pointer-events-none fixed bottom-2.5 sm:bottom-4 left-2.5 sm:left-4 right-2.5 sm:right-4 pb-[env(safe-area-inset-bottom)] z-30 flex flex-col items-center gap-2">
        {/* Manual Junction Fork Choice when approaching Right-Side C-Shaped Pit Entry */}
        <AnimatePresence>
          {telemetry.nearPitFork && victory.phase === 'idle' && (
            <motion.div
              key="pit-fork-prompt"
              initial={{ opacity: 0, y: 12, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 10, scale: 0.96 }}
              transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
              style={pillStyle}
              className={`pointer-events-auto px-3 py-2 rounded-2xl backdrop-blur-2xl flex flex-wrap items-center justify-center gap-2 ${glassPillCls}`}
            >
              <span className={`text-[10px] font-bold uppercase tracking-wider px-1.5 ${subtleText}`}>
                Pit Junction
              </span>
              <button
                type="button"
                onClick={() => {
                  pitLaneGoalRef.current = 'none';
                  setPitArmedUi(false);
                }}
                className={`px-3 py-1.5 rounded-xl text-[11px] font-semibold transition-transform active:scale-95 ${
                  !pitArmedUi ? primaryBtn : secondaryBtn
                }`}
              >
                ↑ Straight · Main Road
              </button>
              <button
                type="button"
                onClick={() => {
                  pitLaneGoalRef.current = 'pit_stop';
                  setPitArmedUi(true);
                }}
                className={`px-3 py-1.5 rounded-xl text-[11px] font-semibold transition-transform active:scale-95 ${
                  pitArmedUi
                    ? 'bg-red-600 text-white border border-red-400'
                    : secondaryBtn
                }`}
              >
                ↱ Take Pit Stop Road
              </button>
            </motion.div>
          )}
        </AnimatePresence>

        <AnimatePresence>
          {activeStation &&
            !isExpanded &&
            victory.phase === 'idle' &&
            ((isDesktop && !showLeftTvConsole) || (!isDesktop && mobileSheetMinimized && telemetry.isDocked)) && (
              <motion.div
                key={`banner-${activeStation.id}`}
                data-tour="mobile-station-banner"
                initial={{ opacity: 0, y: 16, scale: 0.97 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 12, scale: 0.97 }}
                transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
                onClick={() =>
                  isDesktop ? setLeftTvMinimized(false) : setMobileSheetMinimized(false)
                }
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    if (isDesktop) setLeftTvMinimized(false);
                    else setMobileSheetMinimized(false);
                  }
                }}
                style={pillStyle}
                className={`pointer-events-auto w-full max-w-md px-3.5 py-2 rounded-2xl backdrop-blur-2xl cursor-pointer flex items-center justify-between gap-2.5 transition-transform hover:scale-[1.005] ${glassPillCls}`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  {ActiveIcon && (
                    <div
                      className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
                        isNight ? 'bg-white/10 text-white' : 'bg-slate-200/80 text-slate-900'
                      }`}
                    >
                      <ActiveIcon className="w-3.5 h-3.5" />
                    </div>
                  )}
                  <div className="min-w-0">
                    <span className={`block text-[9px] font-bold uppercase tracking-wider ${subtleText}`}>
                      Station {activeStation.code} · {activeStation.shortLabel}
                    </span>
                    <p className="text-[12px] font-semibold truncate">{activeStation.title}</p>
                  </div>
                </div>

                <span
                  className={`shrink-0 px-2.5 py-1 rounded-lg text-[11px] font-semibold ${primaryBtn}`}
                >
                  Open
                </span>
              </motion.div>
            )}
        </AnimatePresence>

        <div className="flex xl:hidden pointer-events-auto w-full max-w-md items-center justify-between gap-1.5">
          <button
            type="button"
            onClick={() => stepStation(-1)}
            aria-label="Previous station"
            style={pillStyle}
            className={`h-11 w-11 rounded-2xl backdrop-blur-xl flex items-center justify-center shrink-0 transition-transform active:scale-[0.96] ${glassPillCls}`}
          >
            <ChevronLeft className="w-4 h-4" />
          </button>

          <button
            type="button"
            data-tour="mobile-next-btn"
            onClick={() => stepStation(1)}
            aria-label={`Drive to ${nextStation.shortLabel}`}
            className={`flex-1 h-11 px-3.5 rounded-2xl text-[12px] sm:text-[13px] font-semibold inline-flex items-center justify-center gap-1.5 shadow-lg transition-transform active:scale-[0.98] ${primaryBtn}`}
          >
            <span className="truncate">
              {telemetry.isDocked
                ? `Drive to ${nextStation.shortLabel}`
                : telemetry.speedKmh > 6
                  ? `Driving · Next: ${nextStation.shortLabel}`
                  : `Drive to ${nextStation.shortLabel}`}
            </span>
            <ChevronRight className="w-4 h-4 shrink-0" />
          </button>

          <div data-tour="mobile-pedals" className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              aria-label="Brake or Reverse"
              title="Hold to brake or reverse"
              onPointerDown={() => setInputFlag('backward', true)}
              onPointerUp={() => setInputFlag('backward', false)}
              onPointerLeave={() => setInputFlag('backward', false)}
              onPointerCancel={() => setInputFlag('backward', false)}
              style={pillStyle}
              className={`h-11 w-10 rounded-2xl backdrop-blur-xl touch-none flex items-center justify-center transition-transform active:scale-[0.95] ${glassPillCls}`}
            >
              <Rewind className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              aria-label="Hold for Manual Gas"
              title="Hold to accelerate manually"
              onPointerDown={() => setInputFlag('forward', true)}
              onPointerUp={() => setInputFlag('forward', false)}
              onPointerLeave={() => setInputFlag('forward', false)}
              onPointerCancel={() => setInputFlag('forward', false)}
              style={pillStyle}
              className={`h-11 w-10 rounded-2xl backdrop-blur-xl touch-none flex items-center justify-center transition-transform active:scale-[0.95] ${glassPillCls}`}
            >
              <Play className="w-3.5 h-3.5 fill-current" />
            </button>
          </div>
        </div>

        {/* Desktop Direct Classic Website Shortcut (mirrors Exit Pit Stop button on Classic View) */}
        <button
          type="button"
          onClick={handleDirectClassicSite}
          title="Open Classic Website directly without Pit Stop"
          aria-label="Open Classic Website directly"
          className={`pointer-events-auto hidden xl:inline-flex items-center gap-2 fixed bottom-5 right-5 z-40 px-4 py-2.5 rounded-2xl text-[12px] font-semibold whitespace-nowrap shadow-xl border transition-transform duration-300 active:scale-[0.98] ${
            isNight
              ? 'bg-white text-slate-950 border-white/20 hover:bg-neutral-200'
              : 'bg-slate-900 text-white border-slate-900 hover:bg-black'
          }`}
        >
          <Layers className="w-3.5 h-3.5 shrink-0" />
          <span>Classic Website</span>
        </button>
      </div>

      {/* FULL-SCREEN APPLE KEYNOTE STATION REVEAL OVERLAY */}
      <AnimatePresence>
        {activeStation && isExpanded && (
          <motion.div
            key={`reveal-${activeStation.id}`}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.24 }}
            onClick={() => setIsExpanded(false)}
            className="fixed inset-0 z-50 bg-black/55 backdrop-blur-md flex items-center justify-center p-2.5 sm:p-6 md:p-10"
          >
            <motion.section
              initial={{ opacity: 0, y: 24, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 20, scale: 0.96 }}
              transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
              onClick={(e) => e.stopPropagation()}
              style={sheetStyle}
              className={`w-full max-w-4xl max-h-[86dvh] overflow-y-auto rounded-2xl sm:rounded-3xl p-4 sm:p-8 backdrop-blur-2xl ${revealSheetCls}`}
            >
              <div className="flex flex-wrap items-center justify-between gap-3 pb-5 mb-6 border-b border-current/15">
                <div className="flex items-center gap-3">
                  {ActiveIcon && (
                    <div
                      className={`w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 ${
                        isNight ? 'bg-white/10 text-white' : 'bg-slate-200 text-slate-900'
                      }`}
                    >
                      <ActiveIcon className="w-5 h-5" />
                    </div>
                  )}
                  <div>
                    <p className={`text-[11px] font-semibold uppercase tracking-wider ${subtleText}`}>
                      Station {activeStation.code} · {activeStation.shortLabel}
                    </p>
                    <h2 className="text-xl sm:text-2xl font-semibold leading-tight">
                      {activeStation.title}
                    </h2>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => stepStation(-1)}
                    aria-label="Previous station"
                    className={`inline-flex items-center gap-1 px-3 py-2 rounded-xl text-[12px] font-semibold transition-transform active:scale-[0.98] ${secondaryBtn}`}
                  >
                    <ChevronLeft className="w-4 h-4" />
                    <span className="hidden sm:inline">Previous</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => stepStation(1)}
                    className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-[12px] font-semibold transition-transform active:scale-[0.98] ${primaryBtn}`}
                  >
                    <span>Drive to {nextStation.shortLabel}</span>
                    <ChevronRight className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsExpanded(false)}
                    aria-label="Return to 3D circuit"
                    className={`p-2 rounded-xl transition-transform active:scale-95 ${secondaryBtn}`}
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <StationContentView
                stationId={activeStation.id}
                isNight={isNight}
                compact={false}
                onSelectProject={onSelectProject}
                onContactVictory={handleContactVictory}
                onContactFailure={handleContactFailure}
                onEnterClassicSite={handleTriggerClassicPitStop}
                onOpenClassicDirect={handleDirectClassicSite}
              />
            </motion.section>
          </motion.div>
        )}
      </AnimatePresence>

      {/* FIRST-VISIT INTERACTIVE SPOTLIGHT WALKTHROUGH TOUR */}
      <SpotlightTour
        open={showTour && isOpen && !isExpanded && !isModalOpen}
        deviceClass={profile.deviceClass}
        isNight={isNight}
        onClose={handleCloseTour}
      />

      {/* FREE CAMERA ACTIVE HINT + QUICK CHASE RESET */}
      <AnimatePresence>
        {cameraMode === 'free' && !isExpanded && !showTour && victory.phase === 'idle' && (
          <motion.div
            key="free-cam-hint"
            initial={{ opacity: 0, y: -8, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -6, scale: 0.96 }}
            transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
            className="pointer-events-none fixed top-[108px] sm:top-[116px] xl:top-[76px] left-3 right-3 z-20 flex justify-center"
          >
            <div
              style={pillStyle}
              className={`pointer-events-auto px-3 py-1.5 rounded-2xl flex items-center gap-2.5 text-[11px] font-medium ${glassPillCls}`}
            >
              <span className="w-2 h-2 rounded-full bg-amber-400 shrink-0" />
              <span className="truncate">Free Orbit · Drag to look · Scroll/Pinch zoom</span>
              <button
                type="button"
                onClick={() => setCameraMode('chase')}
                className={`px-2 py-0.5 rounded-lg text-[10px] font-semibold transition-transform active:scale-95 ${primaryBtn}`}
              >
                Chase Cam
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* PIT STOP 2.0S TYRE CHANGE & GREEN LIGHT LAUNCH BANNER */}
      <AnimatePresence>
        {pitExitPhase !== 'idle' && (
          <motion.div
            key={`pit-exit-${pitExitPhase}`}
            initial={{ opacity: 0, y: 16, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.96 }}
            transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
            className="pointer-events-none fixed bottom-24 sm:bottom-20 left-3 right-3 z-40 flex justify-center"
          >
            <div
              style={pillStyle}
              className={`px-4 py-2.5 rounded-2xl flex flex-col gap-1.5 min-w-[235px] ${glassPillCls}`}
            >
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <span
                    className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                      pitExitPhase === 'tyre_swap' ? 'bg-amber-400' : 'bg-emerald-500'
                    }`}
                  />
                  <span className="text-[12px] font-semibold tracking-wide">
                    {pitExitPhase === 'tyre_swap'
                      ? 'Pit Crew · Changing Tyres'
                      : 'Green Light · Launching from Pit Stop'}
                  </span>
                </div>
                {pitExitPhase === 'tyre_swap' && (
                  <span className={`text-[11px] font-semibold tabular-nums ${subtleText}`}>
                    {pitServiceSecLeft.toFixed(1)}s
                  </span>
                )}
              </div>
              {pitExitPhase === 'tyre_swap' && (
                <div className="h-1 w-full rounded-full bg-current/15 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-amber-400 transition-[width] duration-75"
                    style={{
                      width: `${Math.min(
                        100,
                        Math.max(0, ((PIT_SERVICE_SEC - pitServiceSecLeft) / PIT_SERVICE_SEC) * 100)
                      )}%`,
                    }}
                  />
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

export default MedTechRoverWorld;
