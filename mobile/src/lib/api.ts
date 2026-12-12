import Constants from 'expo-constants';
import * as Device from 'expo-device';
import { Platform } from 'react-native';

export type PublicTrip = {
  id: string;
  databaseId: string;
  from: string;
  to: string;
  driver: {
    name: string;
    verified: boolean;
    location: string;
    profileImageUrl: string;
    vehicle: string;
  };
  departureAt: string;
  seatCapacity: number;
  seatsBooked: number;
  availableSeats: number;
  fareCents: number;
  fare: string;
  status: string;
  /** Set when this is a seat on a taxi from a rank; absent or null for a private ride. */
  rank?: RankDeparture | null;
};

/** A taxi loading at a rank: it leaves when full, so `departureAt` on the trip is an estimate. */
export type RankDeparture = {
  routeId: string;
  association: string;
  name: string;
  city: string;
  address: string;
  coordinate: { latitude: number; longitude: number } | null;
  dropOff: string;
  /** Towns the taxi passes where passengers can get off, in order, with the fare to each. */
  stops?: RouteStop[];
  /** Set when the search was for a town on the way: where the passenger gets off and what it costs. */
  stop?: RouteStop | null;
  /** Which taxi of the time slot this is; null until the first seat is booked. */
  loadNumber: number | null;
  slotAt: string;
  bookingFeeCents: number;
  bookingFee: string;
  durationMinutes: number;
  /** The taxi is at the rank taking passengers now. */
  loading: boolean;
  taxi: { registration: string; driver: string } | null;
  departedAt: string | null;
  /** If booked now: minutes to pay online before the seat is released. */
  payWithinMinutes?: number;
  /** If reserved now to pay cash: be checked in at the rank by this time. Null once the taxi has left. */
  cashCheckInBy?: string | null;
  /** The most seats one cash reservation can hold. */
  cashMaxSeats?: number;
};


/** A town a taxi passes where passengers can get off, with the fare per seat to it. */
export type RouteStop = { name: string; fareCents: number; fare: string };

/** A taxi rank passengers can travel from, with where its taxis go. */
export type TaxiRank = {
  id: string;
  name: string;
  city: string;
  address: string;
  association: string;
  coordinate: { latitude: number; longitude: number } | null;
  routes: TaxiRankRoute[];
};

/** One route from a rank: the last town, the towns on the way, the fare and the rank's hours. */
export type TaxiRankRoute = {
  id: string;
  from: string;
  to: string;
  dropOff: string;
  stops: RouteStop[];
  fareCents: number;
  fare: string;
  firstDeparture: string;
  lastDeparture: string;
  durationMinutes: number;
  /** Seats on this route can be booked in the app. */
  bookable: boolean;
};

/** The stop of a taxi with this name, or null for its last town or an unknown name. */
export function findStop(rank: RankDeparture | null | undefined, name: string | null | undefined) {
  const wanted = name?.trim().toLowerCase();
  if (!rank?.stops || !wanted) return null;
  return rank.stops.find((stop) => stop.name.trim().toLowerCase() === wanted) ?? null;
}

export type RouteCoordinate = {
  latitude: number;
  longitude: number;
};

export type RoutePreview = {
  origin: RouteCoordinate;
  destination: RouteCoordinate;
  path: RouteCoordinate[];
  distanceKm: number;
  durationMinutes: number;
  routing: 'osrm' | 'estimate';
};

export type PublicBooking = {
  id: string;
  status: string;
  paymentStatus: string;
  seats: number;
  amountCents: number;
  amount: string;
  trip: {
    id: string;
    route: string;
    departureAt: string;
  };
  passenger: {
    id: string;
    name: string;
    email: string;
  };
};

const LOOPBACK_HOSTS = new Set(['localhost', '127.0.0.1', '::1']);

function extractHost(value?: string | null) {
  if (!value) return null;

  try {
    const parsed = new URL(
      value.includes('://') ? value : `http://${value}`
    );
    return parsed.hostname || null;
  } catch {
    return null;
  }
}

function expoDevelopmentHost() {
  return (
    extractHost(Constants.expoConfig?.hostUri) ||
    extractHost(Constants.linkingUri)
  );
}

function configuredApiUrl() {
  const configured = process.env.EXPO_PUBLIC_API_URL?.trim();
  const developmentHost = expoDevelopmentHost();

  if (configured) {
    try {
      const url = new URL(configured);

      if (
        Platform.OS !== 'web' &&
        Device.isDevice &&
        developmentHost &&
        LOOPBACK_HOSTS.has(url.hostname)
      ) {
        url.hostname = developmentHost;
        return url.toString();
      }
    } catch {
      return configured;
    }

    return configured;
  }

  if (Platform.OS !== 'web' && Device.isDevice && developmentHost) {
    return `http://${developmentHost}:3000`;
  }

  if (Platform.OS === 'android') {
    return 'http://10.0.2.2:3000';
  }

  return 'http://localhost:3000';
}

export const API_URL = configuredApiUrl().replace(/\/$/, '');

export function normalizeConnectionError(error: unknown) {
  if (
    error instanceof Error &&
    (error.name === 'AbortError' ||
      /could not connect|network request failed|fetch failed|failed to fetch|network error/i.test(
        error.message
      ))
  ) {
    return new Error(
      'Vaya can’t connect right now. Check your internet connection and try again.'
    );
  }

  return error instanceof Error ? error : new Error('Something went wrong.');
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12_000);
  // A caller's own signal (for example a search that was typed over) cancels the request too.
  init?.signal?.addEventListener('abort', () => controller.abort(), { once: true });
  if (init?.signal?.aborted) controller.abort();

  try {
    const response = await fetch(`${API_URL}${path}`, {
      ...init,
      headers: {
        Accept: 'application/json',
        ...(init?.body ? { 'Content-Type': 'application/json' } : {}),
        ...init?.headers,
      },
      signal: controller.signal,
    });

    const payload = await response.json().catch(() => null);

    if (!response.ok) {
      throw new Error(payload?.error ?? (response.status === 404
        ? 'This server is missing a required Vaya API. Deploy the latest backend or check EXPO_PUBLIC_API_URL in mobile/.env.'
        : `Request failed (${response.status})`));
    }

    if (!payload || typeof payload !== 'object') {
      throw new Error('The server returned an invalid response. Please try again.');
    }

    return payload as T;
  } catch (error) {
    throw normalizeConnectionError(error);
  } finally {
    clearTimeout(timeout);
  }
}

export async function searchTrips(input: {
  from: string;
  to: string;
  date?: string;
  passengers: number;
  /** Only taxis leaving from this rank. */
  rank?: string;
}) {
  const params = new URLSearchParams({
    from: input.from,
    to: input.to,
    passengers: String(input.passengers),
  });

  if (input.date) {
    params.set('date', input.date);
  }
  if (input.rank) {
    params.set('rank', input.rank);
  }

  return request<{ trips: PublicTrip[] }>(
    `/api/public/trips?${params.toString()}`
  );
}

/** Every taxi rank passengers can travel from, with its routes and the towns they pass. */
export async function getRanks() {
  return request<{ ranks: TaxiRank[] }>('/api/public/ranks');
}


export async function getRoutePreview(from: string, to: string) {
  const params = new URLSearchParams({ from, to });
  return request<{ route: RoutePreview | null; error?: string }>(
    `/api/public/route-preview?${params.toString()}`
  );
}

export type PlaceSuggestion = {
  id: string;
  /** The place itself, for example "Polokwane". */
  title: string;
  /** Where it is, for example "Limpopo". May be empty. */
  subtitle: string;
  kind: 'town' | 'suburb' | 'place';
};

export type PlaceDetails = {
  id: string;
  location: RouteCoordinate;
  town: string | null;
  province: string | null;
  address: string | null;
};

export type ReverseGeocode = {
  town: string | null;
  suburb: string | null;
  province: string | null;
  address: string | null;
};

/** Google place suggestions for what someone typed. `enabled: false` means the server has no Google key. */
export async function getPlaceSuggestions(
  input: { query: string; session: string; near?: RouteCoordinate | null },
  signal?: AbortSignal
) {
  const params = new URLSearchParams({ q: input.query, session: input.session });
  if (input.near) {
    params.set('lat', input.near.latitude.toFixed(3));
    params.set('lng', input.near.longitude.toFixed(3));
  }
  return request<{ enabled: boolean; suggestions: PlaceSuggestion[] }>(
    `/api/public/places?${params.toString()}`,
    { signal }
  );
}

export async function getPlaceDetails(id: string, session: string) {
  const params = new URLSearchParams({ id, session });
  return request<{ enabled: boolean; place: PlaceDetails | null }>(
    `/api/public/places/details?${params.toString()}`
  );
}

export async function reverseGeocode(position: RouteCoordinate) {
  const params = new URLSearchParams({
    lat: position.latitude.toFixed(5),
    lng: position.longitude.toFixed(5),
  });
  return request<{ enabled: boolean; location: ReverseGeocode | null }>(
    `/api/public/places/reverse?${params.toString()}`
  );
}

export async function getTrip(id: string) {
  return request<{ trip: PublicTrip }>(
    `/api/public/trips/${encodeURIComponent(id)}`
  );
}

export async function createBooking(input: {
  tripId: string;
  seats: number;
  passenger: {
    name: string;
    email: string;
    city: string;
  };
}) {
  return request<{ booking: PublicBooking }>('/api/public/bookings', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}
