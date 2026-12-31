import * as THREE from 'three';

export interface RoadPbrMaps {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
}

export interface SurfacePbrMaps {
  map: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
}

/**
 * Generates a tileable tangent-space normal map from a scalar height buffer [0..255]
 * using central differences so directional & spotlight reflections catch true surface micro-relief.
 */
function buildNormalMapFromHeight(
  height: Float32Array,
  size: number,
  strength: number,
  wrapS: THREE.Wrapping,
  wrapT: THREE.Wrapping,
  repeatX = 1,
  repeatY = 1,
  anisotropy = 4
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const img = ctx.createImageData(size, size);
    const data = img.data;
    const inv255 = 1 / 255;

    for (let y = 0; y < size; y++) {
      const yUp = (y - 1 + size) % size;
      const yDn = (y + 1) % size;
      for (let x = 0; x < size; x++) {
        const xL = (x - 1 + size) % size;
        const xR = (x + 1) % size;

        const hL = height[y * size + xL] * inv255;
        const hR = height[y * size + xR] * inv255;
        const hU = height[yUp * size + x] * inv255;
        const hD = height[yDn * size + x] * inv255;

        const dx = (hL - hR) * strength;
        const dy = (hU - hD) * strength;
        const dz = 1.0;
        const invLen = 1 / Math.sqrt(dx * dx + dy * dy + dz * dz);

        const idx = (y * size + x) * 4;
        data[idx] = Math.round((dx * invLen * 0.5 + 0.5) * 255);
        data[idx + 1] = Math.round((dy * invLen * 0.5 + 0.5) * 255);
        data[idx + 2] = Math.round((dz * invLen * 0.5 + 0.5) * 255);
        data[idx + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = wrapS;
  tex.wrapT = wrapT;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = anisotropy;
  return tex;
}

/**
 * Photorealistic Formula-grade circuit asphalt with darkened racing-line rubber groove,
 * fine mineral aggregate micro-grain, tangent-space normal map, and spatially varying roughness map.
 */
export function createHighwayAsphaltTexture(
  isNight: boolean,
  size: 256 | 512 = 512,
  anisotropy = 8
): RoadPbrMaps {
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const cCtx = colorCanvas.getContext('2d');

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d');

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rCtx = roughCanvas.getContext('2d');

  const heightBuf = new Float32Array(size * size);
  heightBuf.fill(128);

  if (cCtx && bCtx && rCtx) {
    cCtx.fillStyle = isNight ? '#161920' : '#1f232b';
    cCtx.fillRect(0, 0, size, size);
    bCtx.fillStyle = '#808080';
    bCtx.fillRect(0, 0, size, size);

    // Base roughness profile: coarser aggregate at road edges (~0.84), smoother burnished racing groove in center (~0.42)
    const rGrad = rCtx.createLinearGradient(0, 0, size, 0);
    rGrad.addColorStop(0, 'rgb(218, 218, 218)');
    rGrad.addColorStop(0.28, 'rgb(138, 138, 138)');
    rGrad.addColorStop(0.5, 'rgb(108, 108, 108)');
    rGrad.addColorStop(0.72, 'rgb(138, 138, 138)');
    rGrad.addColorStop(1, 'rgb(218, 218, 218)');
    rCtx.fillStyle = rGrad;
    rCtx.fillRect(0, 0, size, size);

    const grad = cCtx.createLinearGradient(0, 0, size, 0);
    grad.addColorStop(0, 'rgba(0,0,0,0)');
    grad.addColorStop(0.28, 'rgba(5,7,10,0.24)');
    grad.addColorStop(0.5, 'rgba(5,7,10,0.36)');
    grad.addColorStop(0.72, 'rgba(5,7,10,0.24)');
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    cCtx.fillStyle = grad;
    cCtx.fillRect(0, 0, size, size);

    const scaleFactor = size / 512;
    const grainCount = Math.round(2400 * scaleFactor);
    for (let i = 0; i < grainCount; i++) {
      const px = (i * 107) % size;
      const py = (i * 193) % size;
      const shade = (i % 7) * 5;
      cCtx.fillStyle =
        i % 2 === 0
          ? `rgb(${30 + shade}, ${34 + shade}, ${42 + shade})`
          : `rgb(${20 + shade}, ${23 + shade}, ${29 + shade})`;
      cCtx.fillRect(px, py, 2, 2);

      const b = 100 + (i % 56);
      bCtx.fillStyle = `rgb(${b}, ${b}, ${b})`;
      bCtx.fillRect(px, py, 2, 2);

      const r = 135 + (i % 75);
      rCtx.fillStyle = `rgba(${r}, ${r}, ${r}, 0.45)`;
      rCtx.fillRect(px, py, 2, 2);

      for (let oy = 0; oy < 2; oy++) {
        for (let ox = 0; ox < 2; ox++) {
          const tx = (px + ox) % size;
          const ty = (py + oy) % size;
          heightBuf[ty * size + tx] = b;
        }
      }
    }

    const lineW = Math.max(4, Math.round(10 * scaleFactor));
    const edgePad = Math.max(6, Math.round(14 * scaleFactor));
    cCtx.fillStyle = 'rgba(248, 250, 252, 0.9)';
    cCtx.fillRect(edgePad, 0, lineW, size);
    cCtx.fillRect(size - edgePad - lineW, 0, lineW, size);

    // Painted track limit lines have smoother satin paint roughness (~0.42)
    rCtx.fillStyle = 'rgb(108, 108, 108)';
    rCtx.fillRect(edgePad, 0, lineW, size);
    rCtx.fillRect(size - edgePad - lineW, 0, lineW, size);

    const dashW = Math.max(3, Math.round(6 * scaleFactor));
    const dashLen = Math.round(84 * scaleFactor);
    cCtx.fillStyle = 'rgba(250, 204, 21, 0.65)';
    cCtx.fillRect(size / 2 - dashW / 2, Math.round(24 * scaleFactor), dashW, dashLen);
    cCtx.fillRect(size / 2 - dashW / 2, Math.round(280 * scaleFactor), dashW, dashLen);
    rCtx.fillRect(size / 2 - dashW / 2, Math.round(24 * scaleFactor), dashW, dashLen);
    rCtx.fillRect(size / 2 - dashW / 2, Math.round(280 * scaleFactor), dashW, dashLen);
  }

  const map = new THREE.CanvasTexture(colorCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.ClampToEdgeWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = anisotropy;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.ClampToEdgeWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.wrapS = THREE.ClampToEdgeWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.anisotropy = anisotropy;

  const normalMap = buildNormalMapFromHeight(
    heightBuf,
    size,
    2.6,
    THREE.ClampToEdgeWrapping,
    THREE.RepeatWrapping,
    1,
    1,
    anisotropy
  );

  return { map, bumpMap, normalMap, roughnessMap };
}

/**
 * Red & white FIA Formula 1 apex kerb stripes with chamfered concrete rumble normal & roughness maps.
 */
export function createFiaKerbMaps(isNight: boolean, anisotropy = 8): SurfacePbrMaps {
  const w = 128;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = w;
  roughCanvas.height = h;
  const rCtx = roughCanvas.getContext('2d');

  const heightBuf = new Float32Array(w * h);
  heightBuf.fill(150);

  if (ctx && rCtx) {
    ctx.fillStyle = isNight ? '#b91c1c' : '#dc2626';
    ctx.fillRect(0, 0, w, 128);
    ctx.fillStyle = isNight ? '#cbd5e1' : '#f8fafc';
    ctx.fillRect(0, 128, w, 128);

    // Semi-gloss FIA acrylic paint sheen
    rCtx.fillStyle = 'rgb(122, 122, 122)';
    rCtx.fillRect(0, 0, w, h);

    // Recessed concrete block expansion joints
    ctx.fillStyle = 'rgba(15, 23, 42, 0.28)';
    ctx.fillRect(0, 0, w, 6);
    ctx.fillRect(0, 128, w, 6);
    rCtx.fillStyle = 'rgb(220, 220, 220)';
    rCtx.fillRect(0, 0, w, 6);
    rCtx.fillRect(0, 128, w, 6);

    for (let y = 0; y < h; y++) {
      const inJoint = y < 6 || (y >= 128 && y < 134);
      const rib = y % 16 < 4 ? 195 : 155;
      for (let x = 0; x < w; x++) {
        const edgeBevel = x < 8 || x > w - 8 ? 110 : rib;
        heightBuf[y * w + x] = inJoint ? 45 : edgeBevel;
      }
    }
  }

  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = anisotropy;

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.anisotropy = anisotropy;

  // Build square normal texture cleanly on w size helper via matching canvas aspect
  const normCanvas = document.createElement('canvas');
  normCanvas.width = w;
  normCanvas.height = h;
  const nCtx = normCanvas.getContext('2d');
  if (nCtx) {
    const img = nCtx.createImageData(w, h);
    const data = img.data;
    const inv255 = 1 / 255;
    for (let y = 0; y < h; y++) {
      const yU = (y - 1 + h) % h;
      const yD = (y + 1) % h;
      for (let x = 0; x < w; x++) {
        const xL = (x - 1 + w) % w;
        const xR = (x + 1) % w;
        const dx = (heightBuf[y * w + xL] - heightBuf[y * w + xR]) * inv255 * 2.8;
        const dy = (heightBuf[yU * w + x] - heightBuf[yD * w + x]) * inv255 * 2.8;
        const dz = 1.0;
        const invL = 1 / Math.sqrt(dx * dx + dy * dy + dz * dz);
        const idx = (y * w + x) * 4;
        data[idx] = Math.round((dx * invL * 0.5 + 0.5) * 255);
        data[idx + 1] = Math.round((dy * invL * 0.5 + 0.5) * 255);
        data[idx + 2] = Math.round((dz * invL * 0.5 + 0.5) * 255);
        data[idx + 3] = 255;
      }
    }
    nCtx.putImageData(img, 0, 0);
  }
  const normalMap = new THREE.CanvasTexture(normCanvas);
  normalMap.wrapS = THREE.RepeatWrapping;
  normalMap.wrapT = THREE.RepeatWrapping;
  normalMap.anisotropy = anisotropy;

  return { map, normalMap, roughnessMap };
}

export function createFiaKerbTexture(isNight: boolean, anisotropy = 8): THREE.CanvasTexture {
  const { map, normalMap, roughnessMap } = createFiaKerbMaps(isNight, anisotropy);
  normalMap.dispose();
  roughnessMap.dispose();
  return map;
}

/**
 * Seamless high-craft micro-detail organic terrain grain, tangent-space normal map, and roughness map.
 */
export function createTerrainMaps(
  isNight: boolean,
  size: 256 | 512 = 512,
  anisotropy = 8
): RoadPbrMaps {
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const cCtx = colorCanvas.getContext('2d');

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d');

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rCtx = roughCanvas.getContext('2d');

  const heightBuf = new Float32Array(size * size);
  heightBuf.fill(128);

  if (cCtx && bCtx && rCtx) {
    cCtx.fillStyle = isNight ? '#334155' : '#e4e8de';
    cCtx.fillRect(0, 0, size, size);
    bCtx.fillStyle = '#808080';
    bCtx.fillRect(0, 0, size, size);
    rCtx.fillStyle = 'rgb(232, 232, 232)';
    rCtx.fillRect(0, 0, size, size);

    let seed = 1337;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };

    const terrainScale = size / 512;
    const patchCount = Math.round(140 * terrainScale);
    for (let i = 0; i < patchCount; i++) {
      const cx = rand() * size;
      const cy = rand() * size;
      const rx = (14 + rand() * 34) * terrainScale;
      const ry = (10 + rand() * 26) * terrainScale;
      const v = isNight ? Math.round(45 + rand() * 32) : Math.round(205 + rand() * 42);
      const warmShift = rand() > 0.65 ? 8 : 0;
      cCtx.fillStyle = `rgba(${v + warmShift}, ${v + 4}, ${Math.max(0, v - 6)}, 0.16)`;
      const roughPatch = Math.round(200 + rand() * 50);
      rCtx.fillStyle = `rgba(${roughPatch}, ${roughPatch}, ${roughPatch}, 0.28)`;

      for (const ox of [-size, 0, size]) {
        for (const oy of [-size, 0, size]) {
          if (cx + ox > -rx && cx + ox < size + rx && cy + oy > -ry && cy + oy < size + ry) {
            cCtx.beginPath();
            cCtx.ellipse(cx + ox, cy + oy, rx, ry, rand() * Math.PI, 0, Math.PI * 2);
            cCtx.fill();
            rCtx.beginPath();
            rCtx.ellipse(cx + ox, cy + oy, rx, ry, rand() * Math.PI, 0, Math.PI * 2);
            rCtx.fill();
          }
        }
      }
    }

    const fiberCount = Math.round(2400 * (size / 512));
    for (let i = 0; i < fiberCount; i++) {
      const px = rand() * size;
      const py = rand() * size;
      const len = 2 + rand() * 5;
      const ang = rand() * Math.PI;
      const dx = Math.cos(ang) * len;
      const dy = Math.sin(ang) * len;

      const shade = isNight ? Math.round(38 + rand() * 35) : Math.round(196 + rand() * 52);
      cCtx.strokeStyle = `rgba(${shade}, ${shade + 4}, ${Math.max(0, shade - 5)}, 0.35)`;
      cCtx.lineWidth = 1.1;
      cCtx.beginPath();
      cCtx.moveTo(px, py);
      cCtx.lineTo(px + dx, py + dy);
      cCtx.stroke();

      const b = Math.round(92 + rand() * 72);
      bCtx.strokeStyle = `rgba(${b}, ${b}, ${b}, 0.5)`;
      bCtx.lineWidth = 1.2;
      bCtx.beginPath();
      bCtx.moveTo(px, py);
      bCtx.lineTo(px + dx, py + dy);
      bCtx.stroke();

      const ix = Math.floor(px) % size;
      const iy = Math.floor(py) % size;
      heightBuf[iy * size + ix] = b;
    }
  }

  const map = new THREE.CanvasTexture(colorCanvas);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(28, 28);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = anisotropy;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(28, 28);

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(28, 28);

  const normalMap = buildNormalMapFromHeight(
    heightBuf,
    size,
    2.2,
    THREE.RepeatWrapping,
    THREE.RepeatWrapping,
    28,
    28,
    anisotropy
  );

  return { map, bumpMap, normalMap, roughnessMap };
}

/**
 * 2x2 Twill Carbon Fiber PBR maps (weave albedo, tangent-space normal map, and anisotropic roughness)
 * for motorsport aero surfaces, monitor bezels, and gantry housings.
 */
export function createCarbonFiberPbrMaps(
  size: 128 | 256 = 128,
  repeatX = 6,
  repeatY = 6,
  anisotropy = 4
): SurfacePbrMaps {
  const texSize = Math.min(128, size);
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = texSize;
  colorCanvas.height = texSize;
  const cCtx = colorCanvas.getContext('2d');

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = texSize;
  roughCanvas.height = texSize;
  const rCtx = roughCanvas.getContext('2d');

  const heightBuf = new Float32Array(texSize * texSize);
  const cell = 8;

  if (cCtx && rCtx) {
    const cImg = cCtx.createImageData(texSize, texSize);
    const rImg = rCtx.createImageData(texSize, texSize);
    const cData = cImg.data;
    const rData = rImg.data;

    for (let y = 0; y < texSize; y++) {
      for (let x = 0; x < texSize; x++) {
        const cx = Math.floor(x / cell);
        const cy = Math.floor(y / cell);
        const twill = (cx + cy) % 4 < 2;
        const localX = (x % cell) / cell;
        const localY = (y % cell) / cell;
        const fiberProfile = twill
          ? Math.sin(localY * Math.PI)
          : Math.sin(localX * Math.PI);

        const baseShade = twill ? 22 + fiberProfile * 20 : 14 + fiberProfile * 14;
        const rVal = Math.round(twill ? 58 + fiberProfile * 26 : 92 - fiberProfile * 20);
        const pIdx = (y * texSize + x) * 4;

        cData[pIdx] = Math.round(baseShade);
        cData[pIdx + 1] = Math.round(baseShade + 2);
        cData[pIdx + 2] = Math.round(baseShade + 5);
        cData[pIdx + 3] = 255;

        rData[pIdx] = rVal;
        rData[pIdx + 1] = rVal;
        rData[pIdx + 2] = rVal;
        rData[pIdx + 3] = 255;

        heightBuf[y * texSize + x] = 90 + fiberProfile * 120;
      }
    }
    cCtx.putImageData(cImg, 0, 0);
    rCtx.putImageData(rImg, 0, 0);
  }

  const map = new THREE.CanvasTexture(colorCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(repeatX, repeatY);
  map.anisotropy = anisotropy;

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(repeatX, repeatY);
  roughnessMap.anisotropy = anisotropy;

  const normalMap = buildNormalMapFromHeight(
    heightBuf,
    texSize,
    2.4,
    THREE.RepeatWrapping,
    THREE.RepeatWrapping,
    repeatX,
    repeatY,
    anisotropy
  );

  return { map, normalMap, roughnessMap };
}

/**
 * Brushed CNC anodized metal / galvanized steel PBR maps (anisotropic streaks in normal & roughness)
 * for guardrails, titanium arch, robotic columns, gantry pillars, and optical CAD housing.
 */
export function createBrushedMetalPbrMaps(
  size: 128 | 256 = 128,
  repeatX = 4,
  repeatY = 1,
  anisotropy = 4
): { normalMap: THREE.CanvasTexture; roughnessMap: THREE.CanvasTexture } {
  const texSize = Math.min(128, size);
  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = texSize;
  roughCanvas.height = texSize;
  const rCtx = roughCanvas.getContext('2d');
  const heightBuf = new Float32Array(texSize * texSize);

  let seed = 4201;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  if (rCtx) {
    const rImg = rCtx.createImageData(texSize, texSize);
    const rData = rImg.data;
    for (let y = 0; y < texSize; y++) {
      const band = Math.sin(y * 0.45) * 14 + (rand() - 0.5) * 28;
      const rVal = Math.max(36, Math.min(132, Math.round(74 + band)));
      for (let x = 0; x < texSize; x++) {
        const fine = Math.sin(x * 0.14 + y * 2.1) * 12;
        const pIdx = (y * texSize + x) * 4;
        rData[pIdx] = rVal;
        rData[pIdx + 1] = rVal;
        rData[pIdx + 2] = rVal;
        rData[pIdx + 3] = 255;
        heightBuf[y * texSize + x] = Math.max(0, Math.min(255, 128 + band * 1.4 + fine));
      }
    }
    rCtx.putImageData(rImg, 0, 0);
  }

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(repeatX, repeatY);
  roughnessMap.anisotropy = anisotropy;

  const normalMap = buildNormalMapFromHeight(
    heightBuf,
    texSize,
    1.5,
    THREE.RepeatWrapping,
    THREE.RepeatWrapping,
    repeatX,
    repeatY,
    anisotropy
  );

  return { normalMap, roughnessMap };
}

/**
 * Architectural stone & concrete micro-pitted PBR maps for track shoulders and station plinths.
 */
export function createArchitecturalConcretePbrMaps(
  size: 128 | 256 = 256,
  repeatX = 2,
  repeatY = 2,
  anisotropy = 4
): { normalMap: THREE.CanvasTexture; roughnessMap: THREE.CanvasTexture } {
  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rCtx = roughCanvas.getContext('2d');
  const heightBuf = new Float32Array(size * size);
  heightBuf.fill(132);

  let seed = 8807;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  if (rCtx) {
    rCtx.fillStyle = 'rgb(196, 196, 196)';
    rCtx.fillRect(0, 0, size, size);

    const specks = Math.round(2800 * (size / 256));
    for (let i = 0; i < specks; i++) {
      const px = Math.floor(rand() * size);
      const py = Math.floor(rand() * size);
      const w = 1 + Math.floor(rand() * 3);
      const rVal = Math.round(160 + rand() * 82);
      rCtx.fillStyle = `rgb(${rVal}, ${rVal}, ${rVal})`;
      rCtx.fillRect(px, py, w, w);
      heightBuf[py * size + px] = Math.round(80 + rand() * 110);
    }
  }

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(repeatX, repeatY);
  roughnessMap.anisotropy = anisotropy;

  const normalMap = buildNormalMapFromHeight(
    heightBuf,
    size,
    1.8,
    THREE.RepeatWrapping,
    THREE.RepeatWrapping,
    repeatX,
    repeatY,
    anisotropy
  );

  return { normalMap, roughnessMap };
}

export function createSolarPanelTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#0f254f';
    ctx.fillRect(0, 0, 256, 256);
    ctx.strokeStyle = '#60a5fa';
    ctx.lineWidth = 3;
    for (let i = 0; i <= 4; i++) {
      const p = i * 64;
      ctx.beginPath();
      ctx.moveTo(p, 0);
      ctx.lineTo(p, 256);
      ctx.moveTo(0, p);
      ctx.lineTo(256, p);
      ctx.stroke();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates an equirectangular HDRI sky dome CanvasTexture synchronized with sky zenith,
 * horizon scattering glow, and terrain ground bounce for physically grounded PBR IBL reflections.
 */
export function createAtmosphericHdriDomeTexture(
  skyHex: string,
  fogHex: string,
  hemiGroundHex: string,
  isNight: boolean
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createLinearGradient(0, 0, 0, 256);
    grad.addColorStop(0.0, skyHex);
    grad.addColorStop(0.42, fogHex);
    grad.addColorStop(0.5, isNight ? '#1e293b' : '#ffffff');
    grad.addColorStop(0.56, fogHex);
    grad.addColorStop(1.0, hemiGroundHex);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 256);

    // Horizon warm/cool scattering band so horizontal metallic & clearcoat reflections shimmer naturally
    const band = ctx.createLinearGradient(0, 108, 0, 148);
    band.addColorStop(0, 'rgba(255,255,255,0)');
    band.addColorStop(0.5, isNight ? 'rgba(56,189,248,0.22)' : 'rgba(255,248,231,0.45)');
    band.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = band;
    ctx.fillRect(0, 108, 512, 40);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.mapping = THREE.EquirectangularReflectionMapping;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates an equirectangular Studio HDRI CanvasTexture for clean CAD / jewelry-grade highlights.
 */
export function createStudioHdriDomeTexture(isDark: boolean): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createLinearGradient(0, 0, 0, 256);
    grad.addColorStop(0.0, isDark ? '#1e293b' : '#e2e8f0');
    grad.addColorStop(0.45, isDark ? '#0f172a' : '#f8fafc');
    grad.addColorStop(0.52, isDark ? '#334155' : '#ffffff');
    grad.addColorStop(1.0, isDark ? '#09090b' : '#cbd5e1');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 256);

    // Studio key softbox strips
    ctx.fillStyle = isDark ? 'rgba(224,231,255,0.55)' : 'rgba(255,255,255,0.85)';
    ctx.fillRect(48, 42, 130, 54);
    ctx.fillStyle = isDark ? 'rgba(186,230,253,0.42)' : 'rgba(241,245,249,0.75)';
    ctx.fillRect(320, 60, 120, 44);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.mapping = THREE.EquirectangularReflectionMapping;
  tex.needsUpdate = true;
  return tex;
}
