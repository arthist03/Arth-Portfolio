import React from 'react';

export type AKLoaderPhase = 'enter_slam' | 'holding' | 'exit_right';

export interface RoboticsF1LoaderProps {
  /** Real boot lifecycle stage driven strictly by actual site/3D load completion */
  phase: AKLoaderPhase;
  showSkipAction?: boolean;
  onSkipToQuickView?: () => void;
}

/** Clean watermark-free vector recreation of the AK · ARTH KADIYA split-band emblem */
export const AKBrandEmblem: React.FC<{ className?: string }> = ({ className = 'w-full h-full' }) => (
  <svg
    viewBox="0 0 360 280"
    className={className}
    role="img"
    aria-label="AK Arth Kadiya"
  >
    <rect width="360" height="280" fill="#f39a54" />
    <g fill="#08090c">
      {/* Upper A */}
      <polygon points="104,54 114,54 140,122 120,122 103,75 84,122 72,122" />
      {/* Lower A legs */}
      <polygon points="62,158 75,158 55,222 65,222 65,226 36,226 36,222 44,222" />
      <polygon points="132,158 153,158 175,222 183,222 183,226 142,226 142,222 152,222" />

      {/* Upper K stem & arm */}
      <path d="M188 56 H244 V60 C231 60 227 65 227 77 V122 H205 V77 C205 65 201 60 188 60 Z" />
      <path d="M273 56 H321 V60 C310 60 301 66 292 77 L257 122 H247 L280 76 C286 67 284 60 273 60 Z" />

      {/* Lower K stem & leg */}
      <path d="M205 158 H227 V205 C227 217 231 222 244 222 V226 H188 V222 C201 222 205 217 205 205 Z" />
      <path d="M261 158 H282 L316 212 C321 219 326 222 334 222 V226 H287 V222 C295 222 296 217 291 209 Z" />
    </g>

    <text
      x="180"
      y="141"
      textAnchor="middle"
      dominantBaseline="central"
      fill="#08090c"
      fontFamily="Manrope, Geist, sans-serif"
      fontWeight="600"
      fontSize="24"
      letterSpacing="9.5"
    >
      ARTH KADIYA
    </text>
  </svg>
);

export const RoboticsF1Loader: React.FC<RoboticsF1LoaderProps> = ({
  phase,
  showSkipAction = false,
  onSkipToQuickView,
}) => {
  const animClass =
    phase === 'exit_right'
      ? 'ak-anim-exit'
      : phase === 'holding'
        ? 'ak-anim-hold'
        : 'ak-anim-enter';

  return (
    <div
      role="status"
      aria-live="polite"
      aria-label="Loading Arth Kadiya portfolio"
      className={`fixed inset-0 z-[120] bg-[#07090d] flex flex-col items-center justify-center p-6 select-none overflow-hidden ${
        phase === 'exit_right' ? 'ak-curtain-exit pointer-events-none' : ''
      }`}
    >
      <div style={{ perspective: 1150 }} className="w-[240px] sm:w-[320px] aspect-[360/280]">
        <div
          style={{ transformStyle: 'preserve-3d' }}
          className={`relative w-full h-full ${animClass}`}
        >
          {/* Front AK Emblem */}
          <div
            style={{
              backfaceVisibility: 'hidden',
              WebkitBackfaceVisibility: 'hidden',
            }}
            className="absolute inset-0 rounded-2xl overflow-hidden border border-[#232936]"
          >
            <AKBrandEmblem className="w-full h-full" />
          </div>

          {/* Reverse AK Emblem for crisp 3D flip */}
          <div
            style={{
              backfaceVisibility: 'hidden',
              WebkitBackfaceVisibility: 'hidden',
              transform: 'rotateY(180deg)',
            }}
            className="absolute inset-0 rounded-2xl overflow-hidden border border-[#232936]"
          >
            <AKBrandEmblem className="w-full h-full" />
          </div>
        </div>
      </div>

      {/* Subtle status & instant 2D Quick View bypass when 3D streaming takes longer */}
      <div className="mt-7 flex flex-col items-center gap-3 min-h-[56px]">
        <div className="w-40 h-1 rounded-full bg-white/10 overflow-hidden">
          <div className="h-full w-1/2 rounded-full bg-[#f39a54] animate-pulse" />
        </div>
        {showSkipAction && onSkipToQuickView && phase !== 'exit_right' ? (
          <button
            type="button"
            onClick={onSkipToQuickView}
            className="px-3.5 py-1.5 rounded-xl border border-white/20 bg-white/10 hover:bg-white/20 text-neutral-200 font-mono-code text-[11px] font-semibold uppercase tracking-wider whitespace-nowrap transition-transform active:scale-[0.98]"
          >
            Open Quick View &rarr;
          </button>
        ) : (
          <span className="text-[11px] font-mono-code font-medium uppercase tracking-widest text-neutral-400">
            Initializing 3D Circuit
          </span>
        )}
      </div>
    </div>
  );
};
