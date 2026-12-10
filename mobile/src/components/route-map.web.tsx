import { Text, View } from "react-native";
import type { RoutePreview } from "@/lib/api";
import { AppIcon } from "@/components/app-icon";
import { themedStyles, useColors } from "@/hooks/use-design";

// The native map library cannot be imported during Expo Web static rendering.
// Render the server's route geometry locally, without sharing driver locations
// with an additional web map provider. Colours follow the light or dark appearance.
export function RouteMap({ route, from, to, height = 420, edgeToEdge = false, liveLocation }: {
  route: RoutePreview;
  from: string;
  to: string;
  height?: number;
  edgeToEdge?: boolean;
  liveLocation?: { latitude: number; longitude: number; heading?: number | null; isFresh?: boolean } | null;
}) {
  const styles = useStyles();
  const C = useColors();
  const points = [route.origin, ...route.path, route.destination, ...(liveLocation ? [liveLocation] : [])];
  let minLat = Infinity, maxLat = -Infinity, minLon = Infinity, maxLon = -Infinity;
  for (const point of points) {
    minLat = Math.min(minLat, point.latitude);
    maxLat = Math.max(maxLat, point.latitude);
    minLon = Math.min(minLon, point.longitude);
    maxLon = Math.max(maxLon, point.longitude);
  }
  const width = 600, svgHeight = 360, pad = 48;
  const latSpan = Math.max(maxLat - minLat, 0.01);
  const lonSpan = Math.max(maxLon - minLon, 0.01);
  const scale = Math.min((width - pad * 2) / lonSpan, (svgHeight - pad * 2) / latSpan);
  const x = (longitude: number) => width / 2 + (longitude - (minLon + maxLon) / 2) * scale;
  const y = (latitude: number) => svgHeight / 2 - (latitude - (minLat + maxLat) / 2) * scale;
  const path = [route.origin, ...route.path, route.destination]
    .map((point, index) => `${index ? "L" : "M"}${x(point.longitude).toFixed(1)},${y(point.latitude).toFixed(1)}`).join(" ");
  const stale = liveLocation?.isFresh === false;
  const label = { textAnchor: "middle", fill: C.text, stroke: C.field, strokeWidth: 4, paintOrder: "stroke", fontWeight: 700 } as const;
  return <View style={[styles.wrap, { height }, edgeToEdge && { borderRadius: 0 }]}>
    <svg viewBox={`0 0 ${width} ${svgHeight}`} width="100%" height="100%" role="img" aria-label={`Route overview from ${from} to ${to}`}>
      <defs>
        <pattern id="vaya-route-grid" width={30} height={30} patternUnits="userSpaceOnUse">
          <path d="M30 0H0V30" fill="none" stroke={C.border} strokeWidth={1} />
        </pattern>
      </defs>
      {/* Oversized so the letterboxed edges of a wide or tall map are filled too. */}
      <rect x={-width} y={-svgHeight} width={width * 3} height={svgHeight * 3} fill={C.field} />
      <rect x={-width} y={-svgHeight} width={width * 3} height={svgHeight * 3} fill="url(#vaya-route-grid)" />
      <path d={path} fill="none" stroke={C.mark} strokeOpacity={0.22} strokeWidth={18} strokeLinecap="round" strokeLinejoin="round" />
      <path d={path} fill="none" stroke={C.surface} strokeWidth={10} strokeLinecap="round" strokeLinejoin="round" />
      <path d={path} fill="none" stroke={C.mark} strokeWidth={5} strokeLinecap="round" strokeLinejoin="round" />
      <circle cx={x(route.origin.longitude)} cy={y(route.origin.latitude)} r={9} fill={C.surface} stroke={C.mark} strokeWidth={5} />
      <rect x={x(route.destination.longitude) - 11} y={y(route.destination.latitude) - 11} width={22} height={22} rx={7} fill={C.text} stroke={C.surface} strokeWidth={2} />
      <rect x={x(route.destination.longitude) - 4} y={y(route.destination.latitude) - 4} width={8} height={8} rx={2} fill={C.lime} />
      <text x={x(route.origin.longitude)} y={y(route.origin.latitude) - 19} fontSize={14} {...label}>{from}</text>
      <text x={x(route.destination.longitude)} y={y(route.destination.latitude) + 30} fontSize={14} {...label}>{to}</text>
      {liveLocation ? <g>
        <circle cx={x(liveLocation.longitude)} cy={y(liveLocation.latitude)} r={12} fill={stale ? C.inkRaised : C.ink} stroke={stale ? C.placeholder : C.lime} strokeWidth={4} />
        <text x={x(liveLocation.longitude)} y={y(liveLocation.latitude) - 20} fontSize={13} {...label}>Driver{stale ? " · last seen" : ""}</text>
      </g> : null}
    </svg>
    <View style={[styles.badge, edgeToEdge && styles.badgeAboveSheet]}>
      <Text style={styles.title}>Route overview</Text>
      <Text style={styles.copy}>{route.distanceKm.toFixed(0)} km · {Math.floor(route.durationMinutes / 60)} hr {Math.round(route.durationMinutes % 60)} min</Text>
    </View>
  </View>;
}

export function RouteMapFallback({ from, to, message, height = 420, edgeToEdge = false }: {
  from: string; to: string; message?: string; height?: number; edgeToEdge?: boolean;
}) {
  const styles = useStyles();
  const C = useColors();
  return <View style={[styles.wrap, styles.fallback, { height }, edgeToEdge && { borderRadius: 0 }]}>
    <View style={styles.fallbackIcon}>
      <AppIcon name="map" size={20} color={C.primary} />
    </View>
    <Text style={styles.title}>{from} → {to}</Text>
    <Text style={styles.copy}>{message ?? "Map route unavailable"}</Text>
  </View>;
}

const useStyles = themedStyles((C, t) => ({
  wrap: { overflow: "hidden", borderRadius: 20, backgroundColor: C.field },
  fallback: { alignItems: "center", justifyContent: "center", padding: 24, gap: 10 },
  fallbackIcon: { width: 44, height: 44, borderRadius: 22, backgroundColor: C.surface, alignItems: "center", justifyContent: "center" },
  badge: { position: "absolute", left: 12, bottom: 12, backgroundColor: C.surface, borderWidth: 1, borderColor: C.border, borderRadius: 16, padding: 12, boxShadow: t.shadow.card },
  // Edge to edge, a sheet overlaps the bottom of the map by about 26 points.
  badgeAboveSheet: { bottom: 40 },
  title: { color: C.text, fontWeight: "700", fontSize: 14 },
  copy: { color: C.muted, fontSize: 12, marginTop: 4 },
}));
