import { useRef, useState, useEffect, useCallback } from "react";
import Constants from "expo-constants";
import { isRunningInExpoGo } from "expo";
import { SymbolView } from "expo-symbols";
import MapView, { Marker, Polyline, PROVIDER_GOOGLE, type MapStyleElement } from "react-native-maps";
import { Platform, Text, View, Pressable } from "react-native";

import type { RoutePreview } from "@/lib/api";

import { AppIcon } from "@/components/app-icon";
import { Themes } from "@/constants/design";
import { themedStyles, useDesign } from "@/hooks/use-design";

/**
 * Google's map on both platforms. Android always uses Google; the iPhone uses it only when the
 * build has an iOS Google Maps key (see app.config.js), otherwise Apple Maps. Expo Go on iPhone
 * doesn't include Google Maps, so it stays on Apple Maps there.
 */
const GOOGLE_ON_IOS =
  Constants.expoConfig?.extra?.googleMapsOnIos === true && !isRunningInExpoGo();
const PROVIDER = Platform.OS === "ios" && !GOOGLE_ON_IOS ? undefined : PROVIDER_GOOGLE;

/** Google's default look (Android, and iOS with the Google provider). */
const LIGHT_MAP_STYLE: MapStyleElement[] = [];

const D = Themes.dark.color;
/**
 * A night map for the dark appearance, built from the dark palette. Google Maps only:
 * Apple Maps follows `userInterfaceStyle` instead.
 */
const DARK_MAP_STYLE: MapStyleElement[] = [
  { elementType: "geometry", stylers: [{ color: D.surface }] },
  { elementType: "labels.icon", stylers: [{ visibility: "off" }] },
  { elementType: "labels.text.fill", stylers: [{ color: D.muted }] },
  { elementType: "labels.text.stroke", stylers: [{ color: D.background }] },
  { featureType: "administrative", elementType: "geometry.stroke", stylers: [{ color: D.inkLine }] },
  { featureType: "administrative.locality", elementType: "labels.text.fill", stylers: [{ color: D.onInkMuted }] },
  { featureType: "landscape.natural", elementType: "geometry", stylers: [{ color: "#141513" }] },
  { featureType: "poi", stylers: [{ visibility: "off" }] },
  { featureType: "road", elementType: "geometry", stylers: [{ color: D.field }] },
  { featureType: "road", elementType: "geometry.stroke", stylers: [{ color: D.background }] },
  { featureType: "road", elementType: "labels.text.fill", stylers: [{ color: D.placeholder }] },
  { featureType: "road.highway", elementType: "geometry", stylers: [{ color: D.inkRaised }] },
  { featureType: "road.highway", elementType: "geometry.stroke", stylers: [{ color: D.background }] },
  { featureType: "transit", stylers: [{ visibility: "off" }] },
  { featureType: "water", elementType: "geometry", stylers: [{ color: "#0B1014" }] },
  { featureType: "water", elementType: "labels.text.fill", stylers: [{ color: "#4F5A63" }] },
];

function regionForRoute(route: RoutePreview) {
  const latitudes = route.path.map((point) => point.latitude);
  const longitudes = route.path.map((point) => point.longitude);
  const minLatitude = Math.min(
    route.origin.latitude,
    route.destination.latitude,
    ...latitudes,
  );
  const maxLatitude = Math.max(
    route.origin.latitude,
    route.destination.latitude,
    ...latitudes,
  );
  const minLongitude = Math.min(
    route.origin.longitude,
    route.destination.longitude,
    ...longitudes,
  );
  const maxLongitude = Math.max(
    route.origin.longitude,
    route.destination.longitude,
    ...longitudes,
  );

  const latitudeDelta = Math.max((maxLatitude - minLatitude) * 1.35, 0.08);
  const longitudeDelta = Math.max((maxLongitude - minLongitude) * 1.35, 0.08);

  return {
    latitude: (minLatitude + maxLatitude) / 2,
    longitude: (minLongitude + maxLongitude) / 2,
    latitudeDelta,
    longitudeDelta,
  };
}

export function RouteMap({
  route,
  from,
  to,
  height = 420,
  edgeToEdge = false,
  liveLocation,
}: {
  route: RoutePreview;
  from: string;
  to: string;
  height?: number;
  edgeToEdge?: boolean;
  liveLocation?: {
    latitude: number;
    longitude: number;
    heading?: number | null;
    isFresh?: boolean;
  } | null;
}) {
  const styles = useStyles();
  const { dark, color: C } = useDesign();
  const region = regionForRoute(route);
  const map = useRef<MapView>(null);
  const [ready, setReady] = useState(false);
  // Live traffic (green, orange and red roads) from Google or Apple. On by default; the button hides it.
  const [traffic, setTraffic] = useState(true);
  const fitRoute = useCallback(() => {
    map.current?.fitToCoordinates(
      [route.origin, ...route.path, route.destination],
      {
        edgePadding: {
          top: Math.min(edgeToEdge ? 90 : 32, height * 0.2),
          right: 40,
          bottom: Math.min(edgeToEdge ? 48 : 100, height * 0.2),
          left: 40,
        },
        animated: true,
      },
    );
  }, [route, height, edgeToEdge]);
  useEffect(() => {
    if (ready) fitRoute();
  }, [ready, fitRoute]);
  const stale = liveLocation?.isFresh === false;

  return (
    <View style={[styles.wrap, { height }, edgeToEdge && { borderRadius: 0 }]}>
      <MapView
        ref={map}
        provider={PROVIDER}
        showsTraffic={traffic}
        onMapReady={() => setReady(true)}
        loadingEnabled
        loadingIndicatorColor={C.primary}
        loadingBackgroundColor={C.field}
        userInterfaceStyle={dark ? "dark" : "light"}
        customMapStyle={dark ? DARK_MAP_STYLE : LIGHT_MAP_STYLE}
        key={`${route.origin.latitude}-${route.origin.longitude}-${route.destination.latitude}-${route.destination.longitude}`}
        style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }}
        initialRegion={region}
        toolbarEnabled={false}
        pitchEnabled={false}
        rotateEnabled={false}
      >
        <Polyline
          coordinates={route.path}
          strokeColor={C.surface}
          strokeWidth={10}
          lineJoin="round"
          lineCap="round"
        />
        <Polyline
          coordinates={route.path}
          strokeColor={C.mark}
          strokeWidth={5}
          lineJoin="round"
          lineCap="round"
        />
        <Marker
          coordinate={route.origin}
          title={from}
          description="Pickup"
          anchor={{ x: 0.5, y: 0.5 }}
        >
          <View style={styles.originMarker} />
        </Marker>
        <Marker
          coordinate={route.destination}
          title={to}
          description="Destination"
          anchor={{ x: 0.5, y: 0.5 }}
        >
          <View style={styles.destinationMarker}>
            <View style={styles.destinationCore} />
          </View>
        </Marker>
        {liveLocation ? (
          <Marker
            coordinate={{
              latitude: liveLocation.latitude,
              longitude: liveLocation.longitude,
            }}
            title={stale ? "Driver location" : "Driver live location"}
            description={stale ? "Last known position" : "Updating live"}
          >
            <View style={[styles.driverMarker, stale && styles.driverMarkerStale]}>
              <SymbolView
                name={{
                  ios: "car.fill",
                  android: "directions_car",
                  web: "directions_car",
                }}
                tintColor={stale ? C.onInkMuted : C.lime}
                size={19}
              />
            </View>
          </Marker>
        ) : null}
      </MapView>

      <View style={[styles.controls, { top: edgeToEdge ? 84 : 12 }]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Show entire route"
          onPress={fitRoute}
          style={({ pressed }) => [styles.control, pressed && styles.pressed]}
        >
          <SymbolView
            name={{
              ios: "arrow.up.left.and.arrow.down.right",
              android: "zoom_out_map",
              web: "zoom_out_map",
            }}
            tintColor={C.text}
            size={20}
          />
        </Pressable>
        <Pressable
          accessibilityRole="switch"
          accessibilityLabel="Live traffic"
          accessibilityState={{ checked: traffic }}
          onPress={() => setTraffic((on) => !on)}
          style={({ pressed }) => [styles.control, traffic && styles.controlOn, pressed && styles.pressed]}
        >
          <SymbolView
            name={{
              ios: "car.2.fill",
              android: "traffic",
              web: "traffic",
            }}
            tintColor={traffic ? C.onLime : C.text}
            size={20}
          />
        </Pressable>
        {liveLocation ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Centre map on driver"
            onPress={() =>
              map.current?.animateToRegion(
                {
                  latitude: liveLocation.latitude,
                  longitude: liveLocation.longitude,
                  latitudeDelta: 0.015,
                  longitudeDelta: 0.015,
                },
                350,
              )
            }
            style={({ pressed }) => [styles.control, pressed && styles.pressed]}
          >
            <SymbolView
              name={{
                ios: "location.fill",
                android: "my_location",
                web: "my_location",
              }}
              tintColor={C.primary}
              size={20}
            />
          </Pressable>
        ) : null}
      </View>
      {!edgeToEdge ? (
        <View style={styles.routeBadge}>
          <Text style={styles.routeText} numberOfLines={1}>
            {from} → {to}
          </Text>
          <Text style={styles.meta}>
            {route.distanceKm.toFixed(route.distanceKm < 10 ? 1 : 0)} km ·{" "}
            {formatDuration(route.durationMinutes)}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

export function RouteMapFallback({
  from,
  to,
  message,
  height = 420,
  edgeToEdge = false,
}: {
  from: string;
  to: string;
  message?: string;
  height?: number;
  edgeToEdge?: boolean;
}) {
  const styles = useStyles();
  const { color: C } = useDesign();
  return (
    <View
      style={[styles.fallback, { height }, edgeToEdge && { borderRadius: 0 }]}
    >
      <View style={styles.fallbackIcon}>
        <AppIcon name="map" size={20} color={C.primary} />
      </View>
      <Text style={styles.fallbackRoute}>
        {from} → {to}
      </Text>
      <Text style={styles.fallbackText}>
        {message ?? "Map route unavailable"}
      </Text>
    </View>
  );
}

function formatDuration(minutes: number) {
  const hours = Math.floor(minutes / 60);
  const remaining = minutes % 60;
  if (hours <= 0) return `${remaining} min`;
  if (remaining === 0) return `${hours} hr`;
  return `${hours} hr ${remaining} min`;
}

const useStyles = themedStyles((C, t) => ({
  pressed: { opacity: 0.75 },
  controls: { position: "absolute", right: 20, gap: 10 },
  control: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: C.surface,
    borderWidth: 1,
    borderColor: C.border,
    alignItems: "center",
    justifyContent: "center",
    boxShadow: t.shadow.float,
  },
  controlOn: { backgroundColor: C.lime, borderColor: C.lime },
  wrap: { overflow: "hidden", borderRadius: 20, backgroundColor: C.field },
  routeBadge: {
    position: "absolute",
    left: 10,
    right: 10,
    bottom: 10,
    borderRadius: 16,
    backgroundColor: C.surface,
    borderWidth: 1,
    borderColor: C.border,
    paddingHorizontal: 14,
    paddingVertical: 10,
    boxShadow: t.shadow.card,
  },
  routeText: { color: C.text, fontSize: 14, fontWeight: "700" },
  meta: { color: C.muted, fontSize: 12, marginTop: 2 },
  originMarker: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 5,
    borderColor: C.mark,
    backgroundColor: C.surface,
  },
  destinationMarker: {
    width: 24,
    height: 24,
    borderRadius: 8,
    backgroundColor: C.text,
    borderWidth: 2,
    borderColor: C.surface,
    alignItems: "center",
    justifyContent: "center",
  },
  destinationCore: { width: 8, height: 8, borderRadius: 3, backgroundColor: C.lime },
  driverMarker: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: C.ink,
    borderWidth: 3,
    borderColor: C.lime,
    alignItems: "center",
    justifyContent: "center",
  },
  driverMarkerStale: { borderColor: C.placeholder, backgroundColor: C.inkRaised },
  fallback: {
    borderRadius: 20,
    backgroundColor: C.field,
    alignItems: "center",
    justifyContent: "center",
    padding: 14,
  },
  fallbackIcon: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: C.surface,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 10,
  },
  fallbackRoute: { color: C.text, fontSize: 18, fontWeight: "800", textAlign: "center", letterSpacing: -0.3 },
  fallbackText: { color: C.muted, fontSize: 14, marginTop: 4, textAlign: "center" },
}));
