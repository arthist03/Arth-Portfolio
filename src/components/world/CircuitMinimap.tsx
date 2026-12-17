import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { AnimatePresence, motion } from 'framer-motion';
import { Navigation } from 'lucide-react';
import {
  STATIONS,
  StationSpec,
  createJourneyCurve,
} from './journeySpline';

export interface CircuitMinimapProps {
  curve?: THREE.CatmullRomCurve3;
  lapPct: number;
  carU: number;
  activeStationId: StationSpec['id'] | null;
  isNight: boolean;
  surfaceStyle: React.CSSProperties;
  svgClassName?: string;
  onSelectStation: (station: StationSpec) => void;
}

interface ProjectedTrackMap {
  viewBoxW: number;
  viewBoxH: number;
  mainPath: string;
  straightPath: string;
  startFinish: { x: number; y: number };
  stationNodes: { spec: StationSpec; x: number; y: number }[];
  projectWorld: (wx: number, wz: number) => { x: number; y: number };
}

const VIEW_W = 160;
const VIEW_H = 88;
const PAD_X = 10;
const PAD_Y = 9;

/**
 * Projects the 3D ~768m zigzag F1 circuit cleanly onto a 2D SVG broadcast minimap
 * (straight Pit/Home sector along the bottom moving left-to-right, Pit Lane alongside, and
 * Suzuka/Silverstone S-curve zigzags sweeping across the top).
 */
function buildProjectedMap(curve: THREE.CatmullRomCurve3): ProjectedTrackMap {
  const sampleCount = 260;
  const rawMain: THREE.Vector3[] = [];

  for (let i = 0; i < sampleCount; i++) {
    rawMain.push(curve.getPointAt(i / sampleCount));
  }

  let minZ = Infinity;
  let maxZ = -Infinity;
  let minX = Infinity;
  let maxX = -Infinity;

  const scan = (pt: THREE.Vector3) => {
    if (pt.z < minZ) minZ = pt.z;
    if (pt.z > maxZ) maxZ = pt.z;
    if (pt.x < minX) minX = pt.x;
    if (pt.x > maxX) maxX = pt.x;
  };
  rawMain.forEach(scan);

  const spanZ = Math.max(1, maxZ - minZ);
  const spanX = Math.max(1, maxX - minX);
  const drawW = VIEW_W - PAD_X * 2;
  const drawH = VIEW_H - PAD_Y * 2;
  const scale = Math.min(drawW / spanZ, drawH / spanX);
  const offsetX = (VIEW_W - spanZ * scale) * 0.5;
  const offsetY = (VIEW_H - spanX * scale) * 0.5;

  const projectWorld = (wx: number, wz: number) => ({
    x: Number((offsetX + (maxZ - wz) * scale).toFixed(2)),
    y: Number((offsetY + (maxX - wx) * scale).toFixed(2)),
  });

  const mainPath =
    rawMain
      .map((p, idx) => {
        const pt = projectWorld(p.x, p.z);
        return `${idx === 0 ? 'M' : 'L'}${pt.x} ${pt.y}`;
      })
      .join(' ') + ' Z';

  // Highlight the Start/Finish straight (u from 0.855 through 0 to 0.025)
  const straightPts: THREE.Vector3[] = [];
  for (let k = 0; k <= 48; k++) {
    const u = (0.855 + (k / 48) * 0.17) % 1;
    straightPts.push(curve.getPointAt(u));
  }
  const straightPath = straightPts
    .map((p, idx) => {
      const pt = projectWorld(p.x, p.z);
      return `${idx === 0 ? 'M' : 'L'}${pt.x} ${pt.y}`;
    })
    .join(' ');

  const sfPt = curve.getPointAt(0);
  const startFinish = projectWorld(sfPt.x, sfPt.z);

  const stationNodes = STATIONS.map((spec) => {
    const wp = curve.getPointAt(spec.u);
    const projected = projectWorld(wp.x, wp.z);
    return { spec, ...projected };
  });

  return {
    viewBoxW: VIEW_W,
    viewBoxH: VIEW_H,
    mainPath,
    straightPath,
    startFinish,
    stationNodes,
    projectWorld,
  };
}

export const CircuitMinimap: React.FC<CircuitMinimapProps> = ({
  curve: curveProp,
  lapPct,
  carU,
  activeStationId,
  isNight,
  surfaceStyle,
  svgClassName = 'w-[66px] h-[34px] sm:w-[74px] sm:h-[36px]',
  onSelectStation,
}) => {
  const [expanded, setExpanded] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const curve = useMemo(() => curveProp ?? createJourneyCurve(), [curveProp]);
  const map = useMemo(() => buildProjectedMap(curve), [curve]);

  const carMarker = useMemo(() => {
    const wp = curve.getPointAt(((carU % 1) + 1) % 1);
    return map.projectWorld(wp.x, wp.z);
  }, [curve, map, carU]);

  useEffect(() => {
    if (!expanded) return;
    const onPointerDown = (e: PointerEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setExpanded(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setExpanded(false);
    };
    document.addEventListener('pointerdown', onPointerDown, true);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown, true);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [expanded]);

  const trackStroke = isNight ? 'rgba(255,255,255,0.42)' : 'rgba(15,23,42,0.34)';
  const straightStroke = isNight ? 'rgba(255,255,255,0.88)' : 'rgba(15,23,42,0.82)';

  return (
    <div ref={containerRef} className="relative flex items-center shrink-0">
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        aria-expanded={expanded}
        aria-label={`Circuit minimap (${lapPct}% lap complete). Click to inspect track and stations`}
        title={`768 m Zigzag Circuit Minimap (${lapPct}%) — Click to view full layout & jump to station`}
        className={`group flex items-center gap-1.5 rounded-lg px-1.5 py-0.5 transition-colors duration-200 active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500 ${
          isNight ? 'hover:bg-white/10' : 'hover:bg-slate-200/75'
        }`}
      >
        <svg
          viewBox={`0 0 ${map.viewBoxW} ${map.viewBoxH}`}
          className={`${svgClassName} shrink-0 overflow-visible`}
          aria-hidden="true"
        >
          <path
            d={map.mainPath}
            fill="none"
            stroke={trackStroke}
            strokeWidth={5.8}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d={map.straightPath}
            fill="none"
            stroke={straightStroke}
            strokeWidth={5.8}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          {map.stationNodes.map((n) => (
            <circle
              key={n.spec.id}
              cx={n.x}
              cy={n.y}
              r={activeStationId === n.spec.id ? 4.4 : 3.2}
              fill={n.spec.accentHex}
              stroke={isNight ? '#09090b' : '#ffffff'}
              strokeWidth={1.3}
            />
          ))}
          <circle
            cx={carMarker.x}
            cy={carMarker.y}
            r={7.5}
            fill="#ef4444"
            fillOpacity={0.28}
          />
          <circle
            cx={carMarker.x}
            cy={carMarker.y}
            r={4.6}
            fill="#ef4444"
            stroke="#ffffff"
            strokeWidth={1.6}
          />
        </svg>
      </button>

      <AnimatePresence>
        {expanded && (
          <motion.div
            initial={{ opacity: 0, y: -6, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -6, scale: 0.97 }}
            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
            style={surfaceStyle}
            className={`absolute left-0 top-full mt-2.5 w-[285px] sm:w-[330px] max-w-[calc(100vw-20px)] p-3 rounded-2xl backdrop-blur-2xl shadow-2xl border z-50 ${
              isNight
                ? 'border-white/15 text-neutral-100'
                : 'border-slate-200 text-slate-900'
            }`}
          >
            <div className="flex items-center justify-between gap-2 mb-2">
              <div className="flex items-center gap-1.5 min-w-0">
                <Navigation className="w-3.5 h-3.5 text-red-500 shrink-0" />
                <span className="text-[12px] font-semibold truncate">Circuit Map</span>
              </div>
              <span
                className={`text-[10px] font-medium tabular-nums whitespace-nowrap ${
                  isNight ? 'text-neutral-300' : 'text-slate-600'
                }`}
              >
                768 m Zigzag · {lapPct}%
              </span>
            </div>

            <div
              className={`rounded-xl p-2 border ${
                isNight ? 'bg-black/40 border-white/10' : 'bg-slate-100/90 border-slate-200'
              }`}
            >
              <svg
                viewBox={`0 0 ${map.viewBoxW} ${map.viewBoxH}`}
                className="w-full h-[88px] sm:h-[98px] overflow-visible"
              >
                <path
                  d={map.mainPath}
                  fill="none"
                  stroke={trackStroke}
                  strokeWidth={4.6}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <path
                  d={map.straightPath}
                  fill="none"
                  stroke={straightStroke}
                  strokeWidth={4.6}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <rect
                  x={map.startFinish.x - 1.5}
                  y={map.startFinish.y - 5}
                  width={3}
                  height={10}
                  rx={1}
                  fill="#ffffff"
                  stroke="#0f172a"
                  strokeWidth={0.8}
                />

                {map.stationNodes.map((n) => {
                  const isActive = activeStationId === n.spec.id;
                  return (
                    <g
                      key={n.spec.id}
                      onClick={() => {
                        onSelectStation(n.spec);
                        setExpanded(false);
                      }}
                      className="cursor-pointer"
                    >
                      <circle
                        cx={n.x}
                        cy={n.y}
                        r={isActive ? 5.6 : 4.2}
                        fill={n.spec.accentHex}
                        stroke={isNight ? '#09090b' : '#ffffff'}
                        strokeWidth={1.5}
                      />
                    </g>
                  );
                })}

                <circle cx={carMarker.x} cy={carMarker.y} r={8.5} fill="#ef4444" fillOpacity={0.28} />
                <circle
                  cx={carMarker.x}
                  cy={carMarker.y}
                  r={4.8}
                  fill="#ef4444"
                  stroke="#ffffff"
                  strokeWidth={1.6}
                />
              </svg>
            </div>

            <div className="mt-2 grid grid-cols-3 gap-1">
              {STATIONS.map((s) => {
                const isActive = activeStationId === s.id;
                return (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => {
                      onSelectStation(s);
                      setExpanded(false);
                    }}
                    className={`flex items-center gap-1.5 px-2 py-1.5 rounded-lg text-[10px] font-semibold transition-colors active:scale-[0.98] ${
                      isActive
                        ? isNight
                          ? 'bg-white text-slate-950'
                          : 'bg-slate-900 text-white'
                        : isNight
                          ? 'bg-white/5 hover:bg-white/15 text-neutral-200'
                          : 'bg-slate-100 hover:bg-slate-200 text-slate-800'
                    }`}
                  >
                    <span
                      className="w-2 h-2 rounded-full shrink-0"
                      style={{ backgroundColor: s.accentHex }}
                    />
                    <span className="truncate">{s.shortLabel}</span>
                  </button>
                );
              })}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
