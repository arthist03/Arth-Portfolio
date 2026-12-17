import React from 'react';
import { X, Compass } from 'lucide-react';
import { DeviceClass } from '../../utils/deviceTier';

interface SpotlightTourProps {
  open: boolean;
  deviceClass: DeviceClass;
  isNight: boolean;
  onClose: () => void;
}

/**
 * Non-blocking single compact navigation hint replacing multi-step modal overlays.
 */
export const SpotlightTour: React.FC<SpotlightTourProps> = ({
  open,
  deviceClass,
  isNight,
  onClose,
}) => {
  if (!open) return null;

  const hintText =
    deviceClass === 'desktop'
      ? 'Click any station tab or press Auto Drive'
      : 'Tap any station pill or Drive to Next';

  return (
    <div
      data-nosnippet="true"
      role="status"
      aria-label="Circuit navigation tip"
      className="fixed top-[68px] sm:top-[76px] left-3 right-3 z-[70] pointer-events-none flex justify-center"
    >
      <div
        className={`pointer-events-auto inline-flex items-center gap-2.5 px-3.5 py-2 rounded-2xl border shadow-lg backdrop-blur-xl text-[12px] font-medium transition-opacity duration-300 ${
          isNight
            ? 'bg-[#181818]/92 text-neutral-100 border-white/15'
            : 'bg-white/94 text-slate-900 border-slate-200'
        }`}
      >
        <Compass className="w-3.5 h-3.5 text-sky-400 shrink-0" />
        <span className="truncate">{hintText}</span>
        <button
          type="button"
          onClick={onClose}
          aria-label="Dismiss hint"
          className={`p-1 rounded-lg transition-transform active:scale-95 ${
            isNight
              ? 'hover:bg-white/15 text-neutral-300'
              : 'hover:bg-slate-200 text-slate-600'
          }`}
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
};
