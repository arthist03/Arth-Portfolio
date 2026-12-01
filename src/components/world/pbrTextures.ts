import * as THREE from 'three';

export interface RoadPbrMaps {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
}

/**
 * Photorealistic Formula-grade circuit asphalt with darkened racing-line rubber groove,
 * fine mineral aggregate micro-grain, and crisp white FIA track limit lines.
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

  if (cCtx && bCtx) {
    cCtx.fillStyle = isNight ? '#161920' : '#1f232b';
    cCtx.fillRect(0, 0, size, size);
    bCtx.fillStyle = '#808080';
    bCtx.fillRect(0, 0, size, size);

    const grad = cCtx.createLinearGradient(0, 0, size, 0);
    grad.addColorStop(0, 'rgba(0,0,0,0)');
    grad.addColorStop(0.28, 'rgba(5,7,10,0.24)');
    grad.addColorStop(0.5, 'rgba(5,7,10,0.36)');
    grad.addColorStop(0.72, 'rgba(5,7,10,0.24)');
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    cCtx.fillStyle = grad;
    cCtx.fillRect(0, 0, size, size);

    const scaleFactor = size / 512;
    const grainCount = Math.round(6500 * scaleFactor);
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
    }

    const lineW = Math.max(4, Math.round(10 * scaleFactor));
    const edgePad = Math.max(6, Math.round(14 * scaleFactor));
    cCtx.fillStyle = 'rgba(248, 250, 252, 0.9)';
    cCtx.fillRect(edgePad, 0, lineW, size);
    cCtx.fillRect(size - edgePad - lineW, 0, lineW, size);

    const dashW = Math.max(3, Math.round(6 * scaleFactor));
    const dashLen = Math.round(84 * scaleFactor);
    cCtx.fillStyle = 'rgba(250, 204, 21, 0.65)';
    cCtx.fillRect(size / 2 - dashW / 2, Math.round(24 * scaleFactor), dashW, dashLen);
    cCtx.fillRect(size / 2 - dashW / 2, Math.round(280 * scaleFactor), dashW, dashLen);
  }

  const map = new THREE.CanvasTexture(colorCanvas);
  map.wrapS = THREE.ClampToEdgeWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = anisotropy;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.ClampToEdgeWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;

  return { map, bumpMap };
}

/**
 * Red & white FIA Formula 1 apex kerb stripes.
 */
export function createFiaKerbTexture(isNight: boolean, anisotropy = 8): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = isNight ? '#b91c1c' : '#dc2626';
    ctx.fillRect(0, 0, 128, 128);
    ctx.fillStyle = isNight ? '#cbd5e1' : '#f8fafc';
    ctx.fillRect(0, 128, 128, 128);
    ctx.fillStyle = 'rgba(15, 23, 42, 0.28)';
    ctx.fillRect(0, 0, 128, 6);
    ctx.fillRect(0, 128, 128, 6);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = anisotropy;
  return tex;
}

/**
 * Seamless high-craft micro-detail organic terrain grain & surface bump map.
 * Neutral luminance-balanced albedo blends cleanly with per-vertex meadow & alpine rock colors.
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

  if (cCtx && bCtx) {
    cCtx.fillStyle = isNight ? '#334155' : '#e4e8de';
    cCtx.fillRect(0, 0, size, size);
    bCtx.fillStyle = '#808080';
    bCtx.fillRect(0, 0, size, size);

    // Deterministic pseudo-random organic patches + directional turf fibers (zero square grid artifact)
    let seed = 1337;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };

    // Soft overlapping organic mottling across wrap edges
    const terrainScale = size / 512;
    const patchCount = Math.round(420 * terrainScale);
    for (let i = 0; i < patchCount; i++) {
      const cx = rand() * size;
      const cy = rand() * size;
      const rx = (14 + rand() * 34) * terrainScale;
      const ry = (10 + rand() * 26) * terrainScale;
      const v = isNight ? Math.round(45 + rand() * 32) : Math.round(205 + rand() * 42);
      const warmShift = rand() > 0.65 ? 8 : 0;
      cCtx.fillStyle = `rgba(${v + warmShift}, ${v + 4}, ${Math.max(0, v - 6)}, 0.16)`;
      for (const ox of [-size, 0, size]) {
        for (const oy of [-size, 0, size]) {
          if (cx + ox > -rx && cx + ox < size + rx && cy + oy > -ry && cy + oy < size + ry) {
            cCtx.beginPath();
            cCtx.ellipse(cx + ox, cy + oy, rx, ry, rand() * Math.PI, 0, Math.PI * 2);
            cCtx.fill();
          }
        }
      }
    }

    // Fine mineral & grass micro-strokes for tactile terrain shading
    const fiberCount = Math.round(9000 * (size / 512));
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

  return { map, bumpMap };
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
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}
