import { useEffect, type ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import Animated, {
  Easing,
  Extrapolation,
  ReduceMotion,
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withTiming,
  type SharedValue,
} from "react-native-reanimated";

/**
 * A ring of short ticks, filled clockwise up to `value` (0–1). The ticks light up one
 * after another when it appears, like a gauge powering on. Content sits in the middle.
 */
export function TickRing({
  size,
  value,
  ticks = 28,
  tick = { width: 3, height: 9 },
  color = "#FFFFFF",
  track = "rgba(255, 255, 255, 0.24)",
  delay = 200,
  children,
}: {
  size: number;
  value: number;
  ticks?: number;
  tick?: { width: number; height: number };
  color?: string;
  track?: string;
  delay?: number;
  children?: ReactNode;
}) {
  const fill = useSharedValue(0);
  const target = Math.max(0, Math.min(1, value));
  useEffect(() => {
    fill.set(withDelay(delay, withTiming(target, { duration: 900, easing: Easing.out(Easing.cubic), reduceMotion: ReduceMotion.System })));
  }, [delay, fill, target]);
  return (
    <View style={{ width: size, height: size, alignItems: "center", justifyContent: "center" }}>
      {Array.from({ length: ticks }, (_, index) => (
        <Tick key={index} index={index} ticks={ticks} size={size} tick={tick} color={color} track={track} fill={fill} />
      ))}
      <View style={styles.center}>{children}</View>
    </View>
  );
}

function Tick({
  index,
  ticks,
  size,
  tick,
  color,
  track,
  fill,
}: {
  index: number;
  ticks: number;
  size: number;
  tick: { width: number; height: number };
  color: string;
  track: string;
  fill: SharedValue<number>;
}) {
  const lit = useAnimatedStyle(() => ({
    opacity: interpolate(fill.get() * ticks - index, [0, 1], [0, 1], Extrapolation.CLAMP),
  }));
  const frame = {
    left: size / 2 - tick.width / 2,
    width: tick.width,
    height: tick.height,
    borderRadius: tick.width / 2,
    transformOrigin: `${tick.width / 2}px ${size / 2}px`,
    transform: [{ rotate: (index / ticks) * 360 + "deg" }],
  };
  return (
    <View style={[styles.tick, frame, { backgroundColor: track }]}>
      <Animated.View style={[StyleSheet.absoluteFill, { borderRadius: tick.width / 2, backgroundColor: color }, lit]} />
    </View>
  );
}

const styles = StyleSheet.create({
  tick: { position: "absolute", top: 0 },
  center: { alignItems: "center", justifyContent: "center" },
});
