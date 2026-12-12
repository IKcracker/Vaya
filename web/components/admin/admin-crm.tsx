"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  BadgeCheck,
  Bell,
  Bus,
  Check,
  ChevronDown,
  ChevronRight,
  CircleCheck,
  CreditCard,
  Download,
  LayoutDashboard,
  Menu,
  MoreHorizontal,
  Plus,
  RefreshCw,
  RotateCcw,
  Route,
  Search,
  ShieldAlert,
  UserCheck,
  Users,
  WalletCards,
  X,
} from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { AdminSignOutButton } from "@/components/admin/admin-sign-out-button";
import { RanksView } from "@/components/admin/ranks-view";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Separator } from "@/components/ui/separator";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

type ModuleKey =
  | "overview"
  | "drivers"
  | "trips"
  | "bookings"
  | "passengers"
  | "payments"
  | "safety"
  | "ranks";

const modules: Array<{
  key: ModuleKey;
  label: string;
  icon: typeof LayoutDashboard;
  count?: number;
}> = [
  { key: "overview", label: "Overview", icon: LayoutDashboard },
  { key: "drivers", label: "Driver verification", icon: BadgeCheck, count: 12 },
  { key: "trips", label: "Trips", icon: Route },
  { key: "ranks", label: "Taxi ranks", icon: Bus },
  { key: "bookings", label: "Bookings", icon: WalletCards },
  { key: "passengers", label: "Passengers", icon: Users },
  { key: "payments", label: "Payments", icon: CreditCard },
  { key: "safety", label: "Safety & disputes", icon: ShieldAlert, count: 3 },
];

const stats = [
  {
    label: "Pending driver reviews",
    value: "12",
    note: "5 ready for approval",
    change: "Needs action",
    tone: "warning" as const,
    icon: UserCheck,
  },
  {
    label: "Trips today",
    value: "43",
    note: "Across 7 provinces",
    change: "38 on schedule",
    tone: "success" as const,
    icon: Route,
  },
  {
    label: "Booked seats",
    value: "118",
    note: "76% average occupancy",
    change: "+14 today",
    tone: "default" as const,
    icon: Users,
  },
  {
    label: "Open safety cases",
    value: "3",
    note: "1 high priority",
    change: "Review now",
    tone: "destructive" as const,
    icon: ShieldAlert,
  },
];

const drivers = [
  {
    id: "preview-driver-1",
    initials: "TM",
    name: "Thabo Mokoena",
    location: "Polokwane, Limpopo",
    vehicle: "Toyota Corolla · 2022",
    checks: "Licence + vehicle",
    submitted: "18 min ago",
    status: "Review",
  },
  {
    id: "preview-driver-2",
    initials: "LN",
    name: "Lerato Ndlovu",
    location: "Midrand, Gauteng",
    vehicle: "VW Polo · 2021",
    checks: "Vehicle disc missing",
    submitted: "42 min ago",
    status: "Needs info",
  },
  {
    id: "preview-driver-3",
    initials: "RM",
    name: "Rendani Mulaudzi",
    location: "Thohoyandou, Limpopo",
    vehicle: "Ford Everest · 2023",
    checks: "All checks complete",
    submitted: "1 hr ago",
    status: "Ready",
  },
  {
    id: "preview-driver-4",
    initials: "SK",
    name: "Sibusiso Khumalo",
    location: "Durban, KwaZulu-Natal",
    vehicle: "Toyota Quest · 2020",
    checks: "Identity review",
    submitted: "2 hrs ago",
    status: "Review",
  },
];

const trips = [
  {
    id: "VY-1048",
    route: "Johannesburg → Durban",
    driver: "Lebo Mokoena",
    departure: "06:30",
    date: "09 Oct",
    occupancy: "3 / 4",
    fare: "R280",
    status: "On schedule",
  },
  {
    id: "VY-1051",
    route: "Cape Town → Gqeberha",
    driver: "Anele Dlamini",
    departure: "07:00",
    date: "09 Oct",
    occupancy: "4 / 4",
    fare: "R320",
    status: "Full",
  },
  {
    id: "VY-1053",
    route: "Polokwane → Pretoria",
    driver: "Rendani Mulaudzi",
    departure: "08:30",
    date: "09 Oct",
    occupancy: "2 / 4",
    fare: "R180",
    status: "On schedule",
  },
  {
    id: "VY-1055",
    route: "Mbombela → Pretoria",
    driver: "Karabo Maseko",
    departure: "09:15",
    date: "09 Oct",
    occupancy: "1 / 3",
    fare: "R190",
    status: "Boarding",
  },
];

const bookings = [
  {
    id: "BK-20491",
    passenger: "Thato Maseko",
    trip: "Johannesburg → Durban",
    seat: "1 seat",
    amount: "R280",
    payment: "Paid",
    status: "Confirmed",
  },
  {
    id: "BK-20492",
    passenger: "Nokuthula Dube",
    trip: "Cape Town → Gqeberha",
    seat: "2 seats",
    amount: "R640",
    payment: "Paid",
    status: "Confirmed",
  },
  {
    id: "BK-20493",
    passenger: "Kagiso Seabi",
    trip: "Polokwane → Pretoria",
    seat: "1 seat",
    amount: "R180",
    payment: "Pending",
    status: "Awaiting payment",
  },
  {
    id: "BK-20494",
    passenger: "Mpho Baloyi",
    trip: "Mbombela → Pretoria",
    seat: "1 seat",
    amount: "R190",
    payment: "Paid",
    status: "Confirmed",
  },
];

const passengers = [
  {
    id: "preview-passenger-1",
    name: "Thato Maseko",
    contact: "thato.maseko@example.com",
    city: "Johannesburg",
    trips: "11",
    joined: "Aug 2026",
    status: "Active",
  },
  {
    id: "preview-passenger-2",
    name: "Nokuthula Dube",
    contact: "nokuthula@example.com",
    city: "Cape Town",
    trips: "7",
    joined: "Sep 2026",
    status: "Active",
  },
  {
    id: "preview-passenger-3",
    name: "Kagiso Seabi",
    contact: "kagiso@example.com",
    city: "Polokwane",
    trips: "4",
    joined: "Sep 2026",
    status: "Active",
  },
  {
    id: "preview-passenger-4",
    name: "Mpho Baloyi",
    contact: "mpho@example.com",
    city: "Mbombela",
    trips: "2",
    joined: "Oct 2026",
    status: "Review",
  },
];

const payments = [
  {
    ref: "PAY-88431",
    booking: "BK-20491",
    customer: "Thato Maseko",
    amount: "R280.00",
    method: "Card",
    date: "09 Oct · 05:48",
    status: "Settled",
  },
  {
    ref: "PAY-88432",
    booking: "BK-20492",
    customer: "Nokuthula Dube",
    amount: "R640.00",
    method: "Instant EFT",
    date: "09 Oct · 06:02",
    status: "Settled",
  },
  {
    ref: "PAY-88433",
    booking: "BK-20493",
    customer: "Kagiso Seabi",
    amount: "R180.00",
    method: "Card",
    date: "09 Oct · 06:21",
    status: "Pending",
  },
  {
    ref: "PAY-88434",
    booking: "BK-20494",
    customer: "Mpho Baloyi",
    amount: "R190.00",
    method: "Card",
    date: "09 Oct · 06:35",
    status: "Settled",
  },
];

const initialActivity = [
  { id: "A-1", title: "Driver application submitted", detail: "Sibusiso Khumalo · Durban", time: "2 hrs ago" },
  { id: "A-2", title: "Payment settled", detail: "PAY-88432 · R640.00", time: "3 hrs ago" },
  { id: "A-3", title: "Safety case opened", detail: "SAFE-031 · High priority", time: "4 hrs ago" },
];

const safetyCases = [
  {
    id: "SAFE-031",
    databaseId: "preview-safety-1",
    subject: "Passenger reported unsafe driving",
    trip: "VY-1041 · Pretoria → Polokwane",
    priority: "High",
    owner: "Unassigned",
    created: "22 min ago",
    status: "Open",
  },
  {
    id: "SAFE-030",
    databaseId: "preview-safety-2",
    subject: "Dispute about pickup location",
    trip: "VY-1039 · Johannesburg → Durban",
    priority: "Medium",
    owner: "P. Molefe",
    created: "1 hr ago",
    status: "Investigating",
  },
  {
    id: "SAFE-029",
    subject: "Refund requested after cancellation",
    trip: "VY-1036 · Cape Town → Worcester",
    priority: "Low",
    owner: "T. Jacobs",
    created: "3 hrs ago",
    status: "Waiting",
  },
];

// Badge colour for a status/priority label (Volt mapping: done → success, waiting → warning,
// failed/urgent → destructive, live/scheduled/active → lime-soft, full → ink, rest → neutral).
function statusVariant(value: string) {
  const lower = value.toLowerCase();
  const has = (...words: string[]) => words.some((word) => lower.includes(word));
  if (has("reject", "cancel", "refund", "suspend", "fail", "declin", "unpaid", "high", "open")) {
    return "destructive" as const;
  }
  if (has("pending", "waiting", "awaiting", "boarding", "review", "needs", "medium")) {
    return "warning" as const;
  }
  if (has("approved", "settled", "completed", "confirmed", "paid", "ready", "resolved")) {
    return "success" as const;
  }
  if (has("full")) {
    return "ink" as const;
  }
  if (has("active", "schedule", "live", "investigat")) {
    return "default" as const;
  }
  return "secondary" as const;
}

function initialsOf(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

function Avatar({ initials, className = "" }: { initials: string; className?: string }) {
  return (
    <div
      aria-hidden
      className={`grid size-9 shrink-0 place-items-center rounded-full bg-lime-soft text-[11px] font-extrabold tracking-[-.02em] text-olive-dark ${className}`}>
      {initials}
    </div>
  );
}

// "Johannesburg → Durban" drawn as the app's mini route: lime dot, dashed line, ink dot.
function RouteLabel({ route }: { route: string }) {
  const parts = route.split("→").map((part) => part.trim());
  if (parts.length !== 2 || !parts[0] || !parts[1]) return <>{route}</>;
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
      <span aria-hidden className="size-2 shrink-0 rounded-full bg-lime inset-ring-1 inset-ring-mark" />
      {parts[0]}
      <span aria-hidden className="mx-0.5 h-[1.5px] w-4 shrink-0 bg-[repeating-linear-gradient(90deg,var(--color-mark)_0_3px,transparent_3px_6px)]" />
      <span className="sr-only">→</span>
      <span aria-hidden className="size-2 shrink-0 rounded-full bg-ink" />
      {parts[1]}
    </span>
  );
}

// "VY-1041 · Pretoria → Polokwane" → the mini route with the trip id underneath.
function CaseTrip({ trip }: { trip: string }) {
  const [id, ...rest] = trip.split(" · ");
  if (!rest.length) return <RouteLabel route={trip} />;
  return (
    <>
      <RouteLabel route={rest.join(" · ")} />
      <div className="mt-1 pl-3.5 text-xs font-semibold text-faint tabular">{id}</div>
    </>
  );
}

// "3 / 4" → the count plus a small lime progress bar.
function OccupancyMeter({ value }: { value: string }) {
  const match = value.match(/(\d+)\s*\/\s*(\d+)/);
  const booked = match ? Number(match[1]) : 0;
  const seats = match ? Number(match[2]) : 0;
  const percent = seats ? Math.min(100, Math.round((booked / seats) * 100)) : 0;
  return (
    <div className="flex items-center gap-2.5">
      <span className="min-w-9 font-bold text-body tabular">{value}</span>
      {match ? (
        <span aria-hidden className="h-2 w-16 overflow-hidden rounded-full bg-field">
          <span
            className="block h-full rounded-full bg-lime inset-ring-1 inset-ring-mark"
            style={{ width: `${Math.max(percent, booked ? 12 : 0)}%` }}
          />
        </span>
      ) : null}
    </div>
  );
}

const linkClass =
  "font-bold text-body underline-offset-4 transition-colors duration-200 hover:text-olive hover:underline";

function TableActions({ onClick, label = "View record" }: { onClick: () => void; label?: string }) {
  return (
    <Button type="button" variant="outline" size="icon-sm" aria-label={label} onClick={onClick}>
      <MoreHorizontal />
    </Button>
  );
}

function EmptyState({ label }: { label: string }) {
  return (
    <div className="flex min-h-[240px] flex-col items-center justify-center px-6 text-center">
      <div className="grid size-12 place-items-center rounded-2xl bg-field text-faint">
        <Search className="size-5" />
      </div>
      <p className="mt-4 text-sm font-extrabold text-body">No {label} found</p>
      <p className="mt-1 text-xs text-muted">Try another search term or clear your filters.</p>
    </div>
  );
}

// Field-filled pill track; the selected segment is a white pill with a soft shadow.
function SegmentedControl({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: string[];
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <div className="-mx-5 overflow-x-auto px-5 py-0.5 [scrollbar-width:none] lg:mx-0 lg:px-0">
      <div role="group" aria-label={label} className="inline-flex gap-0.5 rounded-full bg-field p-1">
        {options.map((option) => {
          const selected = option === value;
          return (
            <button
              key={option}
              type="button"
              aria-pressed={selected}
              onClick={() => onChange(option)}
              className={`h-8 shrink-0 whitespace-nowrap rounded-full px-3.5 transition-[background-color,color,box-shadow] duration-200 ${selected ? "bg-surface text-body shadow-[0_1px_3px_rgba(11,11,12,.12),0_0_0_1px_rgba(11,11,12,.04)]" : "text-muted hover:text-body"}`}>
              <span className={`text-[12.5px] leading-none ${selected ? "font-extrabold" : "font-bold"}`}>{option}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function AdminCrm() {
  const [active, setActive] = useState<ModuleKey>("overview");
  const [mobileOpen, setMobileOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [driverRecords, setDriverRecords] = useState(drivers);
  const [tripRecords, setTripRecords] = useState(trips);
  const [passengerRecords, setPassengerRecords] = useState(passengers);
  const [bookingRecords, setBookingRecords] = useState(bookings);
  const [paymentRecords, setPaymentRecords] = useState(payments);
  const [safetyRecords, setSafetyRecords] = useState(safetyCases);
  const [backendMode, setBackendMode] = useState<"loading" | "live" | "preview">("loading");
  const [backendError, setBackendError] = useState<string | null>(null);
  const [selectedDriver, setSelectedDriver] = useState<(typeof drivers)[number] | null>(null);
  const [driverDialogOpen, setDriverDialogOpen] = useState(false);
  const [createTripOpen, setCreateTripOpen] = useState(false);
  const [addPassengerOpen, setAddPassengerOpen] = useState(false);
  const [createSafetyOpen, setCreateSafetyOpen] = useState(false);
  const [activityLog, setActivityLog] = useState(initialActivity);

  const current = modules.find((item) => item.key === active) ?? modules[0];

  const normalizedQuery = query.trim().toLowerCase();

  const filteredDrivers = useMemo(
    () =>
      driverRecords.filter((driver) =>
        [driver.name, driver.location, driver.vehicle, driver.status]
          .join(" ")
          .toLowerCase()
          .includes(normalizedQuery)
      ),
    [normalizedQuery, driverRecords]
  );

  const filteredTrips = useMemo(
    () =>
      tripRecords.filter((trip) =>
        [trip.id, trip.route, trip.driver, trip.status]
          .join(" ")
          .toLowerCase()
          .includes(normalizedQuery)
      ),
    [normalizedQuery, tripRecords]
  );

  const filteredBookings = useMemo(
    () =>
      bookingRecords.filter((booking) =>
        [booking.id, booking.passenger, booking.trip, booking.status]
          .join(" ")
          .toLowerCase()
          .includes(normalizedQuery)
      ),
    [normalizedQuery, bookingRecords]
  );

  const filteredPassengers = useMemo(
    () =>
      passengerRecords.filter((passenger) =>
        [passenger.name, passenger.contact, passenger.city, passenger.status]
          .join(" ")
          .toLowerCase()
          .includes(normalizedQuery)
      ),
    [normalizedQuery, passengerRecords]
  );

  const filteredPayments = useMemo(
    () =>
      paymentRecords.filter((payment) =>
        [payment.ref, payment.booking, payment.customer, payment.status]
          .join(" ")
          .toLowerCase()
          .includes(normalizedQuery)
      ),
    [normalizedQuery, paymentRecords]
  );

  const filteredSafety = useMemo(
    () =>
      safetyRecords.filter((item) =>
        [item.id, item.subject, item.trip, item.priority, item.status]
          .join(" ")
          .toLowerCase()
          .includes(normalizedQuery)
      ),
    [normalizedQuery, safetyRecords]
  );

  const setModule = (key: ModuleKey) => {
    setActive(key);
    setMobileOpen(false);
    setQuery("");
  };


  const refreshDashboard = useCallback(async () => {
    try {
      const response = await fetch("/api/admin/dashboard", { cache: "no-store" });
      const payload = await response.json();

      if (!response.ok || payload?.configured === false) {
        setBackendMode("preview");
        setBackendError(
          payload?.error ??
            "Neon is not configured for this deployment. Using preview data."
        );
        return;
      }

      setDriverRecords(payload.drivers);
      setTripRecords(payload.trips);
      setBookingRecords(payload.bookings);
      setPassengerRecords(payload.passengers);
      setPaymentRecords(payload.payments);
      setSafetyRecords(payload.safetyCases);
      setActivityLog(payload.activity);
      setBackendMode("live");
      setBackendError(null);
    } catch {
      setBackendMode("preview");
      setBackendError("Unable to reach the backend. Using preview data.");
    }
  }, []);

  useEffect(() => {
    const task = window.setTimeout(() => {
      void refreshDashboard();
    }, 0);

    return () => window.clearTimeout(task);
  }, [refreshDashboard]);

  const addActivity = (title: string, detail: string) => {
    setActivityLog((items) => [
      { id: `A-${Date.now()}`, title, detail, time: "Just now" },
      ...items,
    ].slice(0, 6));
  };

  const openDriverReview = (driver: (typeof drivers)[number]) => {
    setSelectedDriver(driver);
    setDriverDialogOpen(true);
  };

  const updateDriverStatus = async (status: string) => {
    if (!selectedDriver) return;

    if (backendMode === "live") {
      const response = await fetch(`/api/admin/drivers/${selectedDriver.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });

      if (!response.ok) {
        const payload = await response.json().catch(() => null);
        setBackendError(payload?.error ?? "Unable to update driver");
        return;
      }

      setDriverDialogOpen(false);
      await refreshDashboard();
      return;
    }

    setDriverRecords((rows) =>
      rows.map((driver) =>
        driver.id === selectedDriver.id ? { ...driver, status } : driver
      )
    );
    addActivity(`Driver ${status.toLowerCase()}`, selectedDriver.name);
    setDriverDialogOpen(false);
  };

  const createTrip = async (formData: FormData) => {
    const from = String(formData.get("from") || "").trim();
    const to = String(formData.get("to") || "").trim();
    const driver = String(formData.get("driver") || "").trim();
    const date = String(formData.get("date") || "").trim();
    const departure = String(formData.get("departure") || "").trim();
    const seats = String(formData.get("seats") || "4").trim();
    const fare = String(formData.get("fare") || "").trim();

    if (!from || !to || !driver || !date || !departure || !fare) return;

    if (backendMode === "live") {
      const response = await fetch("/api/admin/trips", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          from,
          to,
          driver,
          date,
          departure,
          seats: Number(seats),
          fare: Number(fare.replace(/^R/i, "")),
        }),
      });

      if (!response.ok) {
        const payload = await response.json().catch(() => null);
        setBackendError(payload?.error ?? "Unable to create trip");
        return;
      }

      setCreateTripOpen(false);
      await refreshDashboard();
      return;
    }

    const trip = {
      id: `VY-${1100 + tripRecords.length + 1}`,
      route: `${from} → ${to}`,
      driver,
      departure,
      date,
      occupancy: `0 / ${seats}`,
      fare: fare.startsWith("R") ? fare : `R${fare}`,
      status: "Scheduled",
    };

    setTripRecords((rows) => [trip, ...rows]);
    addActivity("Trip created", `${trip.id} · ${trip.route}`);
    setCreateTripOpen(false);
  };

  const addPassenger = async (formData: FormData) => {
    const name = String(formData.get("name") || "").trim();
    const contact = String(formData.get("contact") || "").trim();
    const city = String(formData.get("city") || "").trim();

    if (!name || !contact || !city) return;

    if (backendMode === "live") {
      const response = await fetch("/api/admin/passengers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, email: contact, city }),
      });

      if (!response.ok) {
        const payload = await response.json().catch(() => null);
        setBackendError(payload?.error ?? "Unable to add passenger");
        return;
      }

      setAddPassengerOpen(false);
      await refreshDashboard();
      return;
    }

    setPassengerRecords((rows) => [
      {
        id: `preview-passenger-${Date.now()}`,
        name,
        contact,
        city,
        trips: "0",
        joined: "Oct 2026",
        status: "Active",
      },
      ...rows,
    ]);
    addActivity("Passenger added", `${name} · ${city}`);
    setAddPassengerOpen(false);
  };

  const createSafetyCase = async (formData: FormData) => {
    const subject = String(formData.get("subject") || "").trim();
    const trip = String(formData.get("trip") || "").trim();
    const priority = String(formData.get("priority") || "Medium").trim();
    const owner = String(formData.get("owner") || "Unassigned").trim();
    const note = String(formData.get("note") || "").trim();

    if (!subject || !trip) return;

    if (backendMode === "live") {
      const response = await fetch("/api/admin/safety-cases", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ subject, trip, priority, owner, note }),
      });

      if (!response.ok) {
        const payload = await response.json().catch(() => null);
        setBackendError(payload?.error ?? "Unable to create safety case");
        return;
      }

      setCreateSafetyOpen(false);
      await refreshDashboard();
      return;
    }

    const item = {
      id: `SAFE-${String(40 + safetyRecords.length).padStart(3, "0")}`,
      databaseId: `preview-safety-${Date.now()}`,
      subject,
      trip,
      priority,
      owner,
      created: "Just now",
      status: "Open",
    };

    setSafetyRecords((rows) => [item, ...rows]);
    addActivity("Safety case created", `${item.id} · ${priority} priority`);
    setCreateSafetyOpen(false);
  };


  return (
    <div className="min-h-screen bg-canvas text-body lg:grid lg:grid-cols-[264px_minmax(0,1fr)]">
      {mobileOpen ? (
        <button
          type="button"
          aria-label="Close navigation"
          onClick={() => setMobileOpen(false)}
          className="fixed inset-0 z-40 bg-ink/60 backdrop-blur-[2px] lg:hidden"
        />
      ) : null}

      {/* On desktop this column stays ink below the sticky sidebar. */}
      <div className="lg:bg-ink">
        <aside
          data-surface="ink"
          className={`fixed inset-y-0 left-0 z-50 flex w-70 flex-col overflow-y-auto bg-ink text-on-ink transition-transform duration-200 lg:sticky lg:top-0 lg:h-screen lg:w-auto lg:translate-x-0 ${mobileOpen ? "translate-x-0 shadow-[24px_0_60px_rgba(11,11,12,.35)]" : "-translate-x-full"}`}>
          <div className="flex h-18 shrink-0 items-center justify-between px-5">
            <Link href="/" className="inline-flex items-center gap-2.5 rounded-xl" aria-label="Vaya home">
              <span
                aria-hidden
                className="grid size-9 place-items-center rounded-xl bg-lime text-[17px] font-black tracking-[-.06em] text-on-lime">
                v.
              </span>
              <span className="text-[21px] font-extrabold tracking-[-.05em] text-on-ink">
                vaya<span className="text-lime">.</span>
              </span>
              <span className="rounded-full bg-ink-raised px-2 py-1 text-[9.5px] font-extrabold uppercase leading-none tracking-[.14em] text-lime">
                Admin
              </span>
            </Link>
            <Button
              variant="ghost"
              size="icon"
              className="text-on-ink-muted hover:bg-ink-raised hover:text-on-ink lg:hidden"
              onClick={() => setMobileOpen(false)}
              aria-label="Close menu">
              <X />
            </Button>
          </div>

          <div className="px-3 pb-4 pt-3">
            <div className="mb-3 px-3 text-[10.5px] font-extrabold uppercase tracking-[.14em] text-on-ink-muted">
              Workspace
            </div>
            <nav className="space-y-1" aria-label="Admin modules">
              {modules.map((item) => {
                const Icon = item.icon;
                const selected = active === item.key;
                const liveCount =
                  item.key === "drivers"
                    ? driverRecords.filter((driver) => !["Approved", "Rejected"].includes(driver.status)).length
                    : item.key === "safety"
                      ? safetyRecords.filter((caseItem) => caseItem.status !== "Closed").length
                      : item.count;
                return (
                  <button
                    key={item.key}
                    type="button"
                    aria-current={selected ? "page" : undefined}
                    onClick={() => setModule(item.key)}
                    className={`flex w-full items-center gap-3 rounded-full px-3.5 py-2.5 text-left transition-colors duration-200 ${selected ? "bg-lime text-on-lime" : "text-on-ink-muted hover:bg-ink-raised hover:text-on-ink"}`}>
                    <Icon className="size-4.5 shrink-0" />
                    <span className={`min-w-0 flex-1 truncate text-[13.5px] leading-5 ${selected ? "font-bold" : "font-semibold"}`}>{item.label}</span>
                    {liveCount ? (
                      <span
                        className={`min-w-6 rounded-full px-1.5 py-0.5 text-center text-[10.5px] font-extrabold tabular ${selected ? "bg-ink text-lime" : "bg-ink-raised text-on-ink"}`}>
                        {liveCount}
                      </span>
                    ) : null}
                  </button>
                );
              })}
            </nav>
          </div>

          <Separator className="mx-6 w-auto bg-ink-line" />

          <div className="mt-auto space-y-3 p-4">
            <div className="rounded-2xl bg-ink-card p-4 inset-ring-1 inset-ring-ink-line">
              <div className="flex items-center gap-2 text-xs font-bold text-on-ink">
                <span
                  aria-hidden
                  className={`size-2 rounded-full ${backendMode === "live" ? "bg-lime shadow-[0_0_0_3px_rgba(212,255,58,.18)]" : backendMode === "loading" ? "bg-[#FFC266]" : "bg-on-ink-muted"}`}
                />
                {backendMode === "live" ? "Neon database live" : backendMode === "loading" ? "Connecting to backend" : "Preview mode"}
              </div>
              <p className="mt-2 text-[11px] leading-5 text-on-ink-muted">
                {backendMode === "live"
                  ? "CRM changes are persisted to Neon Postgres."
                  : backendError ?? "Preview records reset when the page reloads."}
              </p>
            </div>

            <div className="rounded-2xl bg-ink-card p-1.5 inset-ring-1 inset-ring-ink-line">
              <div className="flex items-center gap-3 p-2">
                <div className="grid size-9 place-items-center rounded-full bg-ink-raised text-[11px] font-extrabold text-lime">
                  VA
                </div>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-xs font-bold text-on-ink">Vaya Administrator</div>
                  <div className="truncate text-[11px] text-on-ink-muted">Operations team</div>
                </div>
              </div>
              <div className="mx-2 mt-1 pt-1 shadow-[inset_0_1px_0_var(--color-ink-line)]">
                <AdminSignOutButton />
              </div>
            </div>
          </div>
        </aside>
      </div>

      <main className="min-w-0">
        <header className="sticky top-0 z-30 border-b border-line bg-surface/90 backdrop-blur-xl">
          <div className="flex h-18 items-center gap-2.5 px-4 sm:gap-3 sm:px-6 lg:px-8">
            <Button
              variant="outline"
              size="icon"
              className="lg:hidden"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation">
              <Menu />
            </Button>

            <div className="min-w-0 flex-1">
              <div className="truncate text-[10.5px] font-extrabold uppercase tracking-[.14em] text-olive">Vaya CRM</div>
              <div className="truncate text-[15px] font-extrabold tracking-[-.02em] text-body">{current.label}</div>
            </div>

            <span
              title={backendError ?? undefined}
              className={`hidden shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-[11px] font-bold sm:inline-flex ${backendMode === "live" ? "bg-success-soft text-success" : backendMode === "loading" ? "bg-field text-muted" : "bg-warning-soft text-warning"}`}>
              <span aria-hidden className="size-1.5 rounded-full bg-current" />
              {backendMode === "live" ? "Live data" : backendMode === "loading" ? "Connecting" : "Preview mode"}
            </span>

            <div className="hidden w-full max-w-90 md:block">
              <div className="relative">
                <Search className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-faint" />
                <Input
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder={active === "overview" ? "Search CRM..." : `Search ${current.label.toLowerCase()}...`}
                  className="rounded-full pl-10 pr-4"
                />
              </div>
            </div>

            <Button variant="outline" size="icon" aria-label="Refresh" onClick={() => void refreshDashboard()} disabled={backendMode === "loading"}>
              <RefreshCw className={backendMode === "loading" ? "animate-spin" : ""} />
            </Button>
            <Button variant="outline" size="icon" className="relative" aria-label="Notifications">
              <Bell />
              <span aria-hidden className="absolute right-2 top-2 size-2.5 rounded-full bg-lime ring-2 ring-surface inset-ring-1 inset-ring-mark" />
            </Button>
          </div>

          <div className="px-4 pb-3 sm:px-6 md:hidden">
            <div className="relative">
              <Search className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-faint" />
              <Input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search current module..." className="rounded-full pl-10 pr-4" />
            </div>
          </div>
        </header>

        <div className="w-full p-4 sm:p-6 lg:p-8 2xl:px-10">
          {active === "overview" ? (
            <Overview driverRows={driverRecords} tripRows={tripRecords} safetyRows={safetyRecords} activityLog={activityLog} onOpenDrivers={() => setModule("drivers")} onOpenSafety={() => setModule("safety")} onReviewDriver={openDriverReview} />
          ) : null}
          {active === "drivers" ? <DriversView rows={filteredDrivers} onReview={openDriverReview} /> : null}
          {active === "trips" ? <TripsView rows={filteredTrips} onCreate={() => setCreateTripOpen(true)} /> : null}
          {active === "bookings" ? <BookingsView rows={filteredBookings} /> : null}
          {active === "passengers" ? <PassengersView rows={filteredPassengers} onAdd={() => setAddPassengerOpen(true)} /> : null}
          {active === "payments" ? <PaymentsView rows={filteredPayments} /> : null}
          {active === "safety" ? <SafetyView rows={filteredSafety} onCreate={() => setCreateSafetyOpen(true)} /> : null}
          {active === "ranks" ? <RanksView query={query} /> : null}
        </div>
      </main>

      <DriverReviewDialog
        open={driverDialogOpen}
        driver={selectedDriver}
        onOpenChange={setDriverDialogOpen}
        onUpdateStatus={updateDriverStatus}
      />
      <CreateTripDialog open={createTripOpen} onOpenChange={setCreateTripOpen} onSubmit={createTrip} />
      <AddPassengerDialog open={addPassengerOpen} onOpenChange={setAddPassengerOpen} onSubmit={addPassenger} />
      <CreateSafetyDialog open={createSafetyOpen} onOpenChange={setCreateSafetyOpen} onSubmit={createSafetyCase} />
    </div>
  );
}

function PageHeading({
  eyebrow,
  title,
  description,
  action,
}: {
  eyebrow: string;
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-col gap-5 sm:mb-7 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        <div className="eyebrow text-olive">Admin · {eyebrow}</div>
        <h1 className="mt-2.5 text-[30px] font-extrabold leading-[1.05] tracking-[-.035em] text-body sm:text-[34px]">{title}</h1>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-muted">{description}</p>
      </div>
      {action ? <div className="flex shrink-0 flex-wrap gap-2">{action}</div> : null}
    </div>
  );
}

function Overview({
  driverRows,
  tripRows,
  safetyRows,
  activityLog,
  onOpenDrivers,
  onOpenSafety,
  onReviewDriver,
}: {
  driverRows: typeof drivers;
  tripRows: typeof trips;
  safetyRows: typeof safetyCases;
  activityLog: Array<{ id: string; title: string; detail: string; time: string }>;
  onOpenDrivers: () => void;
  onOpenSafety: () => void;
  onReviewDriver: (driver: (typeof drivers)[number]) => void;
}) {
  const overviewStats = [
    { ...stats[0], value: String(driverRows.filter((driver) => driver.status !== "Approved").length), note: `${driverRows.filter((driver) => driver.status === "Ready").length} ready for approval` },
    { ...stats[1], value: String(tripRows.length), note: "Current trip records" },
    stats[2],
    { ...stats[3], value: String(safetyRows.filter((item) => item.status !== "Closed").length), note: `${safetyRows.filter((item) => item.priority === "High").length} high priority` },
  ];

  const [pendingStat, tripsStat, seatsStat, safetyStat] = overviewStats;
  // Seats filled per departure, for the hero's bar chart.
  const departures = tripRows.slice(0, 8).map((trip) => {
    const match = trip.occupancy.match(/(\d+)\s*\/\s*(\d+)/);
    const booked = match ? Number(match[1]) : 0;
    const seats = match ? Number(match[2]) : 0;
    return {
      id: trip.id,
      time: trip.departure,
      label: `${trip.route} · ${trip.departure} · ${trip.occupancy}`,
      percent: seats ? Math.min(100, (booked / seats) * 100) : 0,
    };
  });

  return (
    <>
      <PageHeading
        eyebrow="Operations overview"
        title="Today’s network"
        description="Monitor driver readiness, active trips, bookings and safety issues from one operational view."
      />

      <section className="grid gap-5 xl:grid-cols-[minmax(0,1.65fr)_minmax(0,1fr)]">
        <div className="bg-volt relative overflow-hidden rounded-[28px] p-6 text-on-lime shadow-[0_24px_60px_-32px_rgba(103,145,0,.7)] sm:p-7">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="eyebrow inline-flex items-center gap-2 rounded-full bg-on-lime/10 px-3 py-1.5">
              <span aria-hidden className="size-1.5 rounded-full bg-on-lime" />
              Network · Today
            </span>
            <span className="text-xs font-bold text-on-lime/70">{tripsStat.note}</span>
          </div>

          <div className="mt-6 grid gap-7 sm:grid-cols-[auto_minmax(0,1fr)] sm:items-end">
            <div>
              <div className="font-display tabular text-[104px] sm:text-[128px]">{tripsStat.value}</div>
              <div className="mt-3 text-base font-extrabold tracking-[-.02em]">{tripsStat.label}</div>
              <span className="mt-2.5 inline-flex items-center gap-1.5 rounded-full bg-ink px-2.5 py-1 text-[11px] font-bold text-lime">
                <CircleCheck className="size-3.5" />
                {tripsStat.change}
              </span>
            </div>

            {departures.length ? (
              <div className="min-w-0">
                <div className="text-[11px] font-extrabold uppercase tracking-[.12em] text-on-lime/70 sm:text-right">
                  Seats filled per departure
                </div>
                <div className="mt-3 flex h-36 items-stretch gap-2 sm:justify-end sm:gap-2.5">
                  {departures.map((item) => (
                    <div key={item.id} title={item.label} className="flex w-full max-w-12 flex-col items-center gap-2">
                      <div className="relative w-full flex-1 overflow-hidden rounded-xl bg-on-lime/10">
                        <div
                          className="absolute inset-x-0 bottom-0 rounded-xl bg-on-lime"
                          style={{ height: `${Math.max(item.percent, 6)}%` }}
                        />
                      </div>
                      <span className="text-[10.5px] font-bold tabular text-on-lime/70">{item.time}</span>
                    </div>
                  ))}
                </div>
              </div>
            ) : null}
          </div>

          <div className="mt-7 flex flex-col gap-4 pt-5 shadow-[inset_0_1px_0_rgba(11,11,12,.14)] sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5">
              <span className="text-[28px] font-extrabold leading-none tracking-[-.04em] tabular">{seatsStat.value}</span>
              <span className="text-sm font-extrabold">{seatsStat.label}</span>
              <span className="rounded-full bg-on-lime/10 px-2.5 py-1 text-[11px] font-bold">{seatsStat.change}</span>
              <span className="w-full text-xs font-semibold text-on-lime/70">{seatsStat.note}</span>
            </div>
            <Button variant="secondary" size="lg" onClick={onOpenDrivers} className="self-start pr-1.5 sm:self-auto">
              Review drivers
              <span aria-hidden className="grid size-8 place-items-center rounded-full bg-lime text-on-lime">
                <ArrowRight />
              </span>
            </Button>
          </div>
        </div>

        <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-1">
          {[pendingStat, safetyStat].map((stat) => {
            const Icon = stat.icon;
            return (
              <Card key={stat.label} className="flex flex-col p-5">
                <div className="flex items-start justify-between gap-3">
                  <div className="grid size-11 place-items-center rounded-2xl bg-lime-soft text-olive">
                    <Icon className="size-5" />
                  </div>
                  <Badge variant={stat.tone}>{stat.change}</Badge>
                </div>
                <div className="mt-auto pt-6">
                  <div className="text-[34px] font-extrabold leading-none tracking-[-.04em] text-body tabular">{stat.value}</div>
                  <div className="mt-2 text-[13px] font-bold text-body">{stat.label}</div>
                  <div className="mt-0.5 text-xs text-muted">{stat.note}</div>
                </div>
              </Card>
            );
          })}
        </div>
      </section>

      <div className="mt-5 grid gap-5 xl:grid-cols-[minmax(0,1.65fr)_minmax(0,1fr)]">
        <Card className="overflow-hidden">
          <CardHeader className="flex-row items-start justify-between gap-4 border-b border-divider">
            <div className="space-y-1">
              <CardTitle>Driver verification queue</CardTitle>
              <CardDescription>Applications requiring operational review.</CardDescription>
            </div>
            <Button variant="outline" size="sm" onClick={onOpenDrivers}>View all</Button>
          </CardHeader>
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead>Driver</TableHead>
                <TableHead>Checks</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Action</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {driverRows.slice(0, 3).map((driver) => (
                <TableRow key={driver.id}>
                  <TableCell>
                    <div className="flex items-center gap-3">
                      <Avatar initials={driver.initials} />
                      <div className="min-w-0">
                        <div className="whitespace-nowrap font-bold text-body">{driver.name}</div>
                        <div className="mt-0.5 whitespace-nowrap text-xs text-muted">{driver.vehicle}</div>
                      </div>
                    </div>
                  </TableCell>
                  <TableCell className="whitespace-nowrap">{driver.checks}</TableCell>
                  <TableCell><Badge variant={statusVariant(driver.status)}>{driver.status}</Badge></TableCell>
                  <TableCell className="text-right"><TableActions onClick={() => onReviewDriver(driver)} label={`Review ${driver.name}`} /></TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Card>

        <Card>
          <CardHeader className="gap-1 border-b border-divider">
            <CardTitle>Operations attention</CardTitle>
            <CardDescription>Items that should be handled first.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2.5 pt-4">
            <button
              type="button"
              onClick={onOpenSafety}
              className="group flex w-full items-center gap-3.5 rounded-2xl bg-surface p-3.5 text-left inset-ring-1 inset-ring-line transition-[background-color,box-shadow] duration-200 hover:bg-canvas hover:inset-ring-[#CFD1C8]">
              <div className="grid size-10 shrink-0 place-items-center rounded-2xl bg-danger-soft text-danger">
                <AlertTriangle className="size-4.5" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-[13px] font-bold text-body">1 high-priority safety case</div>
                <div className="mt-0.5 text-xs leading-5 text-muted">Unsafe driving report waiting for assignment.</div>
              </div>
              <ChevronRight className="size-4 shrink-0 text-faint transition-transform duration-200 group-hover:translate-x-0.5" />
            </button>

            <button
              type="button"
              onClick={onOpenDrivers}
              className="group flex w-full items-center gap-3.5 rounded-2xl bg-surface p-3.5 text-left inset-ring-1 inset-ring-line transition-[background-color,box-shadow] duration-200 hover:bg-canvas hover:inset-ring-[#CFD1C8]">
              <div className="grid size-10 shrink-0 place-items-center rounded-2xl bg-warning-soft text-warning">
                <UserCheck className="size-4.5" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-[13px] font-bold text-body">5 drivers ready to approve</div>
                <div className="mt-0.5 text-xs leading-5 text-muted">All required checks are complete.</div>
              </div>
              <ChevronRight className="size-4 shrink-0 text-faint transition-transform duration-200 group-hover:translate-x-0.5" />
            </button>

            <div className="flex items-center gap-3.5 rounded-2xl bg-lime-soft/60 p-3.5">
              <div className="grid size-10 shrink-0 place-items-center rounded-2xl bg-lime-soft text-olive">
                <CircleCheck className="size-4.5" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-[13px] font-bold text-body">38 trips on schedule</div>
                <div className="mt-0.5 text-xs leading-5 text-muted">No network-level trip disruption detected.</div>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      <Card className="mt-5 overflow-hidden">
        <CardHeader className="flex-row items-start justify-between gap-4 border-b border-divider">
          <div className="space-y-1">
            <CardTitle>Active trip board</CardTitle>
            <CardDescription>Current and upcoming departures across the network.</CardDescription>
          </div>
          <Badge variant="default" className="gap-1.5">
            <span aria-hidden className="size-1.5 animate-pulse rounded-full bg-mark" />
            Live
          </Badge>
        </CardHeader>
        <TripsTable rows={tripRows} />
      </Card>

      <Card className="mt-5">
        <CardHeader className="gap-1 border-b border-divider">
          <CardTitle>Recent CRM activity</CardTitle>
          <CardDescription>Actions completed in this admin session.</CardDescription>
        </CardHeader>
        <CardContent className="p-0">
          <ol className="px-5 py-2">
            {activityLog.map((item, index) => (
              <li key={item.id} className="relative flex items-start gap-4 py-3.5">
                {index < activityLog.length - 1 ? (
                  <span aria-hidden className="absolute -bottom-1 left-[5px] top-[30px] w-px bg-line" />
                ) : null}
                <span
                  aria-hidden
                  className={`relative mt-1 size-[11px] shrink-0 rounded-full inset-ring-2 inset-ring-mark ${index === 0 ? "bg-lime" : "bg-surface"}`}
                />
                <div className="min-w-0 flex-1">
                  <div className="text-[13px] font-bold text-body">{item.title}</div>
                  <div className="mt-0.5 text-xs text-muted">{item.detail}</div>
                </div>
                <div className="shrink-0 text-[11px] font-semibold text-faint">{item.time}</div>
              </li>
            ))}
          </ol>
        </CardContent>
      </Card>
    </>
  );
}

function DriversView({ rows, onReview }: { rows: typeof drivers; onReview: (driver: (typeof drivers)[number]) => void }) {
  const [statusFilter, setStatusFilter] = useState("All");
  const visibleRows =
    statusFilter === "All" ? rows : rows.filter((driver) => driver.status === statusFilter);
  const nextReview = rows.find((driver) => !["Approved", "Rejected"].includes(driver.status));

  const exportDrivers = () => {
    const escapeCsv = (value: string) => `"${value.replaceAll('"', '""')}"`;
    const csv = [
      ["Name", "Location", "Vehicle", "Checks", "Submitted", "Status"],
      ...visibleRows.map((driver) => [
        driver.name,
        driver.location,
        driver.vehicle,
        driver.checks,
        driver.submitted,
        driver.status,
      ]),
    ]
      .map((row) => row.map((cell) => escapeCsv(String(cell))).join(","))
      .join("\n");

    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "vaya-drivers.csv";
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <>
      <PageHeading
        eyebrow="Driver operations"
        title="Driver verification"
        description="Manage driver profiles, verification, vehicle information, status and operational history."
        action={
          <>
            <Button variant="outline" onClick={exportDrivers}><Download /> Export</Button>
            <Button disabled={!nextReview} onClick={() => nextReview && onReview(nextReview)}><UserCheck /> Review next</Button>
          </>
        }
      />
      <Card className="overflow-hidden">
        <CardHeader className="gap-4 border-b border-divider lg:flex-row lg:items-center lg:justify-between">
          <div className="space-y-1">
            <CardTitle>Driver directory</CardTitle>
            <CardDescription>{visibleRows.length} of {rows.length} active driver records shown</CardDescription>
          </div>
          <SegmentedControl
            label="Filter drivers by status"
            options={["All", "Review", "Ready", "Needs info", "Approved", "Rejected", "Suspended"]}
            value={statusFilter}
            onChange={setStatusFilter}
          />
        </CardHeader>
        {visibleRows.length ? (
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead>Driver</TableHead>
                <TableHead>Vehicle</TableHead>
                <TableHead>Checks</TableHead>
                <TableHead>Submitted</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {visibleRows.map((driver) => (
                <TableRow key={driver.id}>
                  <TableCell>
                    <div className="flex items-center gap-3">
                      <Avatar initials={driver.initials} />
                      <div className="min-w-0">
                        <Link href={`/admin/drivers/${driver.id}`} className={`whitespace-nowrap ${linkClass}`}>{driver.name}</Link>
                        <div className="mt-0.5 whitespace-nowrap text-xs text-muted">{driver.location}</div>
                      </div>
                    </div>
                  </TableCell>
                  <TableCell className="whitespace-nowrap text-body">{driver.vehicle}</TableCell>
                  <TableCell className="whitespace-nowrap">{driver.checks}</TableCell>
                  <TableCell className="whitespace-nowrap">{driver.submitted}</TableCell>
                  <TableCell><Badge variant={statusVariant(driver.status)}>{driver.status}</Badge></TableCell>
                  <TableCell className="text-right">
                    <div className="flex justify-end gap-2">
                      <Button variant="outline" size="sm" render={<Link href={`/admin/drivers/${driver.id}`} />}>View profile</Button>
                      <Button variant="ghost" size="sm" onClick={() => onReview(driver)}>Review</Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        ) : <EmptyState label="drivers" />}
      </Card>
    </>
  );
}

function TripsView({ rows, onCreate }: { rows: typeof trips; onCreate: () => void }) {
  return (
    <>
      <PageHeading
        eyebrow="Network operations"
        title="Trips"
        description="Manage scheduled journeys, occupancy, departure readiness and route status."
        action={<Button onClick={onCreate}><Plus /> Create trip</Button>}
      />
      <Card className="overflow-hidden">
        <CardHeader className="flex-row items-center justify-between border-b border-divider">
          <div className="space-y-1">
            <CardTitle>Trip board</CardTitle>
            <CardDescription>{rows.length} trips shown</CardDescription>
          </div>
        </CardHeader>
        {rows.length ? <TripsTable rows={rows} /> : <EmptyState label="trips" />}
      </Card>
    </>
  );
}

function TripsTable({ rows }: { rows: typeof trips }) {
  return (
    <Table>
      <TableHeader>
        <TableRow className="hover:bg-transparent">
          <TableHead>Trip</TableHead>
          <TableHead>Driver</TableHead>
          <TableHead>Departure</TableHead>
          <TableHead>Occupancy</TableHead>
          <TableHead>Fare</TableHead>
          <TableHead>Status</TableHead>
          <TableHead className="text-right">Actions</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map((trip) => (
          <TableRow key={trip.id}>
            <TableCell>
              <Link href={`/admin/trips/${trip.id}`} className={linkClass}><RouteLabel route={trip.route} /></Link>
              <div className="mt-1 pl-3.5 text-xs font-semibold text-faint tabular">{trip.id}</div>
            </TableCell>
            <TableCell className="whitespace-nowrap text-body">{trip.driver}</TableCell>
            <TableCell className="whitespace-nowrap tabular">{trip.date} · <span className="font-bold text-body">{trip.departure}</span></TableCell>
            <TableCell><OccupancyMeter value={trip.occupancy} /></TableCell>
            <TableCell className="font-bold text-body tabular">{trip.fare}</TableCell>
            <TableCell><Badge variant={statusVariant(trip.status)}>{trip.status}</Badge></TableCell>
            <TableCell className="text-right"><Button variant="outline" size="sm" render={<Link href={`/admin/trips/${trip.id}`} />}>View trip</Button></TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

function BookingsView({ rows }: { rows: typeof bookings }) {
  const exportBookings = () => {
    const escapeCsv = (value: string) => `"${value.replaceAll('"', '""')}"`;
    const csv = [
      ["Booking", "Passenger", "Trip", "Seats", "Amount", "Payment", "Status"],
      ...rows.map((booking) => [
        booking.id,
        booking.passenger,
        booking.trip,
        booking.seat,
        booking.amount,
        booking.payment,
        booking.status,
      ]),
    ]
      .map((row) => row.map((cell) => escapeCsv(String(cell))).join(","))
      .join("\n");
    const url = URL.createObjectURL(
      new Blob([csv], { type: "text/csv;charset=utf-8" })
    );
    const link = document.createElement("a");
    link.href = url;
    link.download = "vaya-bookings.csv";
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <>
      <PageHeading
        eyebrow="Customer operations"
        title="Bookings"
        description="Track seat reservations, passenger payment state and booking fulfilment."
        action={<Button variant="outline" onClick={exportBookings}><Download /> Export bookings</Button>}
      />
      <Card className="overflow-hidden">
        <CardHeader className="gap-1 border-b border-divider">
          <CardTitle>Booking ledger</CardTitle>
          <CardDescription>{rows.length} bookings shown</CardDescription>
        </CardHeader>
        {rows.length ? (
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead>Booking</TableHead>
                <TableHead>Passenger</TableHead>
                <TableHead>Trip</TableHead>
                <TableHead>Seats</TableHead>
                <TableHead>Amount</TableHead>
                <TableHead>Payment</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((booking) => (
                <TableRow key={booking.id}>
                  <TableCell><Link href={`/admin/bookings/${booking.id}`} className={`whitespace-nowrap tabular ${linkClass}`}>{booking.id}</Link></TableCell>
                  <TableCell>
                    <div className="flex items-center gap-2.5">
                      <Avatar initials={initialsOf(booking.passenger)} className="size-8 text-[10px]" />
                      <span className="whitespace-nowrap font-semibold text-body">{booking.passenger}</span>
                    </div>
                  </TableCell>
                  <TableCell className="text-body"><RouteLabel route={booking.trip} /></TableCell>
                  <TableCell className="whitespace-nowrap">{booking.seat}</TableCell>
                  <TableCell className="font-bold text-body tabular">{booking.amount}</TableCell>
                  <TableCell><Badge variant={statusVariant(booking.payment)}>{booking.payment}</Badge></TableCell>
                  <TableCell><Badge variant={statusVariant(booking.status)}>{booking.status}</Badge></TableCell>
                  <TableCell className="text-right"><Button variant="outline" size="sm" render={<Link href={`/admin/bookings/${booking.id}`} />}>View booking</Button></TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        ) : <EmptyState label="bookings" />}
      </Card>
    </>
  );
}

function PassengersView({ rows, onAdd }: { rows: typeof passengers; onAdd: () => void }) {
  return (
    <>
      <PageHeading
        eyebrow="Customer records"
        title="Passengers"
        description="View passenger accounts, travel activity and account status."
        action={<Button onClick={onAdd}><Plus /> Add passenger</Button>}
      />
      <Card className="overflow-hidden">
        <CardHeader className="gap-1 border-b border-divider">
          <CardTitle>Passenger directory</CardTitle>
          <CardDescription>{rows.length} passenger records shown</CardDescription>
        </CardHeader>
        {rows.length ? (
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead>Passenger</TableHead>
                <TableHead>Home city</TableHead>
                <TableHead>Trips</TableHead>
                <TableHead>Joined</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((passenger) => (
                <TableRow key={passenger.contact}>
                  <TableCell>
                    <div className="flex items-center gap-3">
                      <Avatar initials={initialsOf(passenger.name)} />
                      <div className="min-w-0">
                        <Link href={`/admin/passengers/${passenger.id}`} className={`whitespace-nowrap ${linkClass}`}>{passenger.name}</Link>
                        <div className="mt-0.5 whitespace-nowrap text-xs text-muted">{passenger.contact}</div>
                      </div>
                    </div>
                  </TableCell>
                  <TableCell className="whitespace-nowrap text-body">{passenger.city}</TableCell>
                  <TableCell className="font-bold text-body tabular">{passenger.trips}</TableCell>
                  <TableCell className="whitespace-nowrap">{passenger.joined}</TableCell>
                  <TableCell><Badge variant={statusVariant(passenger.status)}>{passenger.status}</Badge></TableCell>
                  <TableCell className="text-right"><Button variant="outline" size="sm" render={<Link href={`/admin/passengers/${passenger.id}`} />}>View passenger</Button></TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        ) : <EmptyState label="passengers" />}
      </Card>
    </>
  );
}

function PaymentsView({ rows }: { rows: typeof payments }) {
  const parseAmount = (value: string) =>
    Number(value.replace(/[^0-9.-]+/g, "")) || 0;
  const settledTotal = rows
    .filter((payment) => payment.status === "Settled")
    .reduce((sum, payment) => sum + parseAmount(payment.amount), 0);
  const pendingRows = rows.filter((payment) => payment.status === "Pending");
  const pendingTotal = pendingRows.reduce(
    (sum, payment) => sum + parseAmount(payment.amount),
    0
  );
  const refundedRows = rows.filter((payment) => payment.status === "Refunded");
  const refundedTotal = refundedRows.reduce(
    (sum, payment) => sum + parseAmount(payment.amount),
    0
  );
  const money = (value: number) =>
    new Intl.NumberFormat("en-ZA", {
      style: "currency",
      currency: "ZAR",
      maximumFractionDigits: 0,
    }).format(value);

  const exportPayments = () => {
    const escapeCsv = (value: string) => `"${value.replaceAll('"', '""')}"`;
    const csv = [
      ["Reference", "Booking", "Customer", "Amount", "Method", "Date", "Status"],
      ...rows.map((payment) => [
        payment.ref,
        payment.booking,
        payment.customer,
        payment.amount,
        payment.method,
        payment.date,
        payment.status,
      ]),
    ]
      .map((row) => row.map((cell) => escapeCsv(String(cell))).join(","))
      .join("\n");

    const url = URL.createObjectURL(
      new Blob([csv], { type: "text/csv;charset=utf-8" })
    );
    const link = document.createElement("a");
    link.href = url;
    link.download = "vaya-payments.csv";
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <>
      <PageHeading
        eyebrow="Finance operations"
        title="Payments"
        description="Monitor booking collections, settlement status and payment references."
        action={<Button variant="outline" onClick={exportPayments}><Download /> Export payments</Button>}
      />
      <section className="mb-5 grid grid-cols-2 gap-4 sm:gap-5 md:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_minmax(0,1fr)]">
        <div data-surface="ink" className="col-span-2 flex flex-col rounded-3xl bg-ink p-6 text-on-ink md:col-span-1">
          <div className="flex items-start justify-between gap-3">
            <div className="eyebrow text-lime">Settled payments</div>
            <div className="grid size-10 place-items-center rounded-2xl bg-ink-raised text-lime">
              <WalletCards className="size-4.5" />
            </div>
          </div>
          <div className="font-display mt-auto pt-5 text-[52px] tabular">{money(settledTotal)}</div>
          <Badge variant="lime" className="mt-4">{rows.filter((payment) => payment.status === "Settled").length} settled</Badge>
        </div>
        {[
          { label: "Pending", total: pendingTotal, icon: CreditCard, badge: `${pendingRows.length} payments`, tone: "warning" as const },
          { label: "Refunded", total: refundedTotal, icon: RotateCcw, badge: `${refundedRows.length} refunds`, tone: "secondary" as const },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <Card key={item.label} className="p-5 sm:p-6">
              <div className="grid size-10 place-items-center rounded-2xl bg-lime-soft text-olive">
                <Icon className="size-4.5" />
              </div>
              <div className="mt-5 text-[13px] font-bold text-muted">{item.label}</div>
              <div className="mt-1.5 text-[26px] font-extrabold leading-none tracking-[-.04em] text-body tabular sm:text-[30px]">{money(item.total)}</div>
              <Badge variant={item.tone} className="mt-4">{item.badge}</Badge>
            </Card>
          );
        })}
      </section>
      <Card className="overflow-hidden">
        <CardHeader className="gap-1 border-b border-divider">
          <CardTitle>Payment ledger</CardTitle>
          <CardDescription>{rows.length} payments shown</CardDescription>
        </CardHeader>
        {rows.length ? (
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead>Reference</TableHead>
                <TableHead>Booking</TableHead>
                <TableHead>Customer</TableHead>
                <TableHead>Amount</TableHead>
                <TableHead>Method</TableHead>
                <TableHead>Date</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((payment) => (
                <TableRow key={payment.ref}>
                  <TableCell><Link href={`/admin/payments/${payment.ref}`} className={`whitespace-nowrap tabular ${linkClass}`}>{payment.ref}</Link></TableCell>
                  <TableCell className="whitespace-nowrap tabular">{payment.booking}</TableCell>
                  <TableCell className="whitespace-nowrap font-semibold text-body">{payment.customer}</TableCell>
                  <TableCell className="whitespace-nowrap font-bold text-body tabular">{payment.amount}</TableCell>
                  <TableCell>
                    <span className="inline-flex whitespace-nowrap rounded-full bg-field px-2.5 py-1 text-xs font-semibold text-body">
                      {payment.method}
                    </span>
                  </TableCell>
                  <TableCell className="whitespace-nowrap tabular">{payment.date}</TableCell>
                  <TableCell><Badge variant={statusVariant(payment.status)}>{payment.status}</Badge></TableCell>
                  <TableCell className="text-right"><Button variant="outline" size="sm" render={<Link href={`/admin/payments/${payment.ref}`} />}>View payment</Button></TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        ) : <EmptyState label="payments" />}
      </Card>
    </>
  );
}

function SafetyView({ rows, onCreate }: { rows: typeof safetyCases; onCreate: () => void }) {
  return (
    <>
      <PageHeading
        eyebrow="Trust & safety"
        title="Safety & disputes"
        description="Investigate safety reports, booking disputes and refund-related incidents."
        action={<Button onClick={onCreate}><Plus /> Create case</Button>}
      />
      <Card className="overflow-hidden">
        <CardHeader className="flex-row items-center justify-between border-b border-divider">
          <div className="space-y-1">
            <CardTitle>Case queue</CardTitle>
            <CardDescription>{rows.length} cases shown</CardDescription>
          </div>
        </CardHeader>
        {rows.length ? (
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead>Case</TableHead>
                <TableHead>Related trip</TableHead>
                <TableHead>Priority</TableHead>
                <TableHead>Owner</TableHead>
                <TableHead>Created</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((item) => (
                <TableRow key={item.id}>
                  <TableCell>
                    <div className="flex items-center gap-3">
                      <div
                        aria-hidden
                        className={`grid size-9 shrink-0 place-items-center rounded-2xl ${item.priority === "High" ? "bg-danger-soft text-danger" : "bg-lime-soft text-olive"}`}>
                        <ShieldAlert className="size-4" />
                      </div>
                      <div className="min-w-0">
                        <Link href={`/admin/safety/${item.id}`} className={`block min-w-44 ${linkClass}`}>{item.subject}</Link>
                        <div className="mt-0.5 text-xs font-semibold text-faint tabular">{item.id}</div>
                      </div>
                    </div>
                  </TableCell>
                  <TableCell className="text-body"><CaseTrip trip={item.trip} /></TableCell>
                  <TableCell><Badge variant={statusVariant(item.priority)}>{item.priority}</Badge></TableCell>
                  <TableCell className="whitespace-nowrap text-body">{item.owner}</TableCell>
                  <TableCell className="whitespace-nowrap">{item.created}</TableCell>
                  <TableCell><Badge variant={statusVariant(item.status)}>{item.status}</Badge></TableCell>
                  <TableCell className="text-right"><Button variant="outline" size="sm" render={<Link href={`/admin/safety/${item.id}`} />}>View case</Button></TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        ) : <EmptyState label="cases" />}
      </Card>
    </>
  );
}

function FormField({
  label,
  htmlFor,
  children,
}: {
  label: string;
  htmlFor: string;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-2">
      <Label htmlFor={htmlFor}>{label}</Label>
      {children}
    </div>
  );
}

function DriverReviewDialog({
  open,
  driver,
  onOpenChange,
  onUpdateStatus,
}: {
  open: boolean;
  driver: (typeof drivers)[number] | null;
  onOpenChange: (open: boolean) => void;
  onUpdateStatus: (status: string) => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>Driver verification review</DialogTitle>
          <DialogDescription>
            Review the submitted profile and decide whether this driver can publish trips.
          </DialogDescription>
        </DialogHeader>

        {driver ? (
          <div className="space-y-4 px-6 py-5">
            <div className="flex items-center gap-4 rounded-2xl bg-canvas p-4">
              <Avatar initials={driver.initials} className="size-13 text-[15px]" />
              <div className="min-w-0">
                <div className="truncate text-base font-extrabold tracking-[-.02em] text-body">{driver.name}</div>
                <div className="mt-0.5 truncate text-xs text-muted">{driver.location}</div>
              </div>
              <Badge variant={statusVariant(driver.status)} className="ml-auto">{driver.status}</Badge>
            </div>

            <div className="grid grid-cols-2 gap-3">
              {[
                ["Vehicle", driver.vehicle],
                ["Verification checks", driver.checks],
                ["Submitted", driver.submitted],
                ["Current decision", driver.status],
              ].map(([label, value]) => (
                <div key={label} className="rounded-2xl border border-line p-4">
                  <div className="text-[10.5px] font-extrabold uppercase tracking-[.1em] text-muted">{label}</div>
                  <div className="mt-1.5 text-sm font-bold text-body">{value}</div>
                </div>
              ))}
            </div>

            <div className="rounded-2xl border border-line p-4">
              <div className="eyebrow text-olive">Verification checklist</div>
              <ul className="mt-3 grid gap-2 sm:grid-cols-3">
                {["Identity", "Driver licence", "Vehicle details"].map((item) => (
                  <li key={item} className="flex items-center gap-2.5 rounded-xl bg-lime-soft/70 px-3 py-2.5 text-[13px] font-bold text-olive-dark">
                    <span aria-hidden className="grid size-5 shrink-0 place-items-center rounded-full bg-lime text-on-lime">
                      <Check className="size-3" strokeWidth={3} />
                    </span>
                    {item}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        ) : null}

        <DialogFooter>
          {driver ? (
            <Button type="button" variant="outline" className="sm:mr-auto" render={<Link href={`/admin/drivers/${driver.id}`} />}>
              Open full profile
            </Button>
          ) : null}
          <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button type="button" variant="destructive" onClick={() => onUpdateStatus("Rejected")}>Reject</Button>
          <Button type="button" variant="outline" onClick={() => onUpdateStatus("Needs info")}>Request info</Button>
          <Button type="button" onClick={() => onUpdateStatus("Approved")}>
            Approve driver
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function CreateTripDialog({
  open,
  onOpenChange,
  onSubmit,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSubmit: (formData: FormData) => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>Create trip</DialogTitle>
          <DialogDescription>Create an operational trip record for a scheduled driver journey.</DialogDescription>
        </DialogHeader>
        <form
          onSubmit={(event) => {
            event.preventDefault();
            onSubmit(new FormData(event.currentTarget));
          }}>
          <div className="grid gap-4 px-6 py-5 sm:grid-cols-2">
            <FormField label="Starting point" htmlFor="trip-from">
              <Input id="trip-from" name="from" placeholder="Johannesburg" required />
            </FormField>
            <FormField label="Destination" htmlFor="trip-to">
              <Input id="trip-to" name="to" placeholder="Durban" required />
            </FormField>
            <FormField label="Driver" htmlFor="trip-driver">
              <Input id="trip-driver" name="driver" placeholder="Driver name" required />
            </FormField>
            <FormField label="Date" htmlFor="trip-date">
              <Input id="trip-date" name="date" type="date" required />
            </FormField>
            <FormField label="Departure time" htmlFor="trip-departure">
              <Input id="trip-departure" name="departure" type="time" required />
            </FormField>
            <FormField label="Available seats" htmlFor="trip-seats">
              <Input id="trip-seats" name="seats" type="number" min="1" max="8" defaultValue="4" required />
            </FormField>
            <div className="sm:col-span-2">
              <FormField label="Fare per seat" htmlFor="trip-fare">
                <Input id="trip-fare" name="fare" inputMode="numeric" placeholder="280" required />
              </FormField>
            </div>
          </div>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button type="submit">Create trip</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function AddPassengerDialog({
  open,
  onOpenChange,
  onSubmit,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSubmit: (formData: FormData) => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Add passenger</DialogTitle>
          <DialogDescription>Create a passenger CRM record for support and operational management.</DialogDescription>
        </DialogHeader>
        <form
          onSubmit={(event) => {
            event.preventDefault();
            onSubmit(new FormData(event.currentTarget));
          }}>
          <div className="space-y-4 px-6 py-5">
            <FormField label="Full name" htmlFor="passenger-name">
              <Input id="passenger-name" name="name" placeholder="Full name" required />
            </FormField>
            <FormField label="Email" htmlFor="passenger-contact">
              <Input id="passenger-contact" name="contact" type="email" placeholder="name@example.com" required />
            </FormField>
            <FormField label="Home city" htmlFor="passenger-city">
              <Input id="passenger-city" name="city" placeholder="Johannesburg" required />
            </FormField>
          </div>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button type="submit">Add passenger</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function CreateSafetyDialog({
  open,
  onOpenChange,
  onSubmit,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSubmit: (formData: FormData) => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>Create safety case</DialogTitle>
          <DialogDescription>Record an incident or dispute and route it for investigation.</DialogDescription>
        </DialogHeader>
        <form
          onSubmit={(event) => {
            event.preventDefault();
            onSubmit(new FormData(event.currentTarget));
          }}>
          <div className="grid gap-4 px-6 py-5 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <FormField label="Case subject" htmlFor="case-subject">
                <Input id="case-subject" name="subject" placeholder="Describe the issue briefly" required />
              </FormField>
            </div>
            <FormField label="Related trip" htmlFor="case-trip">
              <Input id="case-trip" name="trip" placeholder="VY-1055 · Mbombela → Pretoria" required />
            </FormField>
            <FormField label="Owner" htmlFor="case-owner">
              <Input id="case-owner" name="owner" placeholder="Unassigned" />
            </FormField>
            <FormField label="Priority" htmlFor="case-priority">
              <div className="relative">
                <select
                  id="case-priority"
                  name="priority"
                  defaultValue="Medium"
                  className="h-10 w-full cursor-pointer appearance-none rounded-xl bg-field pl-3.5 pr-10 text-sm text-body outline-none transition hover:inset-ring-1 hover:inset-ring-line focus:bg-surface focus:ring-3 focus:ring-lime/45 focus:inset-ring-1 focus:inset-ring-mark">
                  <option>Low</option>
                  <option>Medium</option>
                  <option>High</option>
                </select>
                <ChevronDown aria-hidden className="pointer-events-none absolute right-3.5 top-1/2 size-4 -translate-y-1/2 text-muted" />
              </div>
            </FormField>
            <div className="sm:col-span-2">
              <FormField label="Internal note" htmlFor="case-note">
                <Textarea id="case-note" name="note" placeholder="Add context for the investigation team..." />
              </FormField>
            </div>
          </div>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button type="submit">Create case</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
