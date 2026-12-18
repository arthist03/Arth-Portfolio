import { useEffect, useRef, useCallback, useState } from "react";
import { useTheme } from "./themeStore";

const PARTICLE_COLORS = ["#f59e0b", "#ef4444", "#3b82f6", "#10b981", "#8b5cf6"];

const CursorEffect = () => {
  const cursorRef = useRef<HTMLDivElement>(null);
  const innerCursorRef = useRef<HTMLDivElement>(null);
  const mousePos = useRef({ x: -100, y: -100 });
  const cursorPos = useRef({ x: -100, y: -100 });
  const animationId = useRef<number>();
  const particleTimersRef = useRef<Set<number>>(new Set());
  const particleElsRef = useRef<Set<HTMLDivElement>>(new Set());
  const { theme } = useTheme();
  const [isTouchDevice, setIsTouchDevice] = useState(false);

  useEffect(() => {
    // Detect mobile touch devices (coarse pointer) or reduced motion preference
    const isTouch =
      window.matchMedia("(pointer: coarse)").matches ||
      window.matchMedia("(prefers-reduced-motion: reduce)").matches ||
      "ontouchstart" in window ||
      navigator.maxTouchPoints > 0;
    setIsTouchDevice(isTouch);
  }, []);

  const createParticle = useCallback(
    (x: number, y: number) => {
      const particle = document.createElement("div");
      // Highest z-index below cursor so particles don't hide under cards
      particle.className = "fixed pointer-events-none z-[99990] transition-all duration-1000";
      particle.style.left = `${x}px`;
      particle.style.top = `${y}px`;
      particle.style.transform = "translate(-50%, -50%) rotate(0deg)";
      particle.style.width = `${Math.random() * 8 + 6}px`;
      particle.style.height = `${Math.random() * 8 + 6}px`;
      particle.style.border = theme === "dark" ? "1.5px solid #ffffff" : "1.5px solid #0f172a";
      particle.style.backgroundColor = PARTICLE_COLORS[Math.floor(Math.random() * PARTICLE_COLORS.length)];
      
      document.body.appendChild(particle);
      particleElsRef.current.add(particle);

      const tAnimate = window.setTimeout(() => {
        particleTimersRef.current.delete(tAnimate);
        particle.style.opacity = "0";
        const angle = Math.random() * 360;
        const radius = Math.random() * 40 + 20;
        const rad = (angle * Math.PI) / 180;
        const tx = Math.cos(rad) * radius;
        const ty = Math.sin(rad) * radius;
        particle.style.transform = `translate(-50%, -50%) translate(${tx}px, ${ty}px) rotate(${angle}deg) scale(0.2)`;
      }, 50);
      particleTimersRef.current.add(tAnimate);

      const tCleanup = window.setTimeout(() => {
        particleTimersRef.current.delete(tCleanup);
        particleElsRef.current.delete(particle);
        if (document.body.contains(particle)) {
          document.body.removeChild(particle);
        }
      }, 1000);
      particleTimersRef.current.add(tCleanup);
    },
    [theme]
  );

  const isHoverRef = useRef(false);
  const scaleRef = useRef(1);

  const updateCursor = useCallback(() => {
    if (document.hidden) {
      animationId.current = requestAnimationFrame(updateCursor);
      return;
    }

    const dx = mousePos.current.x - cursorPos.current.x;
    const dy = mousePos.current.y - cursorPos.current.y;

    cursorPos.current.x += dx * 0.25;
    cursorPos.current.y += dy * 0.25;

    const targetScale = isHoverRef.current ? 1.5 : 1;
    scaleRef.current += (targetScale - scaleRef.current) * 0.22;

    if (cursorRef.current) {
      cursorRef.current.style.transform = `translate3d(${cursorPos.current.x}px, ${cursorPos.current.y}px, 0) translate(-50%, -50%) scale(${scaleRef.current})`;
    }

    if (innerCursorRef.current) {
      const innerScale = isHoverRef.current ? 1.5 : 1;
      innerCursorRef.current.style.transform = `translate3d(${mousePos.current.x}px, ${mousePos.current.y}px, 0) translate(-50%, -50%) scale(${innerScale})`;
    }

    animationId.current = requestAnimationFrame(updateCursor);
  }, []);

  useEffect(() => {
    if (isTouchDevice) return;

    const handleMouseMove = (e: MouseEvent) => {
      const target = e.target as HTMLElement;
      const isNavbar = !!target.closest("nav");
      const isGame = !!target.closest("[data-byte-run], [aria-label*='Byte Run']");
      const isClickable = !!target.closest("a, button, input, textarea, [role='button'], .cursor-pointer");

      mousePos.current = { x: e.clientX, y: e.clientY };

      if (cursorRef.current && innerCursorRef.current) {
        if (isNavbar) {
          cursorRef.current.style.opacity = "0";
          innerCursorRef.current.style.opacity = "0";
          return;
        }

        cursorRef.current.style.opacity = "1";
        innerCursorRef.current.style.opacity = "1";
        isHoverRef.current = isClickable;

        if (isClickable) {
          cursorRef.current.style.backgroundColor =
            theme === "dark" ? "rgba(255, 255, 255, 0.18)" : "rgba(15, 23, 42, 0.1)";
          innerCursorRef.current.style.backgroundColor = "#ef4444";
        } else {
          cursorRef.current.style.backgroundColor = "transparent";
          innerCursorRef.current.style.backgroundColor = theme === "dark" ? "#ffffff" : "#0f172a";
        }
      }

      // Spawn trailing particles across page, but suppress over the game widget to keep game clean
      if (Math.random() > 0.88 && !isNavbar && !isGame) {
        createParticle(e.clientX, e.clientY);
      }
    };

    const hideCursor = () => {
      if (cursorRef.current && innerCursorRef.current) {
        cursorRef.current.style.opacity = "0";
        innerCursorRef.current.style.opacity = "0";
      }
    };

    const timers = particleTimersRef.current;
    const els = particleElsRef.current;

    window.addEventListener("mousemove", handleMouseMove, { passive: true });
    window.addEventListener("scroll", hideCursor, { passive: true });
    window.addEventListener("blur", hideCursor);
    document.documentElement.addEventListener("mouseleave", hideCursor);
    animationId.current = requestAnimationFrame(updateCursor);

    return () => {
      window.removeEventListener("mousemove", handleMouseMove);
      window.removeEventListener("scroll", hideCursor);
      window.removeEventListener("blur", hideCursor);
      document.documentElement.removeEventListener("mouseleave", hideCursor);
      if (animationId.current) cancelAnimationFrame(animationId.current);
      timers.forEach((id) => window.clearTimeout(id));
      timers.clear();
      els.forEach((el) => {
        if (document.body.contains(el)) document.body.removeChild(el);
      });
      els.clear();
    };
  }, [isTouchDevice, theme, updateCursor, createParticle]);

  // Completely omit custom cursor DOM on touch screens
  if (isTouchDevice) return null;

  return (
    <>
      <div
        ref={cursorRef}
        className="fixed top-0 left-0 pointer-events-none z-[99999] rounded-lg border-2 border-slate-900 dark:border-white opacity-0 hidden md:block will-change-transform"
        style={{
          width: "28px",
          height: "28px",
          transform: "translate3d(-100px, -100px, 0) translate(-50%, -50%)",
          transition:
            "background-color 0.15s ease-out, border-color 0.15s ease-out, opacity 0.15s ease-out",
        }}
      />
      <div
        ref={innerCursorRef}
        className="fixed top-0 left-0 pointer-events-none z-[99999] rounded-sm opacity-0 hidden md:block will-change-transform"
        style={{
          width: "8px",
          height: "8px",
          transform: "translate3d(-100px, -100px, 0) translate(-50%, -50%)",
          transition:
            "background-color 0.15s ease-out, opacity 0.15s ease-out",
        }}
      />
    </>
  );
};

export default CursorEffect;
