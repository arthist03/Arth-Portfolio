import React, { useEffect, useRef, useState, useMemo } from 'react';
import { Activity, SlidersHorizontal } from 'lucide-react';
import { useTheme } from './themeStore';
import { getDeviceProfile } from '../utils/deviceTier';

type SignalMode = 'ecg' | 'ehg-term' | 'ehg-preterm';

const BUFFER_SIZE = 160;

/**
 * Pure O(1) synthetic physiological signal generator for ECG and EHG modes.
 */
function samplePqrst(u: number): number {
  const p = 0.14 * Math.exp(-Math.pow((u - 0.16) / 0.032, 2));
  const q = -0.16 * Math.exp(-Math.pow((u - 0.31) / 0.014, 2));
  const r = 1.0 * Math.exp(-Math.pow((u - 0.345) / 0.015, 2));
  const s = -0.26 * Math.exp(-Math.pow((u - 0.38) / 0.016, 2));
  const t = 0.26 * Math.exp(-Math.pow((u - 0.62) / 0.055, 2));
  return p + q + r + s + t;
}

function sampleEhgTerm(phase: number): number {
  // Smooth predictable low-frequency uterine envelope -> low autoregressive residual
  return 0.42 * Math.sin(phase * Math.PI * 2) + 0.12 * Math.sin(phase * Math.PI * 4);
}

function sampleEhgPreterm(phase: number, drift: number): number {
  // Complex irregular uterine burst components -> elevated AR model error feature
  const base = 0.38 * Math.sin(phase * Math.PI * 2);
  const burst =
    0.45 * Math.sin(phase * Math.PI * 10 + Math.sin(drift * 2.3)) +
    0.22 * Math.cos(phase * Math.PI * 17 + drift);
  return base + burst * Math.exp(-Math.pow((phase - 0.52) / 0.24, 2));
}

const BiosignalLab: React.FC = () => {
  const { theme } = useTheme();
  const profile = useMemo(() => getDeviceProfile(), []);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  const [mode, setMode] = useState<SignalMode>('ecg');
  const [filtered, setFiltered] = useState(true);
  const [bpm, setBpm] = useState(72);

  const ringRef = useRef<Float32Array>(new Float32Array(BUFFER_SIZE));
  const writeIdxRef = useRef(0);
  const phaseRef = useRef(0);
  const emaRef = useRef(0);
  const baselinePhaseRef = useRef(0);
  const isInViewRef = useRef(true);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const obs = new IntersectionObserver(
      ([entry]) => {
        isInViewRef.current = entry.isIntersecting;
      },
      { threshold: 0.05 }
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const ring = ringRef.current;
    for (let i = 0; i < BUFFER_SIZE; i++) {
      const u = (i / 64) % 1;
      ring[i] =
        mode === 'ecg'
          ? samplePqrst(u)
          : mode === 'ehg-term'
          ? sampleEhgTerm(u)
          : sampleEhgPreterm(u, i * 0.12);
    }

    const dpr = Math.min(window.devicePixelRatio || 1, profile.tier === 'low' ? 1 : 2);
    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return;
      canvas.width = Math.round(rect.width * dpr);
      canvas.height = Math.round(rect.height * dpr);
    };
    resize();

    const frameInterval = 1000 / profile.targetFps;
    let lastTime = performance.now();
    let rafId = 0;

    const drawFrame = () => {
      const w = canvas.width;
      const h = canvas.height;
      if (w === 0 || h === 0) return;

      ctx.clearRect(0, 0, w, h);

      ctx.strokeStyle = theme === 'dark' ? 'rgba(255,255,255,0.08)' : 'rgba(15,23,42,0.09)';
      ctx.lineWidth = Math.max(1, dpr);
      ctx.beginPath();
      const midY = mode === 'ecg' ? h * 0.58 : h * 0.52;
      ctx.moveTo(0, midY);
      ctx.lineTo(w, midY);
      ctx.stroke();

      ctx.strokeStyle =
        mode === 'ehg-preterm'
          ? theme === 'dark'
            ? '#f87171'
            : '#dc2626'
          : mode === 'ehg-term'
          ? theme === 'dark'
            ? '#60a5fa'
            : '#2563eb'
          : filtered
          ? theme === 'dark'
            ? '#34d399'
            : '#059669'
          : theme === 'dark'
          ? '#fbbf24'
          : '#d97706';

      ctx.lineWidth = Math.max(1.5, 1.8 * dpr);
      ctx.lineJoin = 'round';
      ctx.beginPath();

      const stepX = w / (BUFFER_SIZE - 1);
      const amp = h * 0.38;
      const head = writeIdxRef.current;

      for (let i = 0; i < BUFFER_SIZE; i++) {
        const idx = (head + i) % BUFFER_SIZE;
        const x = i * stepX;
        const y = midY - ring[idx] * amp;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    };

    const tick = (now: number) => {
      rafId = requestAnimationFrame(tick);
      if (document.hidden || !isInViewRef.current) return;
      const delta = now - lastTime;
      if (delta < frameInterval) return;
      lastTime = now - (delta % frameInterval);

      if (!profile.reducedMotion) {
        const dtSec = Math.min(delta / 1000, 0.05);
        const speedFactor = mode === 'ecg' ? bpm / 60 : 0.45;
        phaseRef.current = (phaseRef.current + speedFactor * dtSec) % 1;
        baselinePhaseRef.current += dtSec * 3.1;

        let value: number;
        if (mode === 'ecg') {
          const clean = samplePqrst(phaseRef.current);
          const artifact =
            0.14 * Math.sin(baselinePhaseRef.current) +
            0.11 * Math.sin(baselinePhaseRef.current * 9.7);
          if (filtered) {
            emaRef.current = emaRef.current * 0.25 + clean * 0.75;
            value = emaRef.current;
          } else {
            value = clean + artifact;
          }
        } else if (mode === 'ehg-term') {
          value = sampleEhgTerm(phaseRef.current);
        } else {
          value = sampleEhgPreterm(phaseRef.current, baselinePhaseRef.current);
        }

        ring[writeIdxRef.current] = value;
        writeIdxRef.current = (writeIdxRef.current + 1) % BUFFER_SIZE;
      }

      drawFrame();
    };

    drawFrame();
    if (!profile.reducedMotion) {
      rafId = requestAnimationFrame(tick);
    }

    window.addEventListener('resize', resize, { passive: true });
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
    };
  }, [mode, filtered, bpm, theme, profile]);

  const statusText =
    mode === 'ecg'
      ? `${bpm} BPM • ${filtered ? 'Filtered' : 'Raw + Noise'}`
      : mode === 'ehg-term'
      ? 'EHG Term • Predictable AR Residual'
      : 'EHG Preterm • High Burst AR Residual';

  const residualLabel =
    mode === 'ecg'
      ? filtered
        ? 'SNR +14 dB'
        : 'Baseline Drift'
      : mode === 'ehg-term'
      ? 'σ² Low (0.04)'
      : 'σ² Elevated (0.31)';

  return (
    <div ref={containerRef} className="mt-2 flex flex-col gap-2">
      <div className="relative w-full h-[64px] rounded-lg border-2 border-slate-900 dark:border-neutral-600 bg-white dark:bg-[#181818] overflow-hidden">
        <canvas ref={canvasRef} className="w-full h-full block" />
        <div className="absolute top-1 left-2 right-2 flex items-center justify-between gap-2 text-[10px] font-mono-code font-bold uppercase text-slate-700 dark:text-neutral-300 pointer-events-none">
          <div className="flex items-center gap-1.5 min-w-0">
            <Activity className="w-3 h-3 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <span className="truncate">{statusText}</span>
          </div>
          <span
            className={`px-1.5 py-0.5 rounded border text-[9px] shrink-0 ${
              mode === 'ehg-preterm'
                ? 'border-amber-600 bg-amber-100 text-amber-900 dark:bg-amber-950/70 dark:text-amber-300'
                : 'border-slate-300 bg-slate-100 text-slate-700 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-300'
            }`}
          >
            {residualLabel}
          </span>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-1.5 text-[10px] font-mono-code font-bold uppercase">
        <div className="flex items-center gap-1">
          {(
            [
              { id: 'ecg', label: 'ECG' },
              { id: 'ehg-term', label: 'EHG Term' },
              { id: 'ehg-preterm', label: 'EHG Preterm' },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setMode(item.id)}
              className={`px-2 py-1 rounded border-2 border-slate-900 dark:border-neutral-500 whitespace-nowrap transition-transform active:scale-95 ${
                mode === item.id
                  ? 'bg-slate-900 text-white dark:bg-amber-400 dark:text-slate-950'
                  : 'bg-white dark:bg-[#272727] text-slate-800 dark:text-neutral-200 hover:bg-slate-100 dark:hover:bg-[#313131]'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        {mode === 'ecg' ? (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setFiltered((prev) => !prev)}
              className="inline-flex items-center gap-1 px-2 py-1 rounded border-2 border-slate-900 dark:border-neutral-500 bg-white dark:bg-[#272727] text-slate-900 dark:text-white whitespace-nowrap active:scale-95 transition-transform"
            >
              <SlidersHorizontal className="w-3 h-3" />
              {filtered ? 'Raw' : 'Filter'}
            </button>
            <input
              type="range"
              min={55}
              max={120}
              value={bpm}
              onChange={(e) => setBpm(Number(e.target.value))}
              aria-label="Simulated heart rate BPM"
              className="w-14 accent-slate-900 dark:accent-white cursor-pointer"
            />
          </div>
        ) : (
          <span className="text-[10px] text-slate-600 dark:text-neutral-300">
            Springer &apos;26 Signal Demo
          </span>
        )}
      </div>
    </div>
  );
};

export default BiosignalLab;
