import * as Location from "expo-location";
import { useSyncExternalStore } from "react";
import { Linking, Platform } from "react-native";
import { reverseGeocode, type ReverseGeocode } from "./api";

/**
 * Where the person is: the town trip searches start from (`city`), plus the exact suburb and
 * street when they can be found (`place`, `address`), so the app can show "Braamfontein,
 * Johannesburg" while still searching rides from Johannesburg. Shared by every screen through
 * `useCurrentCity`.
 */
export type CityStatus = "idle" | "locating" | "ready" | "denied" | "unavailable";
export type CityState = {
  status: CityStatus;
  city: string | null;
  /** Suburb and town, for example "Braamfontein, Johannesburg". */
  place: string | null;
  /** Street address, when the position is precise enough to have one. */
  address: string | null;
  coords: { latitude: number; longitude: number } | null;
  /** How close the position is, in metres. */
  accuracy: number | null;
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
  ["Phalaborwa", -23.943, 31.1411],
  ["The Oaks", -24.3667, 30.6667],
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

/**
 * Within this distance of a known town's centre, rides are searched from that town (its suburbs and
 * neighbouring towns share its rides). Further out, the town Google names is used.
 */
const METRO_RADIUS_KM = 35;
/** Without an address lookup, the nearest known town counts up to this far away. */
const TOWN_RADIUS_KM = 60;
const FRESH_FOR = 10 * 60_000;
/** A precise (GPS) fix can take a while indoors; after this, settle for a rougher one. */
const PRECISE_TIMEOUT = 12_000;

/** Towns picked from Google suggestions this session, so distances to them work like known towns. */
const pickedTowns = new Map<string, { latitude: number; longitude: number }>();
/** Whether the server can look up addresses (false once it said it has no Google key). */
let serverGeocoder = true;

let state: CityState = {
  status: "idle",
  city: null,
  place: null,
  address: null,
  coords: null,
  accuracy: null,
  canAsk: true,
  updatedAt: 0,
};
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

/** Centre of a known town (aliases and towns picked from suggestions included), or null. */
export function townCoords(name: string) {
  const key = name.trim().toLowerCase();
  const canonical = (ALIASES[key] ?? name).trim().toLowerCase();
  const town = TOWNS.find(([town]) => town.toLowerCase() === canonical);
  return town ? { latitude: town[1], longitude: town[2] } : (pickedTowns.get(key) ?? null);
}

/** Remembers where a place chosen from the suggestions is, so rides can be ranked by distance to it. */
export function rememberTown(name: string, coords: { latitude: number; longitude: number }) {
  const key = name.trim().toLowerCase();
  if (key) pickedTowns.set(key, coords);
}

/** The known town a name stands for (as spelled in the town list), or null. */
function knownTown(name: string | null | undefined) {
  if (!name) return null;
  const key = name.trim().toLowerCase();
  const canonical = (ALIASES[key] ?? name).trim().toLowerCase();
  return TOWNS.find(([town]) => town.toLowerCase() === canonical)?.[0] ?? null;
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

function withTimeout<T>(promise: Promise<T>, ms: number) {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("Timed out")), ms);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error) => {
        clearTimeout(timer);
        reject(error);
      },
    );
  });
}

/**
 * The phone's position. `precise` (the person asked to use where they are) takes a fresh GPS fix;
 * otherwise a recent, close position is reused before asking for a quicker network-based one.
 */
async function readPosition(precise: boolean) {
  if (!precise) {
    try {
      const last = await Location.getLastKnownPositionAsync({ maxAge: 5 * 60_000, requiredAccuracy: 500 });
      if (last) return last;
    } catch {
      // Not every platform keeps a last position; ask for a fresh one instead.
    }
  }
  try {
    const accuracy = precise ? Location.Accuracy.High : Location.Accuracy.Balanced;
    return await withTimeout(Location.getCurrentPositionAsync({ accuracy }), PRECISE_TIMEOUT);
  } catch (error) {
    // No fix in time (indoors, weak signal): a rougher recent position beats none.
    const fallback = await Location.getLastKnownPositionAsync({ maxAge: 30 * 60_000 }).catch(() => null);
    if (fallback) return fallback;
    if (precise) return Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
    throw error;
  }
}

/** Street, suburb and town at a position: Google through the Vaya server, else the phone's own lookup. */
async function describePosition(coords: { latitude: number; longitude: number }): Promise<ReverseGeocode | null> {
  if (serverGeocoder) {
    try {
      const { enabled, location } = await reverseGeocode(coords);
      if (!enabled) serverGeocoder = false;
      else if (location) return location;
    } catch {
      // Offline or the lookup failed; try the phone's geocoder below.
    }
  }
  if (Platform.OS === "web") return null;
  try {
    const [found] = await Location.reverseGeocodeAsync(coords);
    if (!found) return null;
    const street = [found.streetNumber, found.street].filter(Boolean).join(" ");
    return {
      town: found.city ?? found.subregion ?? null,
      suburb: found.district ?? null,
      province: found.region ?? null,
      address: street || null,
    };
  } catch {
    return null;
  }
}

/** The town rides are searched from: a known town when the person is in or near one, else the town found at the position. */
function cityFor(coords: { latitude: number; longitude: number }, found: ReverseGeocode | null) {
  const named = knownTown(found?.town) ?? knownTown(found?.suburb);
  if (named) return named;
  const nearest = nearestTown(coords);
  if (nearest && nearest.km <= METRO_RADIUS_KM) return nearest.name;
  if (found?.town) return found.town;
  if (nearest && nearest.km <= TOWN_RADIUS_KM) return nearest.name;
  return found?.suburb ?? nearest?.name ?? null;
}

/** "Suburb, Town" for showing where the person is. */
function placeLabel(found: ReverseGeocode | null, city: string | null) {
  const town = found?.town ?? city;
  const suburb = found?.suburb;
  if (suburb && town && suburb.toLowerCase() !== town.toLowerCase()) return `${suburb}, ${town}`;
  return town ?? suburb ?? null;
}

/**
 * Finds the person's town and exact place. With `ask`, shows the system permission prompt if it has
 * not been answered yet (use it when the person is planning a trip or taps "Use my location");
 * without it, only works when permission was already given. Results are reused for ten minutes;
 * `force` (the person tapped "Use my current location") takes a fresh, precise fix.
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
      const position = await readPosition(force);
      const coords = { latitude: position.coords.latitude, longitude: position.coords.longitude };
      const found = await describePosition(coords);
      const city = cityFor(coords, found);
      update({
        status: city ? "ready" : "unavailable",
        city,
        place: placeLabel(found, city),
        address: found?.address ?? null,
        coords,
        accuracy: position.coords.accuracy ?? null,
        updatedAt: Date.now(),
      });
    } catch {
      update({ status: state.city ? "ready" : "unavailable" });
    } finally {
      pending = null;
    }
    return state;
  })();
  return pending;
}

/** The exact spot to show beside the town, for example "12 Jan Smuts Ave, Braamfontein", or null. */
export function hereDetail(here: Pick<CityState, "city" | "place" | "address">) {
  if (here.address) {
    // The town is shown next to it already.
    const town = here.city ? ", " + here.city.toLowerCase() : null;
    return town && here.address.toLowerCase().endsWith(town) ? here.address.slice(0, -town.length) : here.address;
  }
  if (here.place && here.place.toLowerCase() !== here.city?.toLowerCase()) return here.place;
  return null;
}

/** After a firm "no", the only way back is the system settings. */
export function openLocationSettings() {
  if (Platform.OS === "web") return;
  Linking.openSettings().catch(() => {});
}
