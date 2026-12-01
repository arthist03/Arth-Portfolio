import * as THREE from 'three';

export type IndiaDayPhase =
  | 'Dawn'
  | 'Morning'
  | 'Noon'
  | 'Afternoon'
  | 'Evening'
  | 'Night'
  | 'Late Night';

export type TimeOfDayPresetId =
  | 'auto'
  | 'dawn'
  | 'morning'
  | 'noon'
  | 'afternoon'
  | 'evening'
  | 'night'
  | 'late-night';

export interface TimeOfDayPreset {
  id: Exclude<TimeOfDayPresetId, 'auto'>;
  label: string;
  shortTime: string;
  decimalHour: number;
  subtitle: string;
}

export const TIME_OF_DAY_PRESETS: TimeOfDayPreset[] = [
  { id: 'dawn', label: 'Dawn', shortTime: '06:12', decimalHour: 6.2, subtitle: 'Sunrise horizon' },
  { id: 'morning', label: 'Day', shortTime: '08:48', decimalHour: 8.8, subtitle: 'Crisp daylight' },
  { id: 'noon', label: 'Noon', shortTime: '12:15', decimalHour: 12.25, subtitle: 'High zenith sun' },
  { id: 'afternoon', label: 'Afternoon', shortTime: '15:30', decimalHour: 15.5, subtitle: 'Warm afternoon' },
  { id: 'evening', label: 'Evening', shortTime: '17:39', decimalHour: 17.65, subtitle: 'Golden sunset' },
  { id: 'night', label: 'Night', shortTime: '19:09', decimalHour: 19.15, subtitle: 'Twilight & floodlights' },
  { id: 'late-night', label: 'Late Night', shortTime: '01:30', decimalHour: 1.5, subtitle: 'Deep midnight sky' },
];

export type IndiaWeatherKind = 'clear' | 'cloudy' | 'fog' | 'rain' | 'storm';

export interface IndiaWeatherState {
  kind: IndiaWeatherKind;
  label: string;
  tempC: number;
  cloudCover: number;
  isLive: boolean;
}

export interface IndiaAtmosphere {
  istFormatted: string;
  decimalHour: number;
  phase: IndiaDayPhase;
  weather: IndiaWeatherState;
  skyColor: string;
  fogColor: string;
  fogNear: number;
  fogFar: number;
  sunPos: [number, number, number];
  sunColor: string;
  sunIntensity: number;
  ambientColor: string;
  ambientIntensity: number;
  hemiSky: string;
  hemiGround: string;
  hemiIntensity: number;
  isDaylightUI: boolean;
  lightsOn: boolean;
  showSunDisc: boolean;
  showStars: boolean;
  wetRoad: boolean;
  rainIntensity: number;
  rayleigh: number;
  turbidity: number;
  mieCoefficient: number;
}

function lerpNum(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function lerpHex(hexA: string, hexB: string, t: number): string {
  const c1 = new THREE.Color(hexA);
  const c2 = new THREE.Color(hexB);
  c1.lerp(c2, t);
  return `#${c1.getHexString()}`;
}

interface SolarKeyframe {
  h: number;
  sky: string;
  fog: string;
  sunCol: string;
  sunInt: number;
  ambCol: string;
  ambInt: number;
  hSky: string;
  hGnd: string;
  hInt: number;
  fogNear: number;
  fogFar: number;
  turbidity: number;
  rayleigh: number;
}

const SOLAR_KEYS: SolarKeyframe[] = [
  { h: 0.0,  sky: '#02040a', fog: '#03060f', sunCol: '#93c5fd', sunInt: 0.55, ambCol: '#334155', ambInt: 0.14, hSky: '#3b82f6', hGnd: '#050811', hInt: 0.22, fogNear: 58,  fogFar: 225, turbidity: 2.0, rayleigh: 0.4 },
  { h: 5.2,  sky: '#040816', fog: '#081022', sunCol: '#93c5fd', sunInt: 0.58, ambCol: '#334155', ambInt: 0.16, hSky: '#3b82f6', hGnd: '#060a14', hInt: 0.25, fogNear: 64,  fogFar: 240, turbidity: 2.2, rayleigh: 0.5 },
  { h: 6.2,  sky: '#f59e7a', fog: '#f6b898', sunCol: '#fdba74', sunInt: 1.85, ambCol: '#fed7aa', ambInt: 0.52, hSky: '#fb923c', hGnd: '#2f3d28', hInt: 0.68, fogNear: 85,  fogFar: 290, turbidity: 6.2, rayleigh: 2.1 },
  { h: 8.5,  sky: '#7dd3fc', fog: '#bae6fd', sunCol: '#fff7ed', sunInt: 2.85, ambCol: '#fff7ed', ambInt: 0.68, hSky: '#bae6fd', hGnd: '#3f5a34', hInt: 0.78, fogNear: 120, fogFar: 340, turbidity: 2.2, rayleigh: 0.9 },
  { h: 12.2, sky: '#60a5fa', fog: '#cbe9fd', sunCol: '#ffffff', sunInt: 3.45, ambCol: '#f8fafc', ambInt: 0.76, hSky: '#bae6fd', hGnd: '#47653b', hInt: 0.85, fogNear: 135, fogFar: 360, turbidity: 1.4, rayleigh: 0.7 },
  { h: 15.5, sky: '#7dd3fc', fog: '#cde6fa', sunCol: '#fff3db', sunInt: 3.15, ambCol: '#fff7ed', ambInt: 0.72, hSky: '#bae6fd', hGnd: '#436038', hInt: 0.82, fogNear: 125, fogFar: 350, turbidity: 2.0, rayleigh: 0.95 },
  { h: 17.6, sky: '#f97316', fog: '#fdba74', sunCol: '#fb923c', sunInt: 2.15, ambCol: '#fed7aa', ambInt: 0.54, hSky: '#fb923c', hGnd: '#363b2a', hInt: 0.66, fogNear: 88,  fogFar: 290, turbidity: 7.4, rayleigh: 2.4 },
  { h: 18.7, sky: '#1e2956', fog: '#1b264d', sunCol: '#a5b4fc', sunInt: 0.95, ambCol: '#475569', ambInt: 0.28, hSky: '#6366f1', hGnd: '#0d1322', hInt: 0.42, fogNear: 68,  fogFar: 250, turbidity: 3.2, rayleigh: 1.2 },
  { h: 20.0, sky: '#02040a', fog: '#03060f', sunCol: '#93c5fd', sunInt: 0.55, ambCol: '#334155', ambInt: 0.14, hSky: '#3b82f6', hGnd: '#050811', hInt: 0.22, fogNear: 58,  fogFar: 225, turbidity: 2.0, rayleigh: 0.4 },
  { h: 24.0, sky: '#02040a', fog: '#03060f', sunCol: '#93c5fd', sunInt: 0.55, ambCol: '#334155', ambInt: 0.14, hSky: '#3b82f6', hGnd: '#050811', hInt: 0.22, fogNear: 58,  fogFar: 225, turbidity: 2.0, rayleigh: 0.4 },
];

const MONTH_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function getPhaseForDecimalHour(decimalHour: number): IndiaDayPhase {
  if (decimalHour >= 5.5 && decimalHour < 7.0) return 'Dawn';
  if (decimalHour >= 7.0 && decimalHour < 11.5) return 'Morning';
  if (decimalHour >= 11.5 && decimalHour < 14.0) return 'Noon';
  if (decimalHour >= 14.0 && decimalHour < 17.0) return 'Afternoon';
  if (decimalHour >= 17.0 && decimalHour < 18.6) return 'Evening';
  if (decimalHour >= 18.6 && decimalHour < 22.5) return 'Night';
  return 'Late Night';
}

export function getSystemTimeSnapshot(overrideDecimalHour?: number | null): {
  formatted: string;
  decimalHour: number;
  month: number;
  phase: IndiaDayPhase;
  isManual: boolean;
} {
  const now = new Date();
  const day = now.getDate();
  const month = now.getMonth() + 1;

  const isManual =
    typeof overrideDecimalHour === 'number' && Number.isFinite(overrideDecimalHour);

  let decimalHour: number;
  let hour: number;
  let minute: number;

  if (isManual) {
    const normalized = ((overrideDecimalHour % 24) + 24) % 24;
    decimalHour = normalized;
    hour = Math.floor(normalized) % 24;
    minute = Math.round((normalized - Math.floor(normalized)) * 60);
    if (minute >= 60) {
      minute = 0;
      hour = (hour + 1) % 24;
    }
  } else {
    hour = now.getHours() % 24;
    minute = now.getMinutes();
    const second = now.getSeconds();
    decimalHour = hour + minute / 60 + second / 3600;
  }

  const monthLabel = MONTH_SHORT[(month - 1 + 12) % 12];
  const formatted = `${String(day).padStart(2, '0')} ${monthLabel} · ${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
  const phase = getPhaseForDecimalHour(decimalHour);

  return { formatted, decimalHour, month, phase, isManual };
}

export const getIndiaTimeSnapshot = getSystemTimeSnapshot;

export function getFallbackIndiaWeather(month: number, decimalHour: number): IndiaWeatherState {
  // Grounded seasonal Indian conditions fallback when offline/2G blocks weather lookup
  if ((month === 12 || month === 1) && decimalHour >= 5.5 && decimalHour <= 9.0) {
    return { kind: 'fog', label: 'Winter Mist', tempC: 16, cloudCover: 45, isLive: false };
  }
  if (month >= 7 && month <= 9) {
    return { kind: 'cloudy', label: 'Monsoon Clouds', tempC: 29, cloudCover: 68, isLive: false };
  }
  return { kind: 'clear', label: 'Clear Sky', tempC: 25, cloudCover: 12, isLive: false };
}

function mapWmoToWeather(code: number, tempC: number, cloudCover: number): IndiaWeatherState {
  const roundedTemp = Math.round(tempC);
  if (code >= 95) {
    return { kind: 'storm', label: 'Thunderstorm', tempC: roundedTemp, cloudCover, isLive: true };
  }
  if ((code >= 51 && code <= 67) || (code >= 80 && code <= 82)) {
    return { kind: 'rain', label: 'Rain', tempC: roundedTemp, cloudCover, isLive: true };
  }
  if (code === 45 || code === 48) {
    return { kind: 'fog', label: 'Mist / Fog', tempC: roundedTemp, cloudCover, isLive: true };
  }
  if (code >= 2 || cloudCover >= 55) {
    return { kind: 'cloudy', label: 'Cloudy', tempC: roundedTemp, cloudCover, isLive: true };
  }
  if (code === 1 || cloudCover >= 25) {
    return { kind: 'cloudy', label: 'Partly Cloudy', tempC: roundedTemp, cloudCover, isLive: true };
  }
  return { kind: 'clear', label: 'Clear', tempC: roundedTemp, cloudCover, isLive: true };
}

/**
 * Fetches live current weather at IIT/AIIMS Jodhpur, India via Open-Meteo (zero API key required).
 * Enforces a short 2.5s timeout so slow 2G/3G networks fall back smoothly without blocking.
 */
export async function fetchLiveIndiaWeather(
  month: number,
  decimalHour: number
): Promise<IndiaWeatherState> {
  const fallback = getFallbackIndiaWeather(month, decimalHour);
  if (typeof fetch === 'undefined') return fallback;

  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 2500);
  try {
    const url =
      'https://api.open-meteo.com/v1/forecast?latitude=26.471&longitude=73.113&current=temperature_2m,weather_code,cloud_cover';
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) return fallback;
    const data = (await res.json()) as {
      current?: { temperature_2m?: number; weather_code?: number; cloud_cover?: number };
    };
    const c = data.current;
    if (!c || typeof c.weather_code !== 'number') return fallback;
    return mapWmoToWeather(
      c.weather_code,
      typeof c.temperature_2m === 'number' ? c.temperature_2m : fallback.tempC,
      typeof c.cloud_cover === 'number' ? c.cloud_cover : fallback.cloudCover
    );
  } catch {
    return fallback;
  } finally {
    window.clearTimeout(timeout);
  }
}

export function computeIndiaAtmosphere(
  timeSnap: { formatted: string; decimalHour: number; phase: IndiaDayPhase },
  weather: IndiaWeatherState
): IndiaAtmosphere {
  const h = timeSnap.decimalHour;
  let k0 = SOLAR_KEYS[0];
  let k1 = SOLAR_KEYS[SOLAR_KEYS.length - 1];
  for (let i = 0; i < SOLAR_KEYS.length - 1; i++) {
    if (h >= SOLAR_KEYS[i].h && h <= SOLAR_KEYS[i + 1].h) {
      k0 = SOLAR_KEYS[i];
      k1 = SOLAR_KEYS[i + 1];
      break;
    }
  }
  const span = Math.max(0.001, k1.h - k0.h);
  const t = Math.max(0, Math.min(1, (h - k0.h) / span));

  let skyColor = lerpHex(k0.sky, k1.sky, t);
  let fogColor = lerpHex(k0.fog, k1.fog, t);
  const sunColor = lerpHex(k0.sunCol, k1.sunCol, t);
  let sunIntensity = lerpNum(k0.sunInt, k1.sunInt, t);
  const ambientColor = lerpHex(k0.ambCol, k1.ambCol, t);
  let ambientIntensity = lerpNum(k0.ambInt, k1.ambInt, t);
  const hemiSky = lerpHex(k0.hSky, k1.hSky, t);
  const hemiGround = lerpHex(k0.hGnd, k1.hGnd, t);
  let hemiIntensity = lerpNum(k0.hInt, k1.hInt, t);
  let fogNear = lerpNum(k0.fogNear, k1.fogNear, t);
  let fogFar = lerpNum(k0.fogFar, k1.fogFar, t);
  const turbidity = lerpNum(k0.turbidity, k1.turbidity, t);
  const rayleigh = lerpNum(k0.rayleigh, k1.rayleigh, t);

  const isDay = h >= 5.8 && h <= 18.4;
  // Physical solar arc across India sky (East at 06:00 -> High Zenith at 12:15 -> West at 18:15)
  const dayFraction = Math.max(0, Math.min(1, (h - 5.8) / 12.6));
  const sunElevAngle = Math.sin(dayFraction * Math.PI);
  const sunX = isDay ? lerpNum(130, -130, dayFraction) : 45;
  const sunY = isDay ? Math.max(8, sunElevAngle * 115) : 56;
  const sunZ = isDay ? lerpNum(-160, -145, dayFraction) : -210;

  const isNightWindow = h < 5.9 || h >= 18.35;

  // Apply real Indian weather modifiers realistically
  let wetRoad = false;
  let rainIntensity = 0;
  let mieCoefficient = 0.004;

  if (weather.kind === 'cloudy') {
    skyColor = lerpHex(skyColor, isNightWindow ? '#090e1c' : '#8ea4bd', 0.42);
    fogColor = lerpHex(fogColor, isNightWindow ? '#0b1224' : '#aebecd', 0.45);
    sunIntensity *= 0.68;
    ambientIntensity = Math.min(0.9, ambientIntensity * 1.12);
    fogNear *= 0.85;
    fogFar *= 0.88;
  } else if (weather.kind === 'fog') {
    skyColor = lerpHex(skyColor, isNightWindow ? '#111827' : '#cbd5e1', 0.62);
    fogColor = lerpHex(fogColor, isNightWindow ? '#172033' : '#dbe3ec', 0.72);
    sunIntensity *= 0.55;
    mieCoefficient = 0.022;
    fogNear = 28;
    fogFar = 148;
  } else if (weather.kind === 'rain' || weather.kind === 'storm') {
    wetRoad = true;
    rainIntensity = weather.kind === 'storm' ? 1.0 : 0.65;
    skyColor = lerpHex(skyColor, isNightWindow ? '#040812' : '#536478', 0.72);
    fogColor = lerpHex(fogColor, isNightWindow ? '#070d1b' : '#6b7c90', 0.75);
    sunIntensity *= weather.kind === 'storm' ? 0.35 : 0.5;
    hemiIntensity = isNightWindow ? hemiIntensity * 0.9 : hemiIntensity * 0.78;
    fogNear = 36;
    fogFar = 165;
  }

  return {
    istFormatted: timeSnap.formatted,
    decimalHour: h,
    phase: timeSnap.phase,
    weather,
    skyColor,
    fogColor,
    fogNear,
    fogFar,
    sunPos: [sunX, sunY, sunZ],
    sunColor,
    sunIntensity,
    ambientColor,
    ambientIntensity,
    hemiSky,
    hemiGround,
    hemiIntensity,
    isDaylightUI: !isNightWindow,
    lightsOn: isNightWindow || weather.kind === 'fog' || weather.kind === 'storm',
    showSunDisc: isDay && weather.kind !== 'rain' && weather.kind !== 'storm',
    showStars: (h < 5.9 || h >= 18.6) && weather.kind !== 'rain' && weather.kind !== 'storm',
    wetRoad,
    rainIntensity,
    rayleigh,
    turbidity,
    mieCoefficient,
  };
}
