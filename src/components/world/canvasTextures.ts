import * as THREE from 'three';

/**
 * Generates crisp painted ground decals (Bruno Simon style typographic floor stencils)
 * and glowing code screens via offscreen canvas without external asset weight.
 */
export function createGroundTopicTexture(
  title: string,
  subtitle: string,
  accentHex: string,
  darkModeFloor = false
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 192;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // Subtle matte stencil plate background
    ctx.fillStyle = darkModeFloor ? 'rgba(15, 23, 42, 0.88)' : 'rgba(255, 250, 240, 0.9)';
    ctx.strokeStyle = darkModeFloor ? accentHex : '#0f172a';
    ctx.lineWidth = 8;

    ctx.beginPath();
    ctx.roundRect(12, 12, canvas.width - 24, canvas.height - 24, 18);
    ctx.fill();
    ctx.stroke();

    // Accent bar
    ctx.fillStyle = accentHex;
    ctx.fillRect(28, 30, 14, canvas.height - 60);

    // Bold title
    ctx.fillStyle = darkModeFloor ? '#f8fafc' : '#0f172a';
    ctx.font = 'bold 40px "Space Grotesk", "Manrope", sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(title.toUpperCase(), 60, 74);

    // Monospace subtitle
    ctx.fillStyle = darkModeFloor ? '#cbd5e1' : '#334155';
    ctx.font = 'bold 22px monospace';
    ctx.fillText(subtitle.toUpperCase(), 60, 128);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}

export function createCodeScreenTexture(
  header: string,
  lines: string[],
  accentHex: string
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 320;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    ctx.fillStyle = '#0b1120';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Top window chrome bar
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(0, 0, canvas.width, 44);

    // Status dots
    ['#f87171', '#fbbf24', '#34d399'].forEach((dot, i) => {
      ctx.fillStyle = dot;
      ctx.beginPath();
      ctx.arc(24 + i * 20, 22, 6, 0, Math.PI * 2);
      ctx.fill();
    });

    ctx.fillStyle = '#e2e8f0';
    ctx.font = 'bold 18px monospace';
    ctx.fillText(header, 92, 28);

    // Highlight accent border at bottom of top bar
    ctx.fillStyle = accentHex;
    ctx.fillRect(0, 42, canvas.width, 3);

    // Code lines
    lines.forEach((line, idx) => {
      ctx.fillStyle = idx === 0 ? '#94a3b8' : idx % 2 === 1 ? '#38bdf8' : '#f8fafc';
      ctx.font = '18px monospace';
      ctx.fillText(line, 22, 82 + idx * 34);
    });
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}

export interface BroadcastScreenOptions {
  code: string;
  tag: string;
  headline: string;
  subhead: string;
  highlights: string[];
  accentHex: string;
  isActiveStop: boolean;
}

function drawWrappedText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  lineHeight: number,
  maxLines: number
): number {
  const words = text.split(/\s+/);
  let line = '';
  let currentY = y;
  let renderedLines = 0;

  for (let i = 0; i < words.length; i++) {
    const candidate = line ? `${line} ${words[i]}` : words[i];
    if (ctx.measureText(candidate).width > maxWidth && line) {
      renderedLines++;
      if (renderedLines >= maxLines) {
        ctx.fillText(line, x, currentY);
        return currentY + lineHeight;
      }
      ctx.fillText(line, x, currentY);
      line = words[i];
      currentY += lineHeight;
    } else {
      line = candidate;
    }
  }
  if (line) {
    ctx.fillText(line, x, currentY);
    currentY += lineHeight;
  }
  return currentY;
}

/**
 * High-resolution (1024x640) F1 Broadcast Trackside LED Display for each circuit station.
 * Eliminates terminal chrome & truncated lines in favor of grounded highlights and live sector status.
 */
export function createF1BroadcastScreenTexture(opts: BroadcastScreenOptions): THREE.CanvasTexture {
  const { code, tag, headline, subhead, highlights, accentHex } = opts;
  const W = 1024;
  const H = 640;
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 320;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    ctx.scale(0.5, 0.5);
    // Deep motorsport slate surface (flat high-contrast surface, subtle radial corner glow omitted per clean spec)
    ctx.fillStyle = '#070b14';
    ctx.fillRect(0, 0, W, H);

    // Subtle telemetry grid lines
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.06)';
    ctx.lineWidth = 1;
    for (let x = 64; x < W; x += 64) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, H);
      ctx.stroke();
    }
    for (let y = 64; y < H; y += 64) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(W, y);
      ctx.stroke();
    }

    // Left F1 sector color spine
    ctx.fillStyle = accentHex;
    ctx.fillRect(0, 0, 12, H);

    // Header strip
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(12, 0, W - 12, 94);
    ctx.fillStyle = accentHex;
    ctx.fillRect(12, 92, W - 12, 4);

    // Top-left Sector code badge
    ctx.fillStyle = accentHex;
    ctx.beginPath();
    ctx.roundRect(44, 24, 152, 46, 10);
    ctx.fill();

    ctx.fillStyle = '#020617';
    ctx.font = '700 22px "Geist Mono", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`SECTOR ${code}`, 120, 48);

    // Category label next to badge
    ctx.fillStyle = '#e2e8f0';
    ctx.font = '600 24px "Manrope", "Geist", sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(tag.toUpperCase(), 218, 48);

    // Subtle right F1 sector index mark
    ctx.fillStyle = '#94a3b8';
    ctx.font = '700 18px "Geist Mono", monospace';
    ctx.textAlign = 'right';
    ctx.fillText(`${code} / 06`, W - 44, 48);

    // Main Headline
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillStyle = '#f8fafc';
    ctx.font = '700 54px "Manrope", "Geist", sans-serif';
    ctx.fillText(headline, 48, 134);

    // Word-wrapped concise summary (never clipped mid-word)
    ctx.fillStyle = '#cbd5e1';
    ctx.font = '500 28px "Manrope", "Geist", sans-serif';
    const nextY = drawWrappedText(ctx, subhead, 48, 206, W - 96, 38, 2);

    // Highlight cards row
    const cardTop = Math.max(296, nextY + 26);
    const cardW = (W - 96 - 36) / 3;
    const cardH = 178;

    highlights.slice(0, 3).forEach((item, idx) => {
      const cx = 48 + idx * (cardW + 18);
      ctx.fillStyle = '#0f172a';
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(cx, cardTop, cardW, cardH, 16);
      ctx.fill();
      ctx.stroke();

      // Index pip
      ctx.fillStyle = accentHex;
      ctx.font = '700 18px "Geist Mono", monospace';
      ctx.fillText(`0${idx + 1}`, cx + 22, cardTop + 22);

      // Highlight text cleanly wrapped
      ctx.fillStyle = '#f8fafc';
      ctx.font = '600 22px "Manrope", "Geist", sans-serif';
      drawWrappedText(ctx, item, cx + 22, cardTop + 56, cardW - 44, 30, 3);
    });

    // Bottom broadcast telemetry footer
    ctx.fillStyle = '#0b1120';
    ctx.fillRect(12, H - 72, W - 12, 72);
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    ctx.fillRect(12, H - 72, W - 12, 2);

    ctx.fillStyle = '#94a3b8';
    ctx.font = '600 18px "Geist Mono", monospace';
    ctx.textBaseline = 'middle';
    ctx.fillText('ARTH KADIYA // MEDTECH & AI', 48, H - 35);

    ctx.textAlign = 'right';
    ctx.fillStyle = accentHex;
    ctx.fillText('IIT JODHPUR · AIIMS JODHPUR', W - 44, H - 35);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  texture.needsUpdate = true;
  return texture;
}

/**
 * Architectural F1 Start/Finish Bridge Signboard displaying ARTH KADIYA clearly in 3D center-track.
 */
export function createGantrySignTexture(): THREE.CanvasTexture {
  const W = 1024;
  const H = 224;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    // Deep anodized charcoal steel casing
    ctx.fillStyle = '#090d16';
    ctx.fillRect(0, 0, W, H);

    // Racing red F1 top/bottom trim bars
    ctx.fillStyle = '#dc2626';
    ctx.fillRect(0, 0, W, 12);
    ctx.fillRect(0, H - 12, W, 12);

    // Crisp silver inner hairline frame
    ctx.strokeStyle = 'rgba(226, 232, 240, 0.25)';
    ctx.lineWidth = 3;
    ctx.strokeRect(18, 22, W - 36, H - 44);

    // Checkered flag accent blocks on left and right wings
    for (let side = 0; side < 2; side++) {
      const bx = side === 0 ? 34 : W - 98;
      for (let r = 0; r < 4; r++) {
        for (let c = 0; c < 4; c++) {
          ctx.fillStyle = (r + c) % 2 === 0 ? '#f8fafc' : '#1e293b';
          ctx.fillRect(bx + c * 16, 48 + r * 32, 16, 32);
        }
      }
    }

    // Main Bold Architectural Title
    ctx.fillStyle = '#ffffff';
    ctx.font = '700 98px "Manrope", "Geist", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('ARTH KADIYA', W / 2, H / 2);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  texture.needsUpdate = true;
  return texture;
}
