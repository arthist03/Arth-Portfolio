import React, { useEffect, useState, useCallback } from 'react';
import { X, ChevronRight } from 'lucide-react';
import { DeviceClass } from '../../utils/deviceTier';

export interface TourStepSpec {
  selector: string;
  fallbackSelector?: string;
  title: string;
  body: string;
}

const DESKTOP_STEPS: TourStepSpec[] = [
  {
    selector: '[data-tour="desktop-sectors"]',
    title: 'Jump Between Circuit Stations',
    body: 'Click any station here (About through Contact) or press Left and Right Arrows. The Ferrari uses its autonomous AI brain to steer through corners and park smoothly at your stop.',
  },
  {
    selector: '[data-tour="tv-console"]',
    fallbackSelector: '[data-tour="desktop-sectors"]',
    title: 'Station Details & Manual Drive',
    body: 'Read section details here or press Enter to expand full screen. Hold W for gas or S for brake and reverse while the AI brain steers cleanly around corners.',
  },
  {
    selector: '[data-tour="pitstop-btn"]',
    title: 'Pit Stop for Classic Website',
    body: 'Click the red Pit Stop button to enter the side F1 pit lane and switch into the classic website layout, then exit right back onto the track.',
  },
  {
    selector: '[data-tour="reset-btn"]',
    title: 'Restart Circuit Anytime',
    body: 'Click Restart or press R to reset the car cleanly back to Start and About Station.',
  },
];

const MOBILE_STEPS: TourStepSpec[] = [
  {
    selector: '[data-tour="mobile-next-btn"]',
    title: 'Auto Drive to Next Station',
    body: 'Tap this button or the Left button to let the AI brain automatically accelerate, steer corners, and dock smoothly at the next section.',
  },
  {
    selector: '[data-tour="mobile-pedals"]',
    title: 'Forward & Brake Controls',
    body: 'Hold Play to drive forward or Rewind to brake and reverse manually. The AI brain keeps lane centering and corner steering automatic.',
  },
  {
    selector: '[data-tour="mobile-station-banner"]',
    fallbackSelector: '[data-tour="sector-pill"]',
    title: 'Open Station Details',
    body: 'Tap Open to read details for the parked station, or use the top sector selector to jump directly to any station.',
  },
  {
    selector: '[data-tour="pitstop-btn"]',
    title: 'Pit Stop Classic Website',
    body: 'Tap the red Pit button anytime to pull into the pit lane garage and switch to the classic layout.',
  },
];

interface SpotlightTourProps {
  open: boolean;
  deviceClass: DeviceClass;
  isNight: boolean;
  onClose: () => void;
}

interface BoxRect {
  left: number;
  top: number;
  width: number;
  height: number;
}

export const SpotlightTour: React.FC<SpotlightTourProps> = ({
  open,
  deviceClass,
  isNight,
  onClose,
}) => {
  const steps = deviceClass === 'mobile' ? MOBILE_STEPS : DESKTOP_STEPS;
  const [stepIdx, setStepIdx] = useState(0);
  const [targetRect, setTargetRect] = useState<BoxRect | null>(null);
  const [vp, setVp] = useState<{ w: number; h: number }>(() =>
    typeof window !== 'undefined'
      ? { w: window.innerWidth, h: window.innerHeight }
      : { w: 1280, h: 800 }
  );

  const currentStep = steps[Math.min(stepIdx, steps.length - 1)];

  const measureTarget = useCallback(() => {
    if (!open || !currentStep) return;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    setVp({ w: vw, h: vh });

    let el = document.querySelector(currentStep.selector) as HTMLElement | null;
    if ((!el || el.offsetWidth === 0 || el.offsetHeight === 0) && currentStep.fallbackSelector) {
      el = document.querySelector(currentStep.fallbackSelector) as HTMLElement | null;
    }

    if (el && el.offsetWidth > 0 && el.offsetHeight > 0) {
      const r = el.getBoundingClientRect();
      const pad = 6;
      const left = Math.max(4, r.left - pad);
      const top = Math.max(4, r.top - pad);
      const right = Math.min(vw - 4, r.right + pad);
      const bottom = Math.min(vh - 4, r.bottom + pad);
      setTargetRect({
        left,
        top,
        width: Math.max(24, right - left),
        height: Math.max(24, bottom - top),
      });
    } else {
      setTargetRect(null);
    }
  }, [open, currentStep]);

  useEffect(() => {
    if (!open) return;
    setStepIdx(0);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    measureTarget();
    const t = window.setTimeout(measureTarget, 80);
    window.addEventListener('resize', measureTarget);
    return () => {
      window.clearTimeout(t);
      window.removeEventListener('resize', measureTarget);
    };
  }, [open, stepIdx, measureTarget]);

  const handleNext = useCallback(() => {
    if (stepIdx >= steps.length - 1) {
      onClose();
    } else {
      setStepIdx((i) => i + 1);
    }
  }, [stepIdx, steps.length, onClose]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === 'ArrowRight' || e.key === 'Enter') {
        e.preventDefault();
        handleNext();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose, handleNext]);

  if (!open || !currentStep) return null;

  const isLast = stepIdx >= steps.length - 1;
  const cardWidth = Math.min(340, vp.w - 24);
  let cardLeft = (vp.w - cardWidth) / 2;
  let cardTop: number | undefined = vp.h * 0.35;
  let cardBottom: number | undefined = undefined;

  if (targetRect) {
    const center = targetRect.left + targetRect.width / 2;
    cardLeft = Math.max(12, Math.min(vp.w - cardWidth - 12, center - cardWidth / 2));
    const spaceBelow = vp.h - (targetRect.top + targetRect.height);
    const spaceAbove = targetRect.top;
    if (spaceBelow >= 210 || spaceBelow >= spaceAbove) {
      cardTop = Math.min(vp.h - 205, targetRect.top + targetRect.height + 14);
      cardBottom = undefined;
    } else {
      cardTop = undefined;
      cardBottom = Math.min(vp.h - 190, vp.h - targetRect.top + 14);
    }
  }

  return (
    <div
      className="fixed inset-0 z-[110] pointer-events-auto"
      role="dialog"
      aria-modal="true"
      aria-label={`Portfolio tour step ${stepIdx + 1} of ${steps.length}`}
    >
      {/* Dimmed backdrop leaving ONLY the active target square at 100% visibility/brightness */}
      {targetRect ? (
        <div
          aria-hidden="true"
          style={{
            left: targetRect.left,
            top: targetRect.top,
            width: targetRect.width,
            height: targetRect.height,
            boxShadow: '0 0 0 9999px rgba(4, 7, 15, 0.78)',
            border: '2px solid rgba(255, 255, 255, 0.94)',
            transition:
              'left 260ms cubic-bezier(0.22, 1, 0.36, 1), top 260ms cubic-bezier(0.22, 1, 0.36, 1), width 260ms cubic-bezier(0.22, 1, 0.36, 1), height 260ms cubic-bezier(0.22, 1, 0.36, 1)',
          }}
          className="fixed rounded-2xl pointer-events-none"
        />
      ) : (
        <div
          aria-hidden="true"
          className="fixed inset-0 bg-[#04070f]/80 pointer-events-none"
        />
      )}

      {/* Anchored crisp step card */}
      <div
        style={{
          left: cardLeft,
          top: cardTop,
          bottom: cardBottom,
          width: cardWidth,
          backgroundColor: isNight ? '#181818' : '#ffffff',
        }}
        className={`fixed rounded-2xl p-4 border shadow-2xl transition-all duration-300 ${
          isNight ? 'text-white border-white/20' : 'text-slate-900 border-slate-300'
        }`}
      >
        <div className="flex items-center justify-between gap-2 mb-2">
          <span
            className={`text-[10px] font-mono font-bold uppercase tracking-wider px-2 py-0.5 rounded-md ${
              isNight ? 'bg-white/10 text-neutral-200' : 'bg-slate-200 text-slate-800'
            }`}
          >
            Tour {stepIdx + 1} / {steps.length}
          </span>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close tour"
            className={`p-1 rounded-lg transition-transform active:scale-95 ${
              isNight ? 'hover:bg-white/15 text-neutral-300' : 'hover:bg-slate-200 text-slate-600'
            }`}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <h3 className="text-[14px] font-semibold leading-snug mb-1">{currentStep.title}</h3>
        <p
          className={`text-[12px] leading-relaxed mb-4 ${
            isNight ? 'text-neutral-300' : 'text-slate-600'
          }`}
        >
          {currentStep.body}
        </p>

        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={onClose}
            className={`px-2.5 py-1.5 rounded-xl text-[12px] font-medium transition-colors ${
              isNight
                ? 'text-neutral-300 hover:bg-white/10'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            Skip tour
          </button>

          <button
            type="button"
            onClick={handleNext}
            className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-[12px] font-semibold transition-transform active:scale-[0.98] ${
              isNight
                ? 'bg-white text-slate-950 hover:bg-neutral-200'
                : 'bg-slate-900 text-white hover:bg-black'
            }`}
          >
            <span>{isLast ? 'Start driving' : 'Next'}</span>
            {!isLast && <ChevronRight className="w-3.5 h-3.5" />}
          </button>
        </div>
      </div>
    </div>
  );
};
