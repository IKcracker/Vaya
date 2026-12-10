import { useEffect, useMemo } from "react";
import { View, type ViewStyle } from "react-native";
import Animated, {
  Easing,
  Extrapolation,
  ReduceMotion,
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withTiming,
} from "react-native-reanimated";
import type { RouteCoordinate } from "@/lib/api";
import { themedStyles, useColors } from "@/hooks/use-design";
import { AppIcon } from "../app-icon";

type Point = { x: number; y: number };
type Axis = "x+" | "x-" | "y+" | "y-";
type Shape = { points: Point[]; segments: { a: Point; b: Point }[]; axis: Axis; real: boolean; lengths: number[] };

/**
 * The real shape of a route, drawn from its path coordinates and fitted into a
 * box. Without road geometry (no path, or only the two end points) it draws a
 * dashed arc instead, so an estimate never passes for a real road.
 *
 * The line reveals itself from origin to destination, the destination pops in
 * as it arrives, and `marker` (0–1) places a car along the way.
 */
export function RouteShape({
  path,
  width,
  height,
  stroke = 3,
  color,
  glow,
  glowWidth = stroke * 3,
  ends = "ink",
  marker = null,
  animate = true,
  delay = 0,
  duration = 1100,
  maxPoints = 28,
}: {
  path?: RouteCoordinate[];
  width: number;
  height: number;
  stroke?: number;
  color?: string;
  glow?: string;
  glowWidth?: number;
  ends?: "ink" | "onInk" | false;
  marker?: number | null;
  animate?: boolean;
  delay?: number;
  duration?: number;
  maxPoints?: number;
}) {
  const styles = useStyles();
  const theme = useColors();
  const lineColor = color ?? theme.text;
  const pad = Math.max(10, glowWidth / 2 + 6, ends ? 10 : 0, marker !== null ? 14 : 0);
  const shape = useMemo(() => buildShape(path, width, height, pad, maxPoints), [path, width, height, pad, maxPoints]);
  const reveal = useSharedValue(animate ? 0 : 1);
  useEffect(() => {
    if (!animate) return;
    reveal.set(withDelay(delay, withTiming(1, { duration, easing: Easing.out(Easing.cubic), reduceMotion: ReduceMotion.System })));
  }, [animate, delay, duration, reveal]);

  const horizontal = shape.axis === "x+" || shape.axis === "x-";
  const clip = useAnimatedStyle(() => (horizontal ? { width: reveal.get() * width } : { height: reveal.get() * height }));
  const arrive = useAnimatedStyle(() => ({
    opacity: interpolate(reveal.get(), [0.82, 0.95], [0, 1], Extrapolation.CLAMP),
    transform: [{ scale: interpolate(reveal.get(), [0.82, 0.94, 1], [0.3, 1.35, 1], Extrapolation.CLAMP) }],
  }));
  const start = shape.points[0];
  const end = shape.points[shape.points.length - 1];
  const car = marker === null ? null : pointAt(shape, Math.min(1, Math.max(0, marker)));

  return (
    <View style={{ width, height }} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {/* Keyed by direction: when the real route arrives after the placeholder and runs the other
          way, a fresh clip avoids keeping the old direction's animated size. */}
      <Animated.View key={shape.axis} style={[styles.clip, CLIP_ANCHOR[shape.axis], horizontal ? { height } : { width }, clip]}>
        <View style={[styles.canvas, CANVAS_ANCHOR[shape.axis], { width, height }]}>
          {glow
            ? shape.segments.map((segment, index) =>
                shape.real || index % 2 === 0 ? <Line key={"g" + index} a={segment.a} b={segment.b} stroke={glowWidth} color={glow} /> : null,
              )
            : null}
          {shape.segments.map((segment, index) =>
            shape.real || index % 2 === 0 ? <Line key={index} a={segment.a} b={segment.b} stroke={stroke} color={lineColor} /> : null,
          )}
        </View>
      </Animated.View>
      {ends ? (
        <>
          <View style={[styles.end, { left: start.x - 6, top: start.y - 6 }]}>
            <View style={[styles.origin, ends === "onInk" && styles.originOnInk]} />
          </View>
          <Animated.View style={[styles.end, { left: end.x - 6, top: end.y - 6 }, animate ? arrive : null]}>
            <View style={[styles.destination, ends === "onInk" && styles.destinationOnInk]} />
          </Animated.View>
        </>
      ) : null}
      {car ? (
        <View style={[styles.car, { left: car.x - 13, top: car.y - 13 }]}>
          <AppIcon name="car" size={13} color={theme.onLime} />
        </View>
      ) : null}
    </View>
  );
}

function Line({ a, b, stroke, color }: { a: Point; b: Point; stroke: number; color: string }) {
  const length = Math.hypot(b.x - a.x, b.y - a.y);
  const angle = Math.atan2(b.y - a.y, b.x - a.x);
  const style: ViewStyle = {
    position: "absolute",
    left: a.x - stroke / 2,
    top: a.y - stroke / 2,
    width: length + stroke,
    height: stroke,
    borderRadius: stroke / 2,
    backgroundColor: color,
    transformOrigin: `${stroke / 2}px ${stroke / 2}px`,
    transform: [{ rotate: angle + "rad" }],
  };
  return <View style={style} />;
}

function buildShape(path: RouteCoordinate[] | undefined, width: number, height: number, pad: number, maxPoints: number): Shape {
  const usable = (path ?? []).filter((point) => Number.isFinite(point.latitude) && Number.isFinite(point.longitude));
  let raw: Point[];
  let real = false;
  if (usable.length >= 2) {
    const meanLat = usable.reduce((sum, point) => sum + point.latitude, 0) / usable.length;
    const squash = Math.cos((meanLat * Math.PI) / 180);
    raw = sample(usable, maxPoints).map((point) => ({ x: point.longitude * squash, y: -point.latitude }));
    real = usable.length > 2;
    if (!real) raw = arc(raw[0], raw[raw.length - 1], 16);
  } else {
    raw = arc({ x: 0, y: 1 }, { x: 3, y: 0 }, 16);
  }
  const xs = raw.map((point) => point.x);
  const ys = raw.map((point) => point.y);
  const minX = Math.min(...xs);
  const minY = Math.min(...ys);
  const spanX = Math.max(...xs) - minX;
  const spanY = Math.max(...ys) - minY;
  if (spanX < 1e-9 && spanY < 1e-9) return buildShape(undefined, width, height, pad, maxPoints);
  const scale = Math.min(spanX > 1e-9 ? (width - pad * 2) / spanX : Infinity, spanY > 1e-9 ? (height - pad * 2) / spanY : Infinity);
  const offsetX = (width - spanX * scale) / 2;
  const offsetY = (height - spanY * scale) / 2;
  const points = raw.map((point) => ({ x: offsetX + (point.x - minX) * scale, y: offsetY + (point.y - minY) * scale }));
  const segments = points.slice(1).map((point, index) => ({ a: points[index], b: point }));
  const lengths = [0];
  for (const segment of segments) lengths.push(lengths[lengths.length - 1] + Math.hypot(segment.b.x - segment.a.x, segment.b.y - segment.a.y));
  const dx = points[points.length - 1].x - points[0].x;
  const dy = points[points.length - 1].y - points[0].y;
  const axis: Axis = Math.abs(dx) >= Math.abs(dy) ? (dx >= 0 ? "x+" : "x-") : dy >= 0 ? "y+" : "y-";
  return { points, segments, axis, real, lengths };
}

/** Evenly thins a path to at most `max` points, always keeping both ends. */
function sample(path: RouteCoordinate[], max: number) {
  if (path.length <= max) return path;
  const step = (path.length - 1) / (max - 1);
  return Array.from({ length: max }, (_, index) => path[Math.round(index * step)]);
}

/** A gentle curve between two points, bowing to one side like a flight path. */
function arc(a: Point, b: Point, steps: number): Point[] {
  const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  const bend = 0.22;
  const control = { x: mid.x - (b.y - a.y) * bend, y: mid.y + (b.x - a.x) * bend };
  return Array.from({ length: steps + 1 }, (_, index) => {
    const t = index / steps;
    const u = 1 - t;
    return { x: u * u * a.x + 2 * u * t * control.x + t * t * b.x, y: u * u * a.y + 2 * u * t * control.y + t * t * b.y };
  });
}

function pointAt(shape: Shape, fraction: number): Point {
  const total = shape.lengths[shape.lengths.length - 1];
  const target = total * fraction;
  for (let index = 1; index < shape.lengths.length; index += 1) {
    if (shape.lengths[index] >= target) {
      const span = shape.lengths[index] - shape.lengths[index - 1] || 1;
      const t = (target - shape.lengths[index - 1]) / span;
      const a = shape.points[index - 1];
      const b = shape.points[index];
      return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
    }
  }
  return shape.points[shape.points.length - 1];
}

const CLIP_ANCHOR: Record<Axis, ViewStyle> = {
  "x+": { left: 0, top: 0 },
  "x-": { right: 0, top: 0 },
  "y+": { left: 0, top: 0 },
  "y-": { left: 0, bottom: 0 },
};
const CANVAS_ANCHOR: Record<Axis, ViewStyle> = {
  "x+": { left: 0, top: 0 },
  "x-": { right: 0, top: 0 },
  "y+": { left: 0, top: 0 },
  "y-": { left: 0, bottom: 0 },
};

const useStyles = themedStyles((C, t) => ({
  clip: { position: "absolute", overflow: "hidden" },
  canvas: { position: "absolute" },
  end: { position: "absolute", width: 12, height: 12, alignItems: "center", justifyContent: "center" },
  origin: { width: 11, height: 11, borderRadius: 6, borderWidth: 3, borderColor: C.text, backgroundColor: C.surface },
  originOnInk: { borderColor: C.lime, backgroundColor: t.dark ? C.surface : C.ink },
  destination: { width: 11, height: 11, borderRadius: 3, backgroundColor: C.text, borderWidth: 3, borderColor: C.lime },
  destinationOnInk: { backgroundColor: C.ink, borderColor: C.onInk },
  car: {
    position: "absolute",
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: C.lime,
    borderWidth: 2,
    borderColor: C.ink,
  },
}));
