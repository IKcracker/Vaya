import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

import { API_URL, normalizeConnectionError } from '@/lib/api';
import { readSession, writeSession } from './session-storage';

const SESSION_KEY = 'vaya.passenger.session';
let storageOperation: Promise<void> = Promise.resolve();
const expiryListeners = new Set<(token: string) => void>();
export function subscribeToSessionExpiry(listener: (token: string) => void) {
  expiryListeners.add(listener);
  return () => { expiryListeners.delete(listener); };
}


export type AuthUser = {
  id?: string;
  name?: string;
  email?: string;
};

export type PassengerAccount = {
  id: string;
  name: string;
  email: string;
  phone: string;
  city: string;
  status: string;
  tripsCount?: number;
  joinedAt?: string;
  profileImageUrl?: string;
};

export type PassengerPayment = {
  reference: string;
  bookingId: string;
  amountCents: number;
  amount: string;
  method: string;
  status: string;
  route: string;
  createdAt: string;
};

export type PassengerTrip = {
  id: string;
  route: string;
  tripId: string;
  driver: string;
  driverProfileImageUrl?: string;
  departureAt: string;
  seats: number;
  amountCents: number;
  amount: string;
  bookingStatus: string;
  paymentStatus: string;
  tripStatus: string;
  createdAt: string;
  paymentMethod?: BookingPaymentMethod;
  checkedInAt?: string | null;
  /** Taxi seats: pay by (online) or be checked in by (cash) this time, or the seat is released. */
  holdExpiresAt?: string | null;
  /** Why a seat ended without travelling: "Expired", "No-show", "Passenger" or "Marshal". */
  closedReason?: string | null;
  /** Set when the seat was moved to the next taxi because the first one left early. */
  movedAt?: string | null;
  /** Where to board, for a seat on a rank taxi; absent or null for a private ride. */
  rank?: {
    name: string;
    address: string;
    association: string;
    registration: string;
    departedAt: string | null;
    /** Only set when the rank confirmed the taxi arrived. */
    arrivedAt?: string | null;
  } | null;
};

/** "Online" is paid in the app before travel; "Cash" is paid to the marshal at the rank. */
export type BookingPaymentMethod = 'Online' | 'Cash';

export type MobilePrivacyPreferences = {
  profileVisible: boolean;
  sharePhone: boolean;
  locationSharing: boolean;
};

export type MobileNotification = {
  id: string;
  kind: string;
  title: string;
  text: string;
  createdAt: string;
};

export type MobileMessageThread = {
  id: string;
  participant: {
    name: string;
    email: string;
  };
  tripId: string;
  route: string;
  lastMessage: string;
  lastAt: string;
  unread: boolean;
};

export type MobileMessage = {
  id: string;
  body: string;
  senderEmail: string;
  sentAt: string;
};

export type DriverEarnings = {
  totalCents: number;
  total: string;
  thisMonthCents: number;
  thisMonth: string;
  chart: {
    label: string;
    amountCents: number;
  }[];
  payouts: {
    reference: string;
    route: string;
    amountCents: number;
    amount: string;
    status: string;
    createdAt: string;
  }[];
};

async function writeStoredSession(value: string | null) {
  if (Platform.OS === 'web') {
    if (typeof localStorage === 'undefined') return;
    if (value) localStorage.setItem(SESSION_KEY, value);
    else localStorage.removeItem(SESSION_KEY);
    return;
  }

  await writeSession(SecureStore, value);
}

export function storeSession(value: string | null) {
  const next = storageOperation.then(() => writeStoredSession(value));
  storageOperation = next.catch(() => {});
  return next;
}

export async function readStoredSession() {
  if (Platform.OS === 'web') {
    if (typeof localStorage === 'undefined') return null;
    return localStorage.getItem(SESSION_KEY);
  }

  return readSession(SecureStore);
}

async function request<T>(
  path: string,
  init?: RequestInit,
  session?: string | null
): Promise<T> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15_000);
  try {
    const response = await fetch(`${API_URL}${path}`, {
      ...init,
      signal: controller.signal,
      headers: {
        Accept: 'application/json',
        ...(init?.body ? { 'Content-Type': 'application/json' } : {}),
        ...(session ? { 'x-vaya-session': session } : {}),
        ...init?.headers,
      },
    });

    const payload = await response.json().catch(() => null);

    if (!response.ok) {
      if (response.status === 401 && session) {
        for (const listener of expiryListeners) listener(session);
      }
      const error = new Error(
        payload?.error ?? (response.status === 404
          ? 'This server does not provide the mobile API. Check EXPO_PUBLIC_API_URL and deploy the latest backend.'
          : `Request failed (${response.status})`)
      );
      (error as Error & { status?: number }).status = response.status;
      throw error;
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

export function isExpiredSession(error: unknown) {
  return error instanceof Error && (error as Error & { status?: number }).status === 401;
}

export async function passengerSignIn(email: string, password: string) {
  const response = await request<{
    user: AuthUser;
    passenger: PassengerAccount;
    session: string;
  }>('/api/mobile/auth/sign-in', {
    method: 'POST',
    body: JSON.stringify({ email: email.trim().toLowerCase(), password }),
  });

  if (!response.session || !response.user?.email) {
    throw new Error('Sign-in did not return a valid session. Please try again.');
  }
  return response;
}

export async function passengerSignUp(input: {
  name: string;
  email: string;
  password: string;
  city: string;
}) {
  const response = await request<{
    user: AuthUser;
    passenger: PassengerAccount;
    session: string | null;
    message?: string;
  }>('/api/mobile/auth/sign-up', {
    method: 'POST',
    body: JSON.stringify(input),
  });

  if (!response.session) {
    if (!response.user?.email) throw new Error('The server returned an invalid account. Please try again.');
    return { ...response, session: null, message: response.message ?? 'Account created. Check your email to verify your account, then sign in.' };
  }
  if (!response.user?.email) throw new Error('The server returned an invalid account. Please try again.');
  return response;
}

export async function fetchPassengerSession(session: string) {
  const response = await request<{
    authenticated: true;
    user: AuthUser;
    passenger: PassengerAccount | null;
  }>('/api/mobile/auth/session', undefined, session);
  if (!response.authenticated || !response.user?.email) throw new Error('The server returned an invalid session. Please try again.');
  return response;
}

export async function fetchPassengerProfile(session: string) {
  return request<{
    user: AuthUser;
    passenger: PassengerAccount | null;
  }>('/api/mobile/me', undefined, session);
}

export async function updatePassengerProfile(
  session: string,
  input: { name: string; phone: string; city: string }
) {
  return request<{
    user: AuthUser;
    passenger: PassengerAccount;
  }>(
    '/api/mobile/me',
    {
      method: 'PATCH',
      body: JSON.stringify(input),
    },
    session
  );
}

export async function uploadPassengerProfileImage(
  session: string,
  input: { contentType: string; fileData: string }
) {
  return request<{ profileImageUrl: string }>(
    '/api/mobile/me/photo',
    {
      method: 'PUT',
      body: JSON.stringify(input),
    },
    session
  );
}

export async function removePassengerProfileImage(session: string) {
  return request<{ removed: true }>(
    '/api/mobile/me/photo',
    { method: 'DELETE' },
    session
  );
}

export async function fetchPassengerPayments(session: string) {
  return request<{ payments: PassengerPayment[] }>(
    '/api/mobile/me/payments',
    undefined,
    session
  );
}

export async function submitPassengerSafetyReport(
  session: string,
  input: { subject: string; note: string; tripId?: string | null }
) {
  return request<{
    safetyCase: {
      id: string;
      subject: string;
      status: string;
      priority: string;
      trip: string;
      createdAt: string;
    };
  }>(
    '/api/mobile/me/safety',
    {
      method: 'POST',
      body: JSON.stringify(input),
    },
    session
  );
}

export async function fetchPassengerTrips(session: string) {
  return request<{ trips: PassengerTrip[] }>(
    '/api/mobile/me/trips',
    undefined,
    session
  );
}


export async function fetchMobilePrivacyPreferences(session: string) {
  return request<{ preferences: MobilePrivacyPreferences }>(
    '/api/mobile/me/privacy',
    undefined,
    session
  );
}

export async function updateMobilePrivacyPreferences(
  session: string,
  input: Partial<MobilePrivacyPreferences>
) {
  return request<{ preferences: MobilePrivacyPreferences }>(
    '/api/mobile/me/privacy',
    {
      method: 'PATCH',
      body: JSON.stringify(input),
    },
    session
  );
}

export async function fetchMobileNotifications(session: string) {
  return request<{ notifications: MobileNotification[] }>(
    '/api/mobile/me/notifications',
    undefined,
    session
  );
}

export async function fetchMobileMessageThreads(session: string) {
  return request<{ threads: MobileMessageThread[] }>(
    '/api/mobile/me/messages',
    undefined,
    session
  );
}

export async function fetchMobileConversation(
  session: string,
  recipientEmail: string
) {
  const params = new URLSearchParams({ recipient: recipientEmail });
  return request<{
    conversation: {
      participant: {
        email: string;
        name: string;
        tripId: string;
        route: string;
      };
      messages: MobileMessage[];
    };
  }>(
    `/api/mobile/me/messages?${params.toString()}`,
    undefined,
    session
  );
}

export async function sendMobileMessage(
  session: string,
  input: { recipientEmail: string; body: string }
) {
  return request<{ message: MobileMessage }>(
    '/api/mobile/me/messages',
    {
      method: 'POST',
      body: JSON.stringify(input),
    },
    session
  );
}

export async function fetchDriverEarnings(session: string) {
  return request<{ earnings: DriverEarnings }>(
    '/api/mobile/driver/earnings',
    undefined,
    session
  );
}

export async function createAuthenticatedBooking(
  session: string,
  input: {
    tripId: string;
    seats: number;
    expectedFareCents?: number;
    /** Rank taxis only: the town on the way where the passenger gets off. */
    dropOff?: string;
  }
) {
  return request<{
    booking: {
      id: string;
      status: string;
      paymentStatus: string;
      paymentMethod?: BookingPaymentMethod;
      seats: number;
      amount: string;
      /** Taxi seats: pay by (online) or be checked in by (cash) this time. */
      holdExpiresAt?: string;
      trip: {
        id: string;
        route: string;
        departureAt: string;
      };
    };
  }>(
    '/api/mobile/bookings',
    {
      method: 'POST',
      body: JSON.stringify(input),
    },
    session
  );
}

export async function passengerSignOut(session: string | null) {
  await storeSession(null);
  if (session) {
    try {
      await request(
        '/api/mobile/auth/sign-out',
        { method: 'POST' },
        session
      );
    } catch {
      // Local session removal still signs the device out.
    }
  }

}


export type PassengerBookingDetail = {
  id: string;
  databaseId: string;
  status: string;
  paymentStatus: string;
  amountCents: number;
  amount: string;
  seats: number;
  paymentMethod?: BookingPaymentMethod;
  bookingFeeCents?: number;
  bookingFee?: string;
  /** The fare without the online booking fee. */
  fare?: string;
  checkedInAt?: string | null;
  /** Taxi seats: pay by (online) or be checked in by (cash) this time, or the seat is released. */
  holdExpiresAt?: string | null;
  /** Why a seat ended without travelling: "Expired", "No-show", "Passenger" or "Marshal". */
  closedReason?: string | null;
  /** Set when the seat was moved to the next taxi because the first one left early. */
  movedAt?: string | null;
  rank?: {
    name: string;
    address: string;
    association: string;
    coordinate: { latitude: number; longitude: number } | null;
    dropOff: string;
    /** The route's last town, and the town on the way where this passenger gets off (null: the last town). */
    to?: string;
    dropOffStop?: string | null;
    registration: string;
    driver: string;
    departedAt: string | null;
    /** Only set when the rank confirmed the taxi arrived. */
    arrivedAt?: string | null;
  } | null;
  passenger: PassengerAccount;
  trip: {
    id: string;
    route: string;
    departureAt: string;
    status: string;
  };
  payments: {
    reference: string;
    amountCents: number;
    amount: string;
    method: string;
    status: string;
    createdAt: string;
  }[];
};

export async function fetchPassengerBooking(
  session: string,
  bookingId: string
) {
  return request<{ booking: PassengerBookingDetail }>(
    `/api/mobile/bookings/${encodeURIComponent(bookingId)}`,
    undefined,
    session
  );
}

export async function cancelPassengerBooking(session: string, bookingId: string) {
  return request<{ booking: { id: string; status: string } }>(
    `/api/mobile/bookings/${encodeURIComponent(bookingId)}`,
    { method: 'DELETE' }, session
  );
}

export type DriverTripPassenger = {
  id: string;
  name: string;
  email: string;
  seats: number;
  status: string;
  paymentStatus: string;
};

export async function fetchDriverTripPassengers(session: string, tripId: string) {
  return request<{ bookings: DriverTripPassenger[] }>(
    `/api/mobile/driver/trips/${encodeURIComponent(tripId)}`, undefined, session
  );
}

export async function initializePassengerPayment(
  session: string,
  bookingId: string
) {
  return request<{
    payment: {
      reference: string;
      amount: string;
      amountCents: number;
      /** Backend page that forwards the passenger to PayFast's hosted checkout. */
      checkoutUrl: string;
      provider: 'PayFast';
      status: string;
    };
  }>(
    '/api/mobile/payments/initialize',
    {
      method: 'POST',
      body: JSON.stringify({ bookingId }),
    },
    session
  );
}

export async function verifyPassengerPayment(
  session: string,
  reference: string
) {
  const params = new URLSearchParams({ reference });

  return request<{
    payment: {
      reference: string;
      /** Pending until PayFast's notification arrives, then Settled or Failed. */
      status: string;
      bookingId: string;
      bookingPaid: boolean;
    };
  }>(
    `/api/mobile/payments/verify?${params.toString()}`,
    undefined,
    session
  );
}


export type DriverDocumentKind =
  | 'identity'
  | 'drivers_license'
  | 'vehicle_registration'
  | 'roadworthy'
  | 'insurance';

export type DriverVerificationDocument = {
  id: string;
  vehicleId?: string | null;
  kind: DriverDocumentKind;
  label: string;
  required: boolean;
  fileName: string;
  contentType: string;
  sizeBytes: number;
  status: string;
  reviewNote: string;
  uploadedAt: string;
  reviewedAt: string | null;
  updatedAt: string;
};

export type DriverVerification = {
  documents: DriverVerificationDocument[];
  requiredCount: number;
  uploadedRequiredCount: number;
  approvedRequiredCount: number;
  missingKinds: DriverDocumentKind[];
  needsAttentionKinds: DriverDocumentKind[];
  readyToApprove: boolean;
};

export type MobileDriverVehicle = {
  id: string;
  make: string;
  model: string;
  year: number;
  registration: string;
  color: string;
  status: string;
  checks: string;
  isPrimary: boolean;
  label: string;
  verification?: DriverVerification;
};

export type MobileDriver = {
  id: string;
  initials?: string;
  name: string;
  email: string;
  phone?: string;
  location: string;
  vehicle?: string;
  vehicleMake?: string;
  vehicleModel?: string;
  vehicleYear?: number;
  vehicleRegistration?: string;
  vehicleColor?: string;
  checks: string;
  status: string;
  submittedAt?: string;
  verification?: DriverVerification;
  vehicles?: MobileDriverVehicle[];
  profileImageUrl?: string;
  stats?: {
    totalTrips: number;
    completedTrips: number;
    memberSince: string;
    yearsDriving: number;
    ratingAverage: number | null;
    ratingCount: number;
  };
  reviews?: {
    rating: number;
    comment: string;
    createdAt: string;
  }[];
};


export type PassengerTripExperience = {
  bookingId: string;
  bookingStatus: string;
  paymentStatus: string;
  seats: number;
  amountCents: number;
  amount: string;
  tripId: string;
  tripStatus: string;
  route: string;
  from: string;
  to: string;
  departureAt: string;
  liveLocation: {
    latitude: number;
    longitude: number;
    accuracyMeters: number | null;
    heading: number | null;
    speedMps: number | null;
    recordedAt: string;
    isFresh: boolean;
  } | null;
  driver: {
    id: string;
    name: string;
    email: string;
    phone?: string;
    verified: boolean;
    profileImageUrl: string;
  };
  vehicle: {
    label: string;
    registration: string;
    color: string;
  };
  review: {
    rating: number | null;
    comment: string;
    createdAt: string;
  } | null;
};

export type MobileDriverTrip = {
  id: string;
  route: string;
  from: string;
  to: string;
  departureAt: string;
  seatCapacity: number;
  seatsBooked: number;
  availableSeats: number;
  fareCents: number;
  fare: string;
  status: string;
  vehicleId?: string;
  vehicle?: string;
  vehicleRegistration?: string;
  vehicleColor?: string;
};


export async function fetchPassengerTripExperience(
  session: string,
  tripId: string
) {
  return request<{ trip: PassengerTripExperience }>(
    `/api/mobile/me/trips/${encodeURIComponent(tripId)}/experience`,
    undefined,
    session
  );
}

export async function submitDriverReview(
  session: string,
  tripId: string,
  input: { rating: number; comment: string }
) {
  return request<{
    review: {
      rating: number;
      comment: string;
      createdAt: string;
    };
  }>(
    `/api/mobile/me/trips/${encodeURIComponent(tripId)}/experience`,
    {
      method: 'POST',
      body: JSON.stringify(input),
    },
    session
  );
}

export async function submitSupportRequest(
  session: string,
  input: { subject: string; message: string }
) {
  return request<{
    supportRequest: {
      reference: string;
      status: string;
      subject: string;
    };
  }>(
    '/api/mobile/me/support',
    {
      method: 'POST',
      body: JSON.stringify(input),
    },
    session
  );
}

export async function fetchMobileDriver(session: string) {
  return request<{
    driver: MobileDriver | null;
    trips: MobileDriverTrip[];
  }>('/api/mobile/driver', undefined, session);
}

export async function submitDriverApplication(
  session: string,
  input: {
    name: string;
    phone?: string;
    location: string;
    vehicleMake: string;
    vehicleModel: string;
    vehicleYear: number;
    vehicleRegistration: string;
    vehicleColor: string;
  }
) {
  return request<{ driver: MobileDriver }>(
    '/api/mobile/driver',
    {
      method: 'POST',
      body: JSON.stringify(input),
    },
    session
  );
}

export async function updateDriverVehicle(
  session: string,
  vehicleId: string,
  input: {
    vehicleMake: string;
    vehicleModel: string;
    vehicleYear: number;
    vehicleRegistration: string;
    vehicleColor: string;
  }
) {
  return request<{ driver: MobileDriver }>(
    '/api/mobile/driver',
    {
      method: 'PATCH',
      body: JSON.stringify({ vehicleId, ...input }),
    },
    session
  );
}

export async function uploadDriverDocument(
  session: string,
  input: {
    kind: DriverDocumentKind;
    vehicleId?: string | null;
    fileName: string;
    contentType: string;
    fileData: string;
  }
) {
  return request<{
    document: DriverVerificationDocument;
    verification: DriverVerification & { checks: string; status: string };
  }>(
    '/api/mobile/driver/documents',
    {
      method: 'POST',
      body: JSON.stringify(input),
    },
    session
  );
}

export async function publishDriverTrip(
  session: string,
  input: {
    vehicleId: string;
    from: string;
    to: string;
    departureAt: string;
    seats: number;
    fare: number;
  }
) {
  return request<{ trip: MobileDriverTrip }>(
    '/api/mobile/driver/trips',
    {
      method: 'POST',
      body: JSON.stringify(input),
    },
    session
  );
}

export async function createDriverVehicle(
  session: string,
  input: {
    vehicleMake: string;
    vehicleModel: string;
    vehicleYear: number;
    vehicleRegistration: string;
    vehicleColor: string;
  }
) {
  return request<{ vehicle: MobileDriverVehicle }>(
    '/api/mobile/driver/vehicles',
    {
      method: 'POST',
      body: JSON.stringify(input),
    },
    session
  );
}

export async function updateDriverVehicleById(
  session: string,
  vehicleId: string,
  input: {
    vehicleMake: string;
    vehicleModel: string;
    vehicleYear: number;
    vehicleRegistration: string;
    vehicleColor: string;
  }
) {
  return request<{ vehicle: MobileDriverVehicle }>(
    `/api/mobile/driver/vehicles/${encodeURIComponent(vehicleId)}`,
    {
      method: 'PATCH',
      body: JSON.stringify(input),
    },
    session
  );
}

export async function setPrimaryDriverVehicle(
  session: string,
  vehicleId: string
) {
  return request<{ vehicle: MobileDriverVehicle }>(
    `/api/mobile/driver/vehicles/${encodeURIComponent(vehicleId)}`,
    {
      method: 'PATCH',
      body: JSON.stringify({ action: 'set_primary' }),
    },
    session
  );
}

export async function removeDriverVehicle(
  session: string,
  vehicleId: string
) {
  return request<{ removed: true }>(
    `/api/mobile/driver/vehicles/${encodeURIComponent(vehicleId)}`,
    { method: 'DELETE' },
    session
  );
}


export async function updateDriverLiveLocation(
  session: string,
  tripId: string,
  input: {
    latitude: number;
    longitude: number;
    accuracyMeters: number | null;
    heading: number | null;
    speedMps: number | null;
    recordedAt: string;
  }
) {
  return request<{
    location: {
      latitude: number;
      longitude: number;
      accuracyMeters: number | null;
      heading: number | null;
      speedMps: number | null;
      recordedAt: string;
    };
  }>(
    `/api/mobile/driver/trips/${encodeURIComponent(tripId)}/location`,
    {
      method: 'POST',
      body: JSON.stringify(input),
    },
    session
  );
}

export async function stopDriverLiveLocation(
  session: string,
  tripId: string
) {
  return request<{ stopped: true }>(
    `/api/mobile/driver/trips/${encodeURIComponent(tripId)}/location`,
    { method: 'DELETE' },
    session
  );
}


export async function updateDriverTripStatus(
  session: string,
  tripId: string,
  status: 'Scheduled' | 'On schedule' | 'Boarding' | 'Completed' | 'Cancelled'
) {
  return request<{ trip: { id: string; status: string } }>(
    `/api/mobile/driver/trips/${encodeURIComponent(tripId)}`,
    {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    },
    session
  );
}


export async function updateDriverTripDetails(
  session: string,
  tripId: string,
  input: {
    from: string;
    to: string;
    departureAt: string;
    seats: number;
    fare: number;
  }
) {
  return request<{ trip: MobileDriverTrip }>(
    `/api/mobile/driver/trips/${encodeURIComponent(tripId)}`,
    {
      method: 'PATCH',
      body: JSON.stringify({
        action: 'update_details',
        ...input,
      }),
    },
    session
  );
}

export async function requestPasswordReset(email:string){return request<{message:string}>('/api/mobile/auth/forgot-password',{method:'POST',body:JSON.stringify({email:email.trim().toLowerCase()})});}


// --- Rank marshals: the people who load taxis at a rank.

export type MarshalLoad = {
  id: string;
  loadNumber: number;
  slotAt: string;
  departureAt: string;
  departedAt: string | null;
  /** Only set when a marshal confirmed the arrival. */
  arrivedAt?: string | null;
  status: string;
  seatCapacity: number;
  seatsBooked: number;
  walkUpSeats: number;
  /** Checked in or walked up, so physically in the taxi. */
  seatsOnBoard: number;
  paidOnlineSeats: number;
  cashSeats: number;
  unpaidSeats: number;
  cashCollectedCents: number;
  onlineFareCents: number;
  fareCents: number;
  registration: string;
  driverName: string;
};

export type MarshalRoute = {
  id: string;
  from: string;
  to: string;
  rank: string;
  fareCents: number;
  fare: string;
  seatCapacity: number;
  /** False when the route is paused: its taxis are served, but no new one can be opened. */
  open?: boolean;
  /** Taxis the rank has published for the day, and how many are in use. */
  supply?: { limit: number; used: number; closed: boolean };
  loads: MarshalLoad[];
  totals: {
    taxisDeparted: number;
    passengers: number;
    cashCollectedCents: number;
    onlineFareCents: number;
  };
};

export type MarshalProfile = { name: string; role: string; association: string };

export type MarshalDashboard = {
  /** Null when this account does not work at a rank. */
  marshal: MarshalProfile | null;
  date: string | null;
  routes: MarshalRoute[];
};

export type MarshalPassenger = {
  id: string;
  name: string;
  phone: string;
  seats: number;
  paymentMethod: BookingPaymentMethod;
  paid: boolean;
  dueCents: number;
  due: string;
  status: string;
  checkedInAt: string | null;
  /** When this passenger must be checked in by, and whether that time has passed. */
  dueAt?: string;
  late?: boolean;
  /** Moved here from a taxi that left early. */
  moved?: boolean;
  /** The town on the way where this passenger gets off; null for the last town. */
  dropOff?: string | null;
};

export type MarshalLoadDetail = {
  load: MarshalLoad;
  /** What sending the taxi off now would do to the seats that are not checked in. */
  leaving?: { movingSeats: number; releasedSeats: number; missedSeats: number };
  route: { id: string; from: string; to: string; rank: string; fare: string };
  passengers: MarshalPassenger[];
};

export type MarshalAction =
  | { type: 'assign'; registration: string; driverName: string }
  | { type: 'estimate'; minutes: number }
  | { type: 'boarding' }
  | { type: 'walk-up'; seats: number }
  | { type: 'check-in'; bookingId: string }
  | { type: 'undo-check-in'; bookingId: string }
  | { type: 'release'; bookingId: string }
  | { type: 'depart' }
  | { type: 'arrive' }
  | { type: 'cancel' };

export async function fetchMarshalDashboard(session: string, date?: string) {
  return request<MarshalDashboard>(
    '/api/mobile/marshal' + (date ? '?date=' + encodeURIComponent(date) : ''),
    undefined,
    session
  );
}

/** Whether this account works at a rank. A light check for showing the marshal entry. */
export async function fetchMarshalProfile(session: string) {
  return request<{ marshal: MarshalProfile | null }>(
    '/api/mobile/marshal?summary=1',
    undefined,
    session
  );
}

/** Starts a taxi loading now on a route, or returns the one that is already open and empty. */
export async function openMarshalLoad(session: string, routeId: string) {
  return request<{ load: { id: string; created: boolean } }>(
    '/api/mobile/marshal',
    { method: 'POST', body: JSON.stringify({ routeId }) },
    session
  );
}

export async function fetchMarshalLoad(session: string, loadId: string) {
  return request<MarshalLoadDetail>(
    '/api/mobile/marshal/loads/' + encodeURIComponent(loadId),
    undefined,
    session
  );
}

export async function sendMarshalAction(session: string, loadId: string, action: MarshalAction) {
  return request<MarshalLoadDetail>(
    '/api/mobile/marshal/loads/' + encodeURIComponent(loadId),
    { method: 'POST', body: JSON.stringify(action) },
    session
  );
}
