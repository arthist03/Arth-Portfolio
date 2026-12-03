import * as THREE from 'three';

export type StationId =
  | 'about'
  | 'research'
  | 'education'
  | 'experience'
  | 'projects'
  | 'contact'
  | 'pitstop';

export interface StationSpec {
  id: StationId;
  code: string;
  title: string;
  subtitle: string;
  shortLabel: string;
  u: number;
  accentHex: string;
  /** Right/over-road position for the 3D monument exhibit (+ right, - left, 0 over road) */
  shoulderSide: number;
}

/**
 * Exact 6-station order: ABOUT -> RESEARCH -> EDUCATION -> EXPERIENCE -> PROJECTS -> CONTACT
 * Distributed around a continuous closed 360-degree F1 circuit loop (u in [0, 1)).
 */
export const STATIONS: StationSpec[] = [
  {
    id: 'about',
    code: '01',
    title: 'Arth Kadiya',
    subtitle: 'AI/ML & Biomedical Engineer at IIT Jodhpur & AIIMS Jodhpur',
    shortLabel: 'About',
    u: 0.02,
    accentHex: '#f59e0b',
    shoulderSide: 7.4,
  },
  {
    id: 'research',
    code: '02',
    title: 'Springer Nature Publication',
    subtitle: '95.85% AUC-ROC Clinical EHG Preterm Birth Classification (2026)',
    shortLabel: 'Research',
    u: 0.305,
    accentHex: '#10b981',
    shoulderSide: 7.5,
  },
  {
    id: 'education',
    code: '03',
    title: 'Academic Background',
    subtitle: 'IIT Jodhpur & AIIMS Jodhpur · MIT Manipal · Ganpat University',
    shortLabel: 'Education',
    u: 0.455,
    accentHex: '#eab308',
    shoulderSide: 0, // Towering Titanium Academic Gateway Arch spanning across the circuit!
  },
  {
    id: 'experience',
    code: '04',
    title: 'Professional Experience',
    subtitle: 'Surgical Robotics Vision @ SS Innovations · IEEE Bombay · Hospitals',
    shortLabel: 'Experience',
    u: 0.61,
    accentHex: '#0ea5e9',
    shoulderSide: 7.8,
  },
  {
    id: 'projects',
    code: '05',
    title: 'Selected Engineering Projects',
    subtitle: 'Medical AI, Real-Time Computer Vision, Edge TFLite & Robotics',
    shortLabel: 'Projects',
    u: 0.77,
    accentHex: '#6366f1',
    shoulderSide: 7.6,
  },
  {
    id: 'contact',
    code: '06',
    title: 'Direct Contact & Collaborations',
    subtitle: 'Open for Clinical ML, Surgical Robotics & Medical Tech Roles',
    shortLabel: 'Contact',
    u: 0.98,
    accentHex: '#3b82f6',
    shoulderSide: 7.4,
  },
];

/**
 * Right-side C-shaped Pit Lane branching cleanly off the 520m main straight before Contact,
 * running dead parallel through the Pit Stop Complex, and rejoining cleanly before Contact.
 */
export const PIT_ENTRY_U = 0.9;
export const PIT_EXIT_U = 0.966;
export const PIT_BOX_T = 0.50;

export const PIT_STOP_SPEC: StationSpec = {
  id: 'pitstop',
  code: 'PIT',
  title: 'Classic Website Pit Stop',
  subtitle: 'Box Box · Pit Lane Side Road for Traditional Editorial Portfolio',
  shortLabel: 'Pit Stop',
  u: 0.933,
  accentHex: '#dc2626',
  shoulderSide: 6.4,
};

/**
 * Expanded ~1.52 km Real-GP F1 circuit featuring a continuous ~520m full-throttle main straight
 * along x = 0 feeding Turn 1 braking, flowing elevated esses, carousel, and double-apex return.
 */
export const JOURNEY_CONTROL_POINTS: [number, number, number][] = [
  [0, 0.0, 50],
  [0, 0.0, -85],
  [0, 0.0, -225],
  [0, 0.0, -345],
  [-22, 0.6, -382],
  [-84, 2.2, -365],
  [-96, 3.8, -270],
  [-56, 5.0, -172],
  [-100, 5.8, -75],
  [-78, 4.2, 42],
  [-94, 2.2, 162],
  [-78, 0.9, 272],
  [-38, 0.2, 315],
  [0, 0.0, 290],
  [0, 0.0, 212],
  [0, 0.0, 132],
];

export function createJourneyCurve(): THREE.CatmullRomCurve3 {
  const pts = JOURNEY_CONTROL_POINTS.map(([x, y, z]) => new THREE.Vector3(x, y, z));
  return new THREE.CatmullRomCurve3(pts, true, 'centripetal', 0.5);
}

/**
 * Builds the real Formula 1 right-side Pit Lane chord (~104m) tangent-locked at
 * PIT_ENTRY_U (0.800) and PIT_EXIT_U (0.902) to < 0.02 deg, running dead-straight
 * (+12.8m parallel alongside Main Road) past the long multi-garage Pit Complex.
 */
export function createPitLaneCurve(mainCurve: THREE.CatmullRomCurve3): THREE.CatmullRomCurve3 {
  const up = new THREE.Vector3(0, 1, 0);
  const pIn = mainCurve.getPointAt(PIT_ENTRY_U);
  const tIn = mainCurve.getTangentAt(PIT_ENTRY_U);
  const pOut = mainCurve.getPointAt(PIT_EXIT_U);
  const tOut = mainCurve.getTangentAt(PIT_EXIT_U);

  const chordDir = pOut.clone().sub(pIn).normalize();
  const rightStraight = new THREE.Vector3().crossVectors(chordDir, up).normalize();
  const pitOffset = 12.8;

  const pitPts = [
    pIn.clone(),
    pIn.clone().addScaledVector(tIn, 6.5),
    pIn.clone().lerp(pOut, 0.22).addScaledVector(rightStraight, pitOffset),
    pIn.clone().lerp(pOut, 0.36).addScaledVector(rightStraight, pitOffset),
    pIn.clone().lerp(pOut, 0.50).addScaledVector(rightStraight, pitOffset),
    pIn.clone().lerp(pOut, 0.64).addScaledVector(rightStraight, pitOffset),
    pIn.clone().lerp(pOut, 0.78).addScaledVector(rightStraight, pitOffset),
    pOut.clone().addScaledVector(tOut, -6.5),
    pOut.clone(),
  ];

  return new THREE.CatmullRomCurve3(pitPts, false, 'centripetal', 0.5);
}

/**
 * Computes a steady F1 track trajectory: holds centerline cleanly on straight/gentle sections,
 * carving smooth apex lines (+/-1.4m) inside sharper corners and centering on station dock plates.
 */
export function buildRacingLineSampler(curve: THREE.CatmullRomCurve3) {
  const N = 480;
  const kappa = new Float32Array(N);
  const up = new THREE.Vector3(0, 1, 0);
  const right = new THREE.Vector3();

  for (let i = 0; i < N; i++) {
    const u0 = i / N;
    const u1 = ((i + 4) % N) / N;
    const t0 = curve.getTangentAt(u0);
    const t1 = curve.getTangentAt(u1);
    right.crossVectors(t0, up).normalize();
    kappa[i] = (t1.x - t0.x) * right.x + (t1.z - t0.z) * right.z;
  }

  const avgWindow = (arr: Float32Array, idx: number, radius: number) => {
    let sum = 0;
    let wSum = 0;
    for (let k = -radius; k <= radius; k++) {
      const w = radius + 1 - Math.abs(k);
      sum += arr[(idx + k + N) % N] * w;
      wSum += w;
    }
    return sum / wSum;
  };

  const rawOffset = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    const kLocal = avgWindow(kappa, i, 5);
    const kWide = avgWindow(kappa, i, 26);
    const diff = kLocal - 0.82 * kWide;
    // Soft deadzone so gentle bends stay smoothly near track center instead of weaving
    const signedTrim =
      Math.abs(diff) > 0.035 ? Math.sign(diff) * (Math.abs(diff) - 0.035) : 0;
    rawOffset[i] = Math.max(-1.45, Math.min(1.45, signedTrim * 22.0));
  }

  const centerAnchors = [...STATIONS.map((s) => s.u), PIT_ENTRY_U, PIT_EXIT_U];
  const offsets = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    let base = avgWindow(rawOffset, i, 8);
    const u = i / N;
    // Center onto station plate and Pit Entry / Exit junctions (|du| < 0.025)
    for (let s = 0; s < centerAnchors.length; s++) {
      let d = u - centerAnchors[s];
      if (d > 0.5) d -= 1;
      if (d < -0.5) d += 1;
      const ad = Math.abs(d);
      if (ad < 0.025) {
        const blend = Math.max(0, Math.min(1, (ad - 0.007) / 0.018));
        base *= blend * blend * (3 - 2 * blend);
      }
    }
    offsets[i] = base;
  }

  return (u: number): { offset: number; headingDeltaRad: number } => {
    const wrapped = ((u % 1) + 1) % 1;
    const f = wrapped * N;
    const i0 = Math.floor(f) % N;
    const i1 = (i0 + 1) % N;
    const frac = f - Math.floor(f);
    const offset = offsets[i0] * (1 - frac) + offsets[i1] * frac;
    const iPrev = (i0 - 1 + N) % N;
    const iNext = (i0 + 2) % N;
    const dOffsetPerStep = (offsets[iNext] - offsets[iPrev]) / 3.0;
    const headingDeltaRad = Math.atan2(dOffsetPerStep, 1.9);
    return { offset, headingDeltaRad };
  };
}

export interface RoadSample {
  x: number;
  y: number;
  z: number;
  distSq: number;
}

/**
 * Computes glitch-free terrain elevation for any (x, z) world coordinate:
 * hugs smoothly beneath nearby track shoulders (-0.16m, zero self-intersection on curves!)
 * and rises cleanly into natural coastal hills and horizon ridges farther away.
 */
export function buildTerrainSampler(
  curve: THREE.CatmullRomCurve3,
  pitCurve?: THREE.CatmullRomCurve3
) {
  const sampleCount = 440;
  const pts: { x: number; y: number; z: number }[] = [];
  const tmp = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);
  const right = new THREE.Vector3();
  for (let i = 0; i < sampleCount; i++) {
    curve.getPointAt(i / sampleCount, tmp);
    pts.push({ x: tmp.x, y: tmp.y, z: tmp.z });
  }
  // Flatten terrain bed smoothly across the C-shaped Pit Lane & Pit Garage Pad
  if (pitCurve) {
    const pitSamples = 64;
    const tan = new THREE.Vector3();
    for (let i = 0; i <= pitSamples; i++) {
      const t = i / pitSamples;
      pitCurve.getPointAt(t, tmp);
      pitCurve.getTangentAt(t, tan);
      right.crossVectors(tan, up).normalize();
      pts.push({ x: tmp.x, y: tmp.y, z: tmp.z });
      // Wide flat apron behind pit lane garages in mid section
      if (t >= 0.26 && t <= 0.74) {
        pts.push({ x: tmp.x + right.x * 7.5, y: tmp.y, z: tmp.z + right.z * 7.5 });
      }
    }
  }

  // Uniform 2D spatial hash grid (O(1) local lookup) so terrain generation never blocks main thread during boot
  const cellSize = 28;
  const gridOriginX = -680;
  const gridOriginZ = -680;
  const gridCols = 48;
  const buckets = new Map<number, number[]>();
  for (let i = 0; i < pts.length; i++) {
    const gx = Math.floor((pts[i].x - gridOriginX) / cellSize);
    const gz = Math.floor((pts[i].z - gridOriginZ) / cellSize);
    const key = gz * gridCols + gx;
    const list = buckets.get(key);
    if (list) list.push(i);
    else buckets.set(key, [i]);
  }

  return (wx: number, wz: number): { height: number; roadDist: number; roadY: number } => {
    let bestDistSq = Infinity;
    let bestY = 0;
    const gx = Math.floor((wx - gridOriginX) / cellSize);
    const gz = Math.floor((wz - gridOriginZ) / cellSize);

    for (let dzCell = -1; dzCell <= 1; dzCell++) {
      for (let dxCell = -1; dxCell <= 1; dxCell++) {
        const list = buckets.get((gz + dzCell) * gridCols + (gx + dxCell));
        if (!list) continue;
        for (let k = 0; k < list.length; k++) {
          const pt = pts[list[k]];
          const dx = wx - pt.x;
          const dz = wz - pt.z;
          const d2 = dx * dx + dz * dz;
          if (d2 < bestDistSq) {
            bestDistSq = d2;
            bestY = pt.y;
          }
        }
      }
    }

    if (bestDistSq === Infinity) {
      for (let i = 0; i < pts.length; i++) {
        const dx = wx - pts[i].x;
        const dz = wz - pts[i].z;
        const d2 = dx * dx + dz * dz;
        if (d2 < bestDistSq) {
          bestDistSq = d2;
          bestY = pts[i].y;
        }
      }
    }
    const dist = Math.sqrt(bestDistSq);

    // Smoothly blend from flat roadbed foundation (< 7.2m) into multi-octave rolling foothills & alpine crags
    const t = Math.max(0, Math.min(1, (dist - 7.2) / 30.0));
    const smoothT = t * t * (3 - 2 * t);

    const hillWave =
      Math.sin(wx * 0.026) * Math.cos(wz * 0.024) * 5.2 +
      Math.sin((wx + wz) * 0.015) * 3.1 +
      Math.abs(Math.sin(wx * 0.048 - wz * 0.042)) * 2.4 +
      1.8;

    // Asymmetric distant Alpine mountain ring beyond ~395m from 1.52km circuit center (-52, -32)
    const cx = wx + 52;
    const cz = wz + 32;
    const radial = Math.sqrt(cx * cx + cz * cz);
    const rimT = Math.max(0, Math.min(1, (radial - 395) / 170));
    const ang = Math.atan2(cz, cx);
    const ridgeNoise =
      0.55 +
      0.28 * Math.sin(ang * 5.0 + 0.6) +
      0.17 * Math.cos(ang * 11.0 - 0.9) +
      0.14 * Math.abs(Math.sin(wx * 0.028 + wz * 0.025));
    const mountainRim = rimT * rimT * 54.0 * ridgeNoise;

    const roadBed = bestY - 0.14;
    const targetNatural = roadBed + hillWave + mountainRim;
    const height = roadBed * (1 - smoothT) + targetNatural * smoothT;
    return { height, roadDist: dist, roadY: bestY };
  };
}

export interface RoadMeshBundle {
  asphaltGeo: THREE.BufferGeometry;
  shoulderGeo: THREE.BufferGeometry;
  kerbLeftGeo: THREE.BufferGeometry;
  kerbRightGeo: THREE.BufferGeometry;
  barrierLeftGeo: THREE.TubeGeometry;
  barrierRightGeo: THREE.TubeGeometry;
  pitAsphaltGeo: THREE.BufferGeometry;
  pitBlendLineGeo: THREE.BufferGeometry;
  pitWallGeo: THREE.BufferGeometry;
  terrainGeo: THREE.BufferGeometry;
}

/**
 * Generates closed-loop F1 tarmac, FIA kerbs, compact safe shoulders,
 * open-fork right guardrail rails leaving clean openings for the C-shaped Pit Lane,
 * dedicated Pit Lane asphalt + FIA Pit Wall, and unified 720m terrain mesh.
 */
export function buildJourneyRoadGeometries(
  curve: THREE.CatmullRomCurve3,
  pitCurve?: THREE.CatmullRomCurve3,
  options?: { roadSegments?: number; terrainGridSegs?: number }
): RoadMeshBundle {
  const segments = options?.roadSegments ?? 780;
  const terrainSegs = options?.terrainGridSegs ?? 196;
  const roadHalfW = 3.25;
  const kerbOuterW = 3.72;
  const shoulderHalfW = 4.65; // Compact width guaranteed < minimum curve radius -> zero self-intersection!

  const asphaltPos: number[] = [];
  const asphaltUv: number[] = [];
  const asphaltIdx: number[] = [];

  const shoulderPos: number[] = [];
  const shoulderIdx: number[] = [];

  const kerbLeftPos: number[] = [];
  const kerbLeftUv: number[] = [];
  const kerbLeftIdx: number[] = [];

  const kerbRightPos: number[] = [];
  const kerbRightUv: number[] = [];
  const kerbRightIdx: number[] = [];

  const barrierLeftPts: THREE.Vector3[] = [];
  const barrierRightPts: THREE.Vector3[] = [];

  const up = new THREE.Vector3(0, 1, 0);
  const pt = new THREE.Vector3();
  const tan = new THREE.Vector3();
  const right = new THREE.Vector3();

  for (let i = 0; i <= segments; i++) {
    const u = i === segments ? 0 : i / segments;
    const uvLoop = i / segments;
    curve.getPointAt(u, pt);
    curve.getTangentAt(u, tan);

    right.crossVectors(tan, up).normalize();

    const ryRoad = pt.y + 0.045;
    const ryKerb = pt.y + 0.055;
    const ryShoulder = pt.y + 0.015;

    asphaltPos.push(
      pt.x - right.x * roadHalfW,
      ryRoad,
      pt.z - right.z * roadHalfW,
      pt.x + right.x * roadHalfW,
      ryRoad,
      pt.z + right.z * roadHalfW
    );
    asphaltUv.push(0, uvLoop * 230, 1, uvLoop * 230);

    kerbLeftPos.push(
      pt.x - right.x * kerbOuterW,
      ryKerb,
      pt.z - right.z * kerbOuterW,
      pt.x - right.x * roadHalfW,
      ryKerb,
      pt.z - right.z * roadHalfW
    );
    kerbLeftUv.push(0, uvLoop * 480, 1, uvLoop * 480);

    kerbRightPos.push(
      pt.x + right.x * roadHalfW,
      ryKerb,
      pt.z + right.z * roadHalfW,
      pt.x + right.x * kerbOuterW,
      ryKerb,
      pt.z + right.z * kerbOuterW
    );
    kerbRightUv.push(0, uvLoop * 480, 1, uvLoop * 480);

    shoulderPos.push(
      pt.x - right.x * shoulderHalfW,
      ryShoulder,
      pt.z - right.z * shoulderHalfW,
      pt.x + right.x * shoulderHalfW,
      ryShoulder,
      pt.z + right.z * shoulderHalfW
    );

    if (i < segments && i % 3 === 0) {
      barrierLeftPts.push(
        new THREE.Vector3(pt.x - right.x * 4.35, pt.y + 0.56, pt.z - right.z * 4.35)
      );
    }

    if (i < segments) {
      const a0 = i * 2;
      const a1 = a0 + 1;
      const a2 = a0 + 2;
      const a3 = a0 + 3;
      asphaltIdx.push(a0, a1, a2, a1, a3, a2);
      kerbLeftIdx.push(a0, a1, a2, a1, a3, a2);
      kerbRightIdx.push(a0, a1, a2, a1, a3, a2);
      shoulderIdx.push(a0, a1, a2, a1, a3, a2);
    }
  }

  // Open main-track right guardrail leaving clean Pit Entry & Pit Exit openings (u in [0.785, 0.902])
  const gapStart = PIT_ENTRY_U - 0.004;
  const gapEnd = PIT_EXIT_U + 0.004;
  const arcLen = 1 - (gapEnd - gapStart);
  const rightRailSteps = 220;
  for (let k = 0; k <= rightRailSteps; k++) {
    const u = (gapEnd + (k / rightRailSteps) * arcLen) % 1;
    curve.getPointAt(u, pt);
    curve.getTangentAt(u, tan);
    right.crossVectors(tan, up).normalize();
    barrierRightPts.push(
      new THREE.Vector3(pt.x + right.x * 4.35, pt.y + 0.56, pt.z + right.z * 4.35)
    );
  }

  const asphaltGeo = new THREE.BufferGeometry();
  asphaltGeo.setAttribute('position', new THREE.Float32BufferAttribute(asphaltPos, 3));
  asphaltGeo.setAttribute('uv', new THREE.Float32BufferAttribute(asphaltUv, 2));
  asphaltGeo.setIndex(asphaltIdx);
  asphaltGeo.computeVertexNormals();

  const kerbLeftGeo = new THREE.BufferGeometry();
  kerbLeftGeo.setAttribute('position', new THREE.Float32BufferAttribute(kerbLeftPos, 3));
  kerbLeftGeo.setAttribute('uv', new THREE.Float32BufferAttribute(kerbLeftUv, 2));
  kerbLeftGeo.setIndex(kerbLeftIdx);
  kerbLeftGeo.computeVertexNormals();

  const kerbRightGeo = new THREE.BufferGeometry();
  kerbRightGeo.setAttribute('position', new THREE.Float32BufferAttribute(kerbRightPos, 3));
  kerbRightGeo.setAttribute('uv', new THREE.Float32BufferAttribute(kerbRightUv, 2));
  kerbRightGeo.setIndex(kerbRightIdx);
  kerbRightGeo.computeVertexNormals();

  const shoulderGeo = new THREE.BufferGeometry();
  shoulderGeo.setAttribute('position', new THREE.Float32BufferAttribute(shoulderPos, 3));
  shoulderGeo.setIndex(shoulderIdx);
  shoulderGeo.computeVertexNormals();

  // Closed left guardrail, open right guardrail (clean fork gaps for Pit Entry & Pit Exit)
  const barrierLeftCurve = new THREE.CatmullRomCurve3(barrierLeftPts, true);
  const barrierRightCurve = new THREE.CatmullRomCurve3(barrierRightPts, false);
  const barrierLeftGeo = new THREE.TubeGeometry(barrierLeftCurve, 380, 0.085, 8, true);
  const barrierRightGeo = new THREE.TubeGeometry(barrierRightCurve, 340, 0.085, 8, false);

  // Build C-shaped side Pit Lane asphalt, yellow blend stripe, and separating FIA Pit Wall
  const activePitCurve = pitCurve ?? createPitLaneCurve(curve);
  const pitSegs = 96;
  const pitPos: number[] = [];
  const pitUv: number[] = [];
  const pitIdx: number[] = [];
  const pitLinePos: number[] = [];
  const pitLineIdx: number[] = [];
  const pitWallPts: THREE.Vector3[] = [];

  for (let i = 0; i <= pitSegs; i++) {
    const t = i / pitSegs;
    activePitCurve.getPointAt(t, pt);
    activePitCurve.getTangentAt(t, tan);
    right.crossVectors(tan, up).normalize();

    // Continuous sleek F1 Pit Lane width along dead-straight pit apron (fast lane + working bay)
    const isApron = t >= 0.20 && t <= 0.80;
    const apronBell = isApron ? Math.sin(((t - 0.20) / 0.60) * Math.PI) : 0;
    const halfWLeft = 2.65 + apronBell * 0.45;
    const halfWRight = 2.65 + apronBell * 1.15;
    const yPit = pt.y + 0.048;

    pitPos.push(
      pt.x - right.x * halfWLeft,
      yPit,
      pt.z - right.z * halfWLeft,
      pt.x + right.x * halfWRight,
      yPit,
      pt.z + right.z * halfWRight
    );
    pitUv.push(0, t * 24, 1, t * 24);

    // Crisp white/yellow Pit Lane fast-lane boundary line along left edge of working bay
    const lineOff = -1.65;
    const lineX = pt.x + right.x * lineOff;
    const lineZ = pt.z + right.z * lineOff;
    pitLinePos.push(
      lineX - right.x * 0.09,
      yPit + 0.012,
      lineZ - right.z * 0.09,
      lineX + right.x * 0.09,
      yPit + 0.012,
      lineZ + right.z * 0.09
    );

    if (t >= 0.20 && t <= 0.80) {
      pitWallPts.push(
        new THREE.Vector3(pt.x - right.x * 3.8, pt.y + 0.56, pt.z - right.z * 3.8)
      );
    }

    if (i < pitSegs) {
      const b0 = i * 2;
      pitIdx.push(b0, b0 + 1, b0 + 2, b0 + 1, b0 + 3, b0 + 2);
      pitLineIdx.push(b0, b0 + 1, b0 + 2, b0 + 1, b0 + 3, b0 + 2);
    }
  }

  const pitAsphaltGeo = new THREE.BufferGeometry();
  pitAsphaltGeo.setAttribute('position', new THREE.Float32BufferAttribute(pitPos, 3));
  pitAsphaltGeo.setAttribute('uv', new THREE.Float32BufferAttribute(pitUv, 2));
  pitAsphaltGeo.setIndex(pitIdx);
  pitAsphaltGeo.computeVertexNormals();

  const pitBlendLineGeo = new THREE.BufferGeometry();
  pitBlendLineGeo.setAttribute('position', new THREE.Float32BufferAttribute(pitLinePos, 3));
  pitBlendLineGeo.setIndex(pitLineIdx);
  pitBlendLineGeo.computeVertexNormals();

  const pitWallCurve = new THREE.CatmullRomCurve3(pitWallPts, false);
  const pitWallGeo = new THREE.TubeGeometry(pitWallCurve, 64, 0.22, 6, false);

  // Unified 1160m x 1160m Heightfield Terrain Mesh covering 1.52km track + C-shaped Pit Lane
  const terrainGeo = new THREE.PlaneGeometry(1160, 1160, terrainSegs, terrainSegs);
  terrainGeo.rotateX(-Math.PI / 2);
  terrainGeo.translate(-52, 0, -32);
  const sampleHeight = buildTerrainSampler(curve, activePitCurve);
  const posAttr = terrainGeo.getAttribute('position') as THREE.BufferAttribute;
  const roadDistCache = new Float32Array(posAttr.count);
  for (let i = 0; i < posAttr.count; i++) {
    const vx = posAttr.getX(i);
    const vz = posAttr.getZ(i);
    const sampled = sampleHeight(vx, vz);
    posAttr.setY(i, sampled.height);
    roadDistCache[i] = sampled.roadDist;
  }
  posAttr.needsUpdate = true;
  terrainGeo.computeVertexNormals();

  const normAttr = terrainGeo.getAttribute('normal') as THREE.BufferAttribute;
  const colors = new Float32Array(posAttr.count * 3);
  const turfColor = new THREE.Color('#34592c');
  const meadowColor = new THREE.Color('#476734');
  const scrubColor = new THREE.Color('#5f6c3e');
  const graniteColor = new THREE.Color('#5d646d');
  const ridgeColor = new THREE.Color('#8e959d');
  const tmpColor = new THREE.Color();

  for (let i = 0; i < posAttr.count; i++) {
    const vx = posAttr.getX(i);
    const vy = posAttr.getY(i);
    const vz = posAttr.getZ(i);
    const slope = 1 - Math.max(0, Math.min(1, normAttr.getY(i)));
    const rDist = roadDistCache[i];
    const patch = 0.5 + 0.5 * Math.sin(vx * 0.055 + vz * 0.048);

    // Trackside manicured grass -> wild meadow -> highland scrub -> steep granite cliff -> pale alpine ridge
    const roadsideT = Math.max(0, Math.min(1, (rDist - 6.0) / 14.0));
    tmpColor.copy(turfColor).lerp(meadowColor, roadsideT);
    tmpColor.lerp(scrubColor, patch * 0.45 * roadsideT);

    const rockWeight = Math.max(
      0,
      Math.min(1, (slope - 0.14) * 3.8 + (vy - 10.5) * 0.055)
    );
    if (rockWeight > 0) {
      tmpColor.lerp(graniteColor, rockWeight);
    }

    const peakWeight = Math.max(0, Math.min(1, (vy - 24.0) / 22.0));
    if (peakWeight > 0) {
      tmpColor.lerp(ridgeColor, peakWeight * 0.72);
    }

    colors[i * 3] = tmpColor.r;
    colors[i * 3 + 1] = tmpColor.g;
    colors[i * 3 + 2] = tmpColor.b;
  }
  terrainGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

  return {
    asphaltGeo,
    shoulderGeo,
    kerbLeftGeo,
    kerbRightGeo,
    barrierLeftGeo,
    barrierRightGeo,
    pitAsphaltGeo,
    pitBlendLineGeo,
    pitWallGeo,
    terrainGeo,
  };
}
