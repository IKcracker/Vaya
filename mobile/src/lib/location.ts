import * as Location from "expo-location";
import { useSyncExternalStore } from "react";
import { Linking, Platform } from "react-native";

/**
 * Where the person is, as a town Vaya knows, so trip searches can start from it and rides
 * leaving nearby can come first. Shared by every screen through `useCurrentCity`.
 */
export type CityStatus = "idle" | "locating" | "ready" | "denied" | "unavailable";
export type CityState = {
  status: CityStatus;
  city: string | null;
  coords: { latitude: number; longitude: number } | null;
  /** Whether the system prompt can still be shown (false once the person said no for good). */
  canAsk: boolean;
  updatedAt: number;
};

/** Town centres, used to turn a position into the nearest town and to rank rides by distance. */
const TOWNS: [string, number, number][] = [
  ["Johannesburg", -26.2041, 28.0473],
  ["Pretoria", -25.7479, 28.2293],
  ["Cape Town", -33.9249, 18.4241],
  ["Durban", -29.8587, 31.0218],
  ["Gqeberha", -33.9608, 25.6022],
  ["Bloemfontein", -29.0852, 26.1596],
  ["East London", -33.0153, 27.9116],
  ["Polokwane", -23.9045, 29.4689],
  ["Mbombela", -25.4753, 30.9694],
  ["Kimberley", -28.7282, 24.7499],
  ["Pietermaritzburg", -29.6006, 30.3794],
  ["Rustenburg", -25.6676, 27.2421],
  ["George", -33.963, 22.4617],
  ["Mahikeng", -25.856, 25.6403],
  ["Potchefstroom", -26.7145, 27.097],
  ["Klerksdorp", -26.8521, 26.6667],
  ["Welkom", -27.9774, 26.7351],
  ["eMalahleni", -25.8713, 29.2332],
  ["Middelburg", -25.7751, 29.4648],
  ["Upington", -28.4478, 21.2561],
  ["Stellenbosch", -33.9321, 18.8602],
  ["Paarl", -33.7342, 18.9621],
  ["Worcester", -33.6465, 19.4485],
  ["Mossel Bay", -34.1831, 22.146],
  ["Knysna", -34.0363, 23.0471],
  ["Plettenberg Bay", -34.0527, 23.3716],
  ["Oudtshoorn", -33.5907, 22.2014],
  ["Hermanus", -34.4187, 19.2345],
  ["Richards Bay", -28.7807, 32.0383],
  ["Newcastle", -27.7577, 29.9318],
  ["Ladysmith", -28.5539, 29.7784],
  ["Harrismith", -28.2728, 29.1295],
  ["Bethlehem", -28.2308, 28.3071],
  ["Kroonstad", -27.6504, 27.2349],
  ["Vereeniging", -26.6731, 27.9261],
  ["Sasolburg", -26.8136, 27.8169],
  ["Mthatha", -31.5889, 28.7844],
  ["Komani", -31.8976, 26.8753],
  ["Makhanda", -33.3042, 26.5328],
  ["Thohoyandou", -22.9456, 30.485],
  ["Tzaneen", -23.8332, 30.1635],
  ["Mokopane", -24.1944, 29.0097],
  ["Musina", -22.3381, 30.0419],
  ["Bela-Bela", -24.8848, 28.29],
  ["Port Shepstone", -30.7414, 30.455],
  ["Ballito", -29.539, 31.2144],
  ["Jeffreys Bay", -34.0507, 24.9195],
  ["Graaff-Reinet", -32.2522, 24.5308],
  ["Beaufort West", -32.3567, 22.583],
  ["Springbok", -29.6643, 17.8865],
  ["Secunda", -26.5504, 29.1781],
  ["Ermelo", -26.5333, 29.9833],
  ["Hazyview", -25.0444, 31.1292],
  ["White River", -25.3317, 31.0117],
  ["Lephalale", -23.6667, 27.75],
  ["Vryburg", -26.9566, 24.7284],
  ["Brits", -25.6347, 27.7802],
];

/** Other names people use for the same towns. */
const ALIASES: Record<string, string> = {
  "port elizabeth": "Gqeberha",
  nelspruit: "Mbombela",
  witbank: "eMalahleni",
  queenstown: "Komani",
  grahamstown: "Makhanda",
  sandton: "Johannesburg",
  soweto: "Johannesburg",
  midrand: "Johannesburg",
  randburg: "Johannesburg",
  roodepoort: "Johannesburg",
  centurion: "Pretoria",
  tshwane: "Pretoria",
  umhlanga: "Durban",
  ethekwini: "Durban",
};

/** How far a position can be from a town centre and still count as that town. */
const TOWN_RADIUS_KM = 60;
const FRESH_FOR = 10 * 60_000;

let state: CityState = { status: "idle", city: null, coords: null, canAsk: true, updatedAt: 0 };
let pending: Promise<CityState> | null = null;
const listeners = new Set<() => void>();

function update(next: Partial<CityState>) {
  state = { ...state, ...next };
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function snapshot() {
  return state;
}

/** The person's town and how it was found; updates every screen that uses it. */
export function useCurrentCity() {
  return useSyncExternalStore(subscribe, snapshot, snapshot);
}

export function distanceKm(a: { latitude: number; longitude: number }, b: { latitude: number; longitude: number }) {
  const rad = Math.PI / 180;
  const dLat = (b.latitude - a.latitude) * rad;
  const dLng = (b.longitude - a.longitude) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.latitude * rad) * Math.cos(b.latitude * rad) * Math.sin(dLng / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.sqrt(h));
}

/** Centre of a known town (aliases included), or null. */
export function townCoords(name: string) {
  const key = name.trim().toLowerCase();
  const canonical = (ALIASES[key] ?? name).trim().toLowerCase();
  const town = TOWNS.find(([town]) => town.toLowerCase() === canonical);
  return town ? { latitude: town[1], longitude: town[2] } : null;
}

/** Distance from the person to a town, when both are known. */
export function distanceToTown(name: string, from: CityState["coords"]) {
  const town = townCoords(name);
  return town && from ? distanceKm(from, town) : null;
}

function nearestTown(coords: { latitude: number; longitude: number }) {
  let best: { name: string; km: number } | null = null;
  for (const [name, latitude, longitude] of TOWNS) {
    const km = distanceKm(coords, { latitude, longitude });
    if (!best || km < best.km) best = { name, km };
  }
  return best;
}

async function readPosition() {
  try {
    const last = await Location.getLastKnownPositionAsync({ maxAge: 15 * 60_000, requiredAccuracy: 5000 });
    if (last) return last;
  } catch {
    // Not every platform keeps a last position; ask for a fresh one instead.
  }
  return Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
}

async function resolveCity(coords: { latitude: number; longitude: number }) {
  const nearest = nearestTown(coords);
  if (nearest && nearest.km <= TOWN_RADIUS_KM) return nearest.name;
  if (Platform.OS !== "web") {
    try {
      const [address] = await Location.reverseGeocodeAsync(coords);
      const name = address?.city ?? address?.district ?? address?.subregion ?? null;
      if (name) return ALIASES[name.trim().toLowerCase()] ?? name;
    } catch {
      // Fall back to the nearest known town below.
    }
  }
  return nearest?.name ?? null;
}

/**
 * Finds the person's town. With `ask`, shows the system permission prompt if it has not been
 * answered yet (use it when the person is planning a trip or taps "Use my location"); without
 * it, only works when permission was already given. Results are reused for ten minutes.
 */
export function locateCity({ ask = false, force = false }: { ask?: boolean; force?: boolean } = {}): Promise<CityState> {
  if (pending) return pending;
  if (!force && state.status === "ready" && Date.now() - state.updatedAt < FRESH_FOR) return Promise.resolve(state);
  pending = (async () => {
    try {
      let permission = await Location.getForegroundPermissionsAsync();
      if (permission.status !== "granted") {
        if (!ask || !permission.canAskAgain) {
          update({ status: permission.status === "denied" ? "denied" : state.status === "ready" ? "ready" : "idle", canAsk: permission.canAskAgain });
          return state;
        }
        permission = await Location.requestForegroundPermissionsAsync();
        if (permission.status !== "granted") {
          update({ status: "denied", canAsk: permission.canAskAgain });
          return state;
        }
      }
      update({ status: "locating", canAsk: true });
      const position = await readPosition();
      const coords = { latitude: position.coords.latitude, longitude: position.coords.longitude };
      const city = await resolveCity(coords);
      update({ status: city ? "ready" : "unavailable", city, coords, updatedAt: Date.now() });
    } catch {
      update({ status: state.city ? "ready" : "unavailable" });
    } finally {
      pending = null;
    }
    return state;
  })();
  return pending;
}

/** After a firm "no", the only way back is the system settings. */
export function openLocationSettings() {
  if (Platform.OS === "web") return;
  Linking.openSettings().catch(() => {});
}
