import { SensorType, useAnimatedReaction, useAnimatedSensor, useReducedMotion, useSharedValue, type SharedValue } from "react-native-reanimated";

/** How far the phone is tilted: x left (-1) to right (1), y away (-1) to towards you (1). */
export type Tilt = { x: SharedValue<number>; y: SharedValue<number> };

export function useTiltValues(): Tilt {
  const x = useSharedValue(0);
  const y = useSharedValue(0);
  return { x, y };
}

/**
 * Feeds `tilt` from the gravity sensor while it is mounted (mount it only while the screen is
 * visible). Side to side is absolute; forwards and back is measured from how the phone is
 * usually held, so it settles back to neutral after a moment. Still when Reduce Motion is on.
 */
export function TiltSensor({ tilt }: { tilt: Tilt }) {
  const reduced = useReducedMotion();
  const gravity = useAnimatedSensor(SensorType.GRAVITY, { interval: 20 });
  const rest = useSharedValue<number | null>(null);
  useAnimatedReaction(
    () => gravity.sensor.value,
    (g) => {
      if (reduced) return;
      const size = Math.hypot(g.x, g.y, g.z);
      if (!size) return;
      const gx = g.x / size;
      const gy = g.y / size;
      const previous = rest.get();
      const base = previous === null ? gy : previous + (gy - previous) * 0.015;
      rest.set(base);
      const targetX = Math.max(-1, Math.min(1, gx / 0.45));
      const targetY = Math.max(-1, Math.min(1, (gy - base) / 0.3));
      tilt.x.set(tilt.x.get() + (targetX - tilt.x.get()) * 0.16);
      tilt.y.set(tilt.y.get() + (targetY - tilt.y.get()) * 0.16);
    },
  );
  return null;
}
