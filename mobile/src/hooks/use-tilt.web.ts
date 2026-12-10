import { useEffect } from "react";
import { ReduceMotion, useReducedMotion, useSharedValue, withSpring, type SharedValue } from "react-native-reanimated";

/** How far the "phone" is tilted, -1…1 on each axis. On the web the pointer stands in for the tilt. */
export type Tilt = { x: SharedValue<number>; y: SharedValue<number> };

const FOLLOW = { damping: 18, stiffness: 90, reduceMotion: ReduceMotion.System };

export function useTiltValues(): Tilt {
  const x = useSharedValue(0);
  const y = useSharedValue(0);
  return { x, y };
}

/** Moves `tilt` with the pointer across the window while mounted. */
export function TiltSensor({ tilt }: { tilt: Tilt }) {
  const reduced = useReducedMotion();
  useEffect(() => {
    if (reduced || typeof window === "undefined") return;
    const move = (event: PointerEvent) => {
      const x = Math.max(-1, Math.min(1, (event.clientX / window.innerWidth) * 2 - 1));
      const y = Math.max(-1, Math.min(1, (event.clientY / window.innerHeight) * 2 - 1));
      tilt.x.set(withSpring(x, FOLLOW));
      tilt.y.set(withSpring(y, FOLLOW));
    };
    window.addEventListener("pointermove", move);
    return () => window.removeEventListener("pointermove", move);
  }, [reduced, tilt]);
  return null;
}
