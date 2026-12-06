import { useEffect, useState } from "react";
import { motion, useMotionValue, useSpring } from "framer-motion";

/**
 * Smooth, GPU-accelerated cursor flow aura + trailing ring for pointer devices.
 * Uses MotionValues directly so pointer movement triggers zero React re-renders.
 */
export default function CursorFlow() {
  const [enabled, setEnabled] = useState(false);
  const [pressed, setPressed] = useState(false);

  const rawX = useMotionValue(-200);
  const rawY = useMotionValue(-200);

  // Soft ambient spotlight glow
  const glowX = useSpring(rawX, { stiffness: 120, damping: 24, mass: 0.6 });
  const glowY = useSpring(rawY, { stiffness: 120, damping: 24, mass: 0.6 });

  // Precision trailing ring
  const ringX = useSpring(rawX, { stiffness: 360, damping: 28, mass: 0.3 });
  const ringY = useSpring(rawY, { stiffness: 360, damping: 28, mass: 0.3 });

  useEffect(() => {
    if (typeof window === "undefined") return;
    const finePointer = window.matchMedia("(pointer: fine)").matches;
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!finePointer || reducedMotion) return;

    setEnabled(true);

    const onMove = (e: MouseEvent) => {
      rawX.set(e.clientX);
      rawY.set(e.clientY);
    };
    const onDown = () => setPressed(true);
    const onUp = () => setPressed(false);
    const onLeave = () => {
      rawX.set(-300);
      rawY.set(-300);
    };

    window.addEventListener("mousemove", onMove, { passive: true });
    window.addEventListener("mousedown", onDown, { passive: true });
    window.addEventListener("mouseup", onUp, { passive: true });
    document.addEventListener("mouseleave", onLeave);

    return () => {
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mousedown", onDown);
      window.removeEventListener("mouseup", onUp);
      document.removeEventListener("mouseleave", onLeave);
    };
  }, [rawX, rawY]);

  if (!enabled) return null;

  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 z-50 overflow-hidden">
      {/* Ambient violet radial aura */}
      <motion.div
        style={{
          x: glowX,
          y: glowY,
          translateX: "-50%",
          translateY: "-50%",
          background:
            "radial-gradient(circle, rgba(139,92,246,0.16) 0%, rgba(167,139,250,0.06) 42%, transparent 72%)",
        }}
        className="absolute h-64 w-64 rounded-full"
      />

      {/* Crisp trailing pointer ring with click squeeze */}
      <motion.div
        style={{
          x: ringX,
          y: ringY,
          translateX: "-50%",
          translateY: "-50%",
        }}
        animate={{
          scale: pressed ? 0.72 : 1,
          borderColor: pressed ? "rgba(167,139,250,0.9)" : "rgba(139,92,246,0.45)",
        }}
        transition={{ duration: 0.14 }}
        className="absolute h-7 w-7 rounded-full border"
      />
    </div>
  );
}
