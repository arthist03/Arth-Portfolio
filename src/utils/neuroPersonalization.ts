import { IndiaDayPhase } from './indiaAtmosphere';
import { StationId } from '../components/world/journeySpline';

export type VisitorLensId = 'explorer' | 'recruiter' | 'engineer';

export interface VisitorLensSpec {
  id: VisitorLensId;
  label: string;
  tagline: string;
  showNeuralTelemetry: boolean;
  priorityStations: StationId[];
}

export const VISITOR_LENS_OPTIONS: VisitorLensSpec[] = [
  {
    id: 'explorer',
    label: 'Full Experience',
    tagline: 'Balanced 3D F1 drive & portfolio tour',
    showNeuralTelemetry: false,
    priorityStations: ['about', 'research', 'education', 'experience', 'projects', 'contact'],
  },
  {
    id: 'recruiter',
    label: 'Hiring / Fast Track',
    tagline: 'Highlights clinical ML metrics, robotics & roles first',
    showNeuralTelemetry: false,
    priorityStations: ['experience', 'research', 'projects', 'contact'],
  },
  {
    id: 'engineer',
    label: 'AI / Tech HUD',
    tagline: 'Shows live neural pilot steer, LiDAR & corner speed',
    showNeuralTelemetry: true,
    priorityStations: ['research', 'projects', 'experience', 'education'],
  },
];

const LENS_STORAGE_KEY = 'ak_visitor_lens_v1';

export function getInitialVisitorLens(): VisitorLensId {
  if (typeof window === 'undefined') return 'explorer';
  try {
    const saved = window.localStorage.getItem(LENS_STORAGE_KEY);
    if (saved === 'explorer' || saved === 'recruiter' || saved === 'engineer') {
      return saved;
    }
  } catch {
    // Ignore storage restrictions
  }
  return 'explorer';
}

export function persistVisitorLens(lens: VisitorLensId): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(LENS_STORAGE_KEY, lens);
  } catch {
    // Ignore storage restrictions
  }
}

export function getCircuitSessionGreeting(phase: IndiaDayPhase): string {
  switch (phase) {
    case 'Dawn':
      return 'Sunrise Track Warmup';
    case 'Morning':
      return 'Morning Free Practice';
    case 'Noon':
      return 'High Noon Sprint';
    case 'Afternoon':
      return 'Afternoon Grand Prix';
    case 'Evening':
      return 'Golden Hour Session';
    case 'Night':
      return 'Floodlit Night Session';
    case 'Late Night':
      return 'Late Night Telemetry';
  }
}

/**
 * Triggers a gentle mobile micro-haptic pulse on dock/interaction when supported by device.
 */
export function triggerMicroHaptic(durationMs = 10): void {
  if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
    try {
      navigator.vibrate(durationMs);
    } catch {
      // Ignore blocked vibration calls before user gesture
    }
  }
}
