import * as THREE from 'three';
import brainWeightsJson from './f1BrainWeights.json';

export const LIDAR_ANGLES_RAD = brainWeightsJson.lidarAnglesDeg.map((d) => (d * Math.PI) / 180);
export const LIDAR_MAX_RANGE_M = brainWeightsJson.lidarMaxRangeM;
export const BRAIN_WHEELBASE_M = brainWeightsJson.wheelbaseM;
export const BRAIN_MAX_STEER_RAD = brainWeightsJson.maxSteerRad;
export const BRAIN_AERO_TOP_SPEED_MPS = brainWeightsJson.aeroTopSpeedMps;
export const BRAIN_SPEED_NORM_SCALE = brainWeightsJson.speedNormScale;
export const BRAIN_VALIDATION = brainWeightsJson.validation;
export const BRAIN_ARCHITECTURE = brainWeightsJson.architecture;

const IN_DIM = 14;
const H1_DIM = 64;
const H2_DIM = 32;
const OUT_DIM = 4;
const HALF_ROAD_W = 3.25;
const LUT_N = 1024;

function flattenWeights(mat: number[][]): Float32Array {
  const rows = mat.length;
  const cols = mat[0].length;
  const arr = new Float32Array(rows * cols);
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      arr[r * cols + c] = mat[r][c];
    }
  }
  return arr;
}

const W1 = flattenWeights(brainWeightsJson.W1);
const b1 = new Float32Array(brainWeightsJson.b1);
const W2 = flattenWeights(brainWeightsJson.W2);
const b2 = new Float32Array(brainWeightsJson.b2);
const W3 = flattenWeights(brainWeightsJson.W3);
const b3 = new Float32Array(brainWeightsJson.b3);

const scratchH1 = new Float32Array(H1_DIM);
const scratchH2 = new Float32Array(H2_DIM);
const scratchOut = new Float32Array(OUT_DIM);

export interface TrackLut {
  n: number;
  length: number;
  xs: Float32Array;
  ys: Float32Array;
  zs: Float32Array;
  txs: Float32Array;
  tys: Float32Array;
  tzs: Float32Array;
  rxs: Float32Array;
  rzs: Float32Array;
  yaws: Float32Array;
  leftBx: Float32Array;
  leftBz: Float32Array;
  rightBx: Float32Array;
  rightBz: Float32Array;
}

export interface NeuralPilotState {
  obs: Float32Array;
  raysNorm: Float32Array;
  steerCmd: number;
  throttleCmd: number;
  brakeCmd: number;
  optimalSpeedMps: number;
  nearestIdx: number;
  u: number;
  y: number;
  latOffset: number;
  tx: number;
  ty: number;
  tz: number;
  rx: number;
  rz: number;
  roadYaw: number;
}

export function createNeuralPilotState(): NeuralPilotState {
  return {
    obs: new Float32Array(IN_DIM),
    raysNorm: new Float32Array(7).fill(1),
    steerCmd: 0,
    throttleCmd: 0,
    brakeCmd: 0,
    optimalSpeedMps: BRAIN_AERO_TOP_SPEED_MPS,
    nearestIdx: 0,
    u: 0,
    y: 0,
    latOffset: 0,
    tx: 0,
    ty: 0,
    tz: -1,
    rx: 1,
    rz: 0,
    roadYaw: 0,
  };
}

export function wrapAngleRad(a: number): number {
  return ((((a + Math.PI) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI)) - Math.PI;
}

export function buildTrackLut(curve: THREE.CatmullRomCurve3): TrackLut {
  const n = LUT_N;
  const xs = new Float32Array(n);
  const ys = new Float32Array(n);
  const zs = new Float32Array(n);
  const txs = new Float32Array(n);
  const tys = new Float32Array(n);
  const tzs = new Float32Array(n);
  const rxs = new Float32Array(n);
  const rzs = new Float32Array(n);
  const yaws = new Float32Array(n);
  const leftBx = new Float32Array(n);
  const leftBz = new Float32Array(n);
  const rightBx = new Float32Array(n);
  const rightBz = new Float32Array(n);

  const p = new THREE.Vector3();
  const t = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);
  const r = new THREE.Vector3();

  for (let i = 0; i < n; i++) {
    const u = i / n;
    curve.getPointAt(u, p);
    curve.getTangentAt(u, t);
    r.crossVectors(t, up).normalize();

    xs[i] = p.x;
    ys[i] = p.y;
    zs[i] = p.z;
    txs[i] = t.x;
    tys[i] = t.y;
    tzs[i] = t.z;
    rxs[i] = r.x;
    rzs[i] = r.z;
    yaws[i] = Math.atan2(-t.x, -t.z);
    leftBx[i] = p.x - r.x * HALF_ROAD_W;
    leftBz[i] = p.z - r.z * HALF_ROAD_W;
    rightBx[i] = p.x + r.x * HALF_ROAD_W;
    rightBz[i] = p.z + r.z * HALF_ROAD_W;
  }

  return {
    n,
    length: curve.getLength(),
    xs,
    ys,
    zs,
    txs,
    tys,
    tzs,
    rxs,
    rzs,
    yaws,
    leftBx,
    leftBz,
    rightBx,
    rightBz,
  };
}

function findNearestIdx(lut: TrackLut, x: number, z: number, hintIdx: number): number {
  const { n, xs, zs } = lut;
  let bestI = ((hintIdx % n) + n) % n;
  let bestD2 = Infinity;

  if (hintIdx >= 0) {
    for (let k = -48; k <= 48; k++) {
      const idx = (hintIdx + k + n) % n;
      const dx = x - xs[idx];
      const dz = z - zs[idx];
      const d2 = dx * dx + dz * dz;
      if (d2 < bestD2) {
        bestD2 = d2;
        bestI = idx;
      }
    }
    if (bestD2 < 100) return bestI;
  }

  bestD2 = Infinity;
  for (let i = 0; i < n; i++) {
    const dx = x - xs[i];
    const dz = z - zs[i];
    const d2 = dx * dx + dz * dz;
    if (d2 < bestD2) {
      bestD2 = d2;
      bestI = i;
    }
  }
  return bestI;
}

function raySegmentHit(
  ox: number,
  oz: number,
  rdx: number,
  rdz: number,
  ax: number,
  az: number,
  bx: number,
  bz: number
): number {
  const sx = bx - ax;
  const sz = bz - az;
  const denom = rdx * sz - rdz * sx;
  if (Math.abs(denom) < 1e-8) return LIDAR_MAX_RANGE_M;
  const qx = ax - ox;
  const qz = az - oz;
  const t = (qx * sz - qz * sx) / denom;
  if (t <= 0 || t >= LIDAR_MAX_RANGE_M) return LIDAR_MAX_RANGE_M;
  const u = (qx * rdz - qz * rdx) / denom;
  return u >= 0 && u <= 1 ? t : LIDAR_MAX_RANGE_M;
}

function forwardBrainMlp(obs: Float32Array): Float32Array {
  for (let j = 0; j < H1_DIM; j++) {
    let sum = b1[j];
    for (let i = 0; i < IN_DIM; i++) {
      sum += obs[i] * W1[i * H1_DIM + j];
    }
    scratchH1[j] = Math.tanh(sum);
  }
  for (let j = 0; j < H2_DIM; j++) {
    let sum = b2[j];
    for (let i = 0; i < H1_DIM; i++) {
      sum += scratchH1[i] * W2[i * H2_DIM + j];
    }
    scratchH2[j] = Math.tanh(sum);
  }
  for (let j = 0; j < OUT_DIM; j++) {
    let sum = b3[j];
    for (let i = 0; i < H2_DIM; i++) {
      sum += scratchH2[i] * W3[i * OUT_DIM + j];
    }
    if (j === 0) {
      scratchOut[0] = Math.tanh(sum);
    } else {
      const clamped = Math.max(-12, Math.min(12, sum));
      scratchOut[j] = 1 / (1 + Math.exp(-clamped));
    }
  }
  return scratchOut;
}

/**
 * Queries real egocentric 7-ray LiDAR boundary distances + 125-step road horizon,
 * runs the trained uncapped F1 MLP (14 -> 64 -> 32 -> 4) with zero allocations,
 * and outputs autonomous steer, throttle, brake, and optimal corner/straight speed.
 */
export function runNeuralPilotFrame(
  lut: TrackLut,
  x: number,
  z: number,
  carYaw: number,
  speedMps: number,
  hintIdx: number,
  out: NeuralPilotState
): NeuralPilotState {
  const { n, xs, ys, zs, txs, tys, tzs, rxs, rzs, yaws, leftBx, leftBz, rightBx, rightBz } = lut;
  const idx = findNearestIdx(lut, x, z, hintIdx);
  const dx = x - xs[idx];
  const dz = z - zs[idx];
  const lat = dx * rxs[idx] + dz * rzs[idx];
  const along = dx * txs[idx] + dz * tzs[idx];
  const stepM = lut.length / n;
  const fracU = ((idx + along / stepM) / n + 1) % 1;

  for (let ri = 0; ri < LIDAR_ANGLES_RAD.length; ri++) {
    const rayYaw = carYaw + LIDAR_ANGLES_RAD[ri];
    const rdx = -Math.sin(rayYaw);
    const rdz = -Math.cos(rayYaw);
    let bestD = LIDAR_MAX_RANGE_M;

    for (let k = -8; k < 88; k += 4) {
      const i0 = (idx + k + n) % n;
      const i1 = (i0 + 4) % n;
      const dl = raySegmentHit(x, z, rdx, rdz, leftBx[i0], leftBz[i0], leftBx[i1], leftBz[i1]);
      if (dl < bestD) bestD = dl;
      const dr = raySegmentHit(x, z, rdx, rdz, rightBx[i0], rightBz[i0], rightBx[i1], rightBz[i1]);
      if (dr < bestD) bestD = dr;
    }
    const normD = bestD / LIDAR_MAX_RANGE_M;
    out.raysNorm[ri] = normD;
    out.obs[ri] = normD;
  }

  const an = (idx + 12) % n;
  const am = (idx + 38) % n;
  const af = (idx + 86) % n;
  const ahFar2 = (idx + 125) % n;

  const headingErr = wrapAngleRad(yaws[(idx + 4) % n] - carYaw);
  const dotNear = txs[idx] * tzs[an] - tzs[idx] * txs[an];
  const dotMid = txs[idx] * tzs[am] - tzs[idx] * txs[am];
  const dotFar = txs[an] * tzs[af] - tzs[an] * txs[af];
  const dotHorizon = txs[am] * tzs[ahFar2] - tzs[am] * txs[ahFar2];

  out.obs[7] = Math.max(-1.5, Math.min(1.5, lat / HALF_ROAD_W));
  out.obs[8] = Math.sin(headingErr);
  out.obs[9] = Math.max(-1, Math.min(1, dotNear * 3.0));
  out.obs[10] = Math.max(-1, Math.min(1, dotMid * 2.4));
  out.obs[11] = Math.max(-1, Math.min(1, dotFar * 2.0));
  out.obs[12] = Math.min(1, Math.abs(dotHorizon) * 2.0);
  out.obs[13] = Math.max(0, Math.min(1.2, Math.abs(speedMps) / BRAIN_SPEED_NORM_SCALE));

  const action = forwardBrainMlp(out.obs);

  out.steerCmd = action[0];
  out.throttleCmd = action[1];
  out.brakeCmd = action[2];
  out.optimalSpeedMps = Math.max(
    18.0,
    Math.min(BRAIN_AERO_TOP_SPEED_MPS, action[3] * BRAIN_SPEED_NORM_SCALE)
  );
  out.nearestIdx = idx;
  out.u = fracU;
  out.y = ys[idx] + tys[idx] * along;
  out.latOffset = lat;
  out.tx = txs[idx];
  out.ty = tys[idx];
  out.tz = tzs[idx];
  out.rx = rxs[idx];
  out.rz = rzs[idx];
  out.roadYaw = yaws[idx];

  return out;
}

export function updatePostStepTrackPose(
  lut: TrackLut,
  x: number,
  z: number,
  out: NeuralPilotState
): void {
  const { n, xs, ys, zs, txs, tys, tzs, rxs, rzs, yaws } = lut;
  const idx = findNearestIdx(lut, x, z, out.nearestIdx);
  const dx = x - xs[idx];
  const dz = z - zs[idx];
  const lat = dx * rxs[idx] + dz * rzs[idx];
  const along = dx * txs[idx] + dz * tzs[idx];
  const stepM = lut.length / n;
  out.nearestIdx = idx;
  out.u = ((idx + along / stepM) / n + 1) % 1;
  out.y = ys[idx] + tys[idx] * along;
  out.latOffset = lat;
  out.tx = txs[idx];
  out.ty = tys[idx];
  out.tz = tzs[idx];
  out.rx = rxs[idx];
  out.rz = rzs[idx];
  out.roadYaw = yaws[idx];
}
