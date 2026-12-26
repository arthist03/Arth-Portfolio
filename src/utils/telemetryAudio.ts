/**
 * Lightweight zero-dependency procedural Web Audio & haptic engine.
 * Muted by default and only initializes AudioContext upon explicit user opt-in.
 */

let audioCtx: AudioContext | null = null;
let engineOsc: OscillatorNode | null = null;
let engineGain: GainNode | null = null;
let engineFilter: BiquadFilterNode | null = null;
let audioEnabled = false;

function ensureAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctx =
    window.AudioContext ||
    (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtx) {
    try {
      audioCtx = new Ctx();
    } catch {
      return null;
    }
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => undefined);
  }
  return audioCtx;
}

function stopEngineNodes(): void {
  if (engineGain && audioCtx) {
    try {
      engineGain.gain.setTargetAtTime(0, audioCtx.currentTime, 0.04);
    } catch {
      // Ignore audio state teardown edge cases
    }
  }
}

export function isTelemetryAudioEnabled(): boolean {
  return audioEnabled;
}

export function setTelemetryAudioEnabled(next: boolean): boolean {
  audioEnabled = next;
  if (next) {
    const ctx = ensureAudioContext();
    if (!ctx) {
      audioEnabled = false;
      return false;
    }
    playUiTick();
    return true;
  }
  stopEngineNodes();
  return false;
}

export function triggerHaptic(ms = 8): void {
  if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
    try {
      navigator.vibrate(ms);
    } catch {
      // Ignore unsupported environments
    }
  }
}

export function playUiTick(): void {
  if (!audioEnabled) return;
  const ctx = ensureAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(620, now);
  osc.frequency.exponentialRampToValueAtTime(240, now + 0.045);

  gain.gain.setValueAtTime(0.035, now);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.05);

  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + 0.055);
}

export function playDockChime(): void {
  if (!audioEnabled) return;
  const ctx = ensureAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  [523.25, 659.25].forEach((freq, idx) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const start = now + idx * 0.055;
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, start);
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.linearRampToValueAtTime(0.03, start + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.19);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(start);
    osc.stop(start + 0.2);
  });
}

export function playVictoryChime(): void {
  if (!audioEnabled) return;
  const ctx = ensureAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  [523.25, 659.25, 783.99, 1046.5].forEach((freq, idx) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const start = now + idx * 0.075;
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, start);
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.linearRampToValueAtTime(0.032, start + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.34);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(start);
    osc.stop(start + 0.36);
  });
}

export function updateEngineHum(speedKmh: number, isActive: boolean): void {
  if (!audioEnabled || !isActive || speedKmh < 3) {
    stopEngineNodes();
    return;
  }
  const ctx = ensureAudioContext();
  if (!ctx) return;

  if (!engineOsc || !engineGain || !engineFilter) {
    engineOsc = ctx.createOscillator();
    engineFilter = ctx.createBiquadFilter();
    engineGain = ctx.createGain();

    engineOsc.type = 'sawtooth';
    engineFilter.type = 'lowpass';
    engineFilter.Q.value = 1.4;
    engineGain.gain.value = 0;

    engineOsc.connect(engineFilter);
    engineFilter.connect(engineGain);
    engineGain.connect(ctx.destination);
    engineOsc.start();
  }

  const ratio = Math.min(1, speedKmh / 330);
  const now = ctx.currentTime;
  engineOsc.frequency.setTargetAtTime(54 + ratio * 155, now, 0.08);
  engineFilter.frequency.setTargetAtTime(160 + ratio * 680, now, 0.08);
  engineGain.gain.setTargetAtTime(0.006 + ratio * 0.016, now, 0.1);
}

export function disposeTelemetryAudio(): void {
  stopEngineNodes();
  if (engineOsc) {
    try {
      engineOsc.stop();
      engineOsc.disconnect();
    } catch {
      // Ignore already-stopped oscillator
    }
    engineOsc = null;
  }
  engineFilter = null;
  engineGain = null;
  if (audioCtx) {
    audioCtx.close().catch(() => undefined);
    audioCtx = null;
  }
}
