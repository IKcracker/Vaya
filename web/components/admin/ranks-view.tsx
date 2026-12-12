"use client";

import { useCallback, useEffect, useState } from "react";
import { Plus } from "lucide-react";

import { selectClass } from "@/components/admin/admin-ui";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";

type Rank = { id: string; name: string; city: string; address: string; status: string };

type TaxiRoute = {
  id: string;
  publicId: string;
  rankId: string;
  rank: string;
  from: string;
  to: string;
  dropOff: string;
  fareCents: number;
  fare: string;
  bookingFeeCents: number;
  bookingFee: string;
  seatCapacity: number;
  firstDeparture: string;
  lastDeparture: string;
  fillMinutes: number;
  durationMinutes: number;
  /** Taxis the rank has for this route on a normal day; 0 means none published, so nothing sells. */
  dailyTaxis: number;
  /** Towns the taxi passes where passengers can get off; `ownFare` when the stop has its own fare. */
  stops: { name: string; fareCents: number; fare: string; ownFare: boolean }[];
  /** Coming dates that differ from the normal day. */
  serviceDays: { id: string; date: string; taxis: number | null; closed: boolean; note: string }[];
  status: string;
  loadsToday: number;
  seatsToday: number;
};

type Marshal = {
  id: string;
  name: string;
  email: string;
  phone: string;
  role: string;
  rank: string;
  status: string;
};

type Association = {
  id: string;
  name: string;
  region: string;
  contactName: string;
  contactPhone: string;
  status: string;
  ranks: Rank[];
  routes: TaxiRoute[];
  staff: Marshal[];
};

/** Which form is open, and what it is adding to or changing. */
type Form =
  | { kind: "association" }
  | { kind: "rank"; association: Association }
  | { kind: "route"; association: Association; route?: TaxiRoute }
  | { kind: "service-day"; association: Association; route: TaxiRoute }
  | { kind: "staff"; association: Association };

type Directory = { associations: Association[]; sales: { open: boolean } };

function statusVariant(status: string) {
  if (status === "Active") return "success" as const;
  if (status === "Paused") return "warning" as const;
  return "secondary" as const;
}

function hours(minutes: number) {
  const whole = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return whole ? (rest ? `${whole} h ${rest} min` : `${whole} h`) : `${rest} min`;
}

async function fetchDirectory(): Promise<Directory> {
  const response = await fetch("/api/admin/ranks", { cache: "no-store" });
  const payload = await response.json().catch(() => null);
  if (!response.ok) throw new Error(payload?.error ?? "Unable to load ranks");
  return { associations: payload.associations, sales: { open: Boolean(payload.sales?.open) } };
}

async function send(url: string, method: "POST" | "PATCH" | "DELETE", body?: Record<string, unknown>) {
  const response = await fetch(url, {
    method,
    ...(body ? { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) } : {}),
  });
  const payload = await response.json().catch(() => null);
  if (!response.ok) throw new Error(payload?.error ?? "Unable to save");
}

/**
 * Taxi rank setup: each association with its ranks, the routes that leave from them,
 * and the marshals who load the taxis from the app.
 */
export function RanksView({ query }: { query: string }) {
  const [associations, setAssociations] = useState<Association[] | null>(null);
  /** Whether passengers can book taxi seats at all; null until loaded. */
  const [salesOpen, setSalesOpen] = useState<boolean | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState<Form | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  /** The row whose Pause, Resume or Remove button is working. */
  const [changing, setChanging] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const directory = await fetchDirectory();
      setAssociations(directory.associations);
      setSalesOpen(directory.sales.open);
      setError(null);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Unable to load ranks");
    }
  }, []);

  useEffect(() => {
    let active = true;
    fetchDirectory()
      .then((directory) => {
        if (!active) return;
        setAssociations(directory.associations);
        setSalesOpen(directory.sales.open);
      })
      .catch((reason: unknown) => {
        if (active) setError(reason instanceof Error ? reason.message : "Unable to load ranks");
      });
    return () => {
      active = false;
    };
  }, []);

  function open(next: Form) {
    setFormError(null);
    setForm(next);
  }

  async function submit(data: FormData) {
    if (!form || saving) return;
    const value = (key: string) => String(data.get(key) ?? "").trim();
    setSaving(true);
    setFormError(null);
    try {
      if (form.kind === "association") {
        await send("/api/admin/ranks", "POST", {
          kind: "association",
          name: value("name"),
          region: value("region"),
          contactName: value("contactName"),
          contactPhone: value("contactPhone"),
        });
      } else if (form.kind === "rank") {
        await send("/api/admin/ranks", "POST", {
          kind: "rank",
          associationId: form.association.id,
          name: value("name"),
          city: value("city"),
          address: value("address"),
          latitude: value("latitude"),
          longitude: value("longitude"),
        });
      } else if (form.kind === "route") {
        const terms = {
          fare: value("fare"),
          bookingFee: value("bookingFee"),
          seatCapacity: value("seatCapacity"),
          firstDeparture: value("firstDeparture"),
          lastDeparture: value("lastDeparture"),
          fillMinutes: value("fillMinutes"),
          durationMinutes: Math.round(Number(value("durationHours")) * 60),
          dailyTaxis: value("dailyTaxis"),
          dropOff: value("dropOff"),
          stops: value("stops"),
        };
        if (form.route) await send(`/api/admin/ranks/route/${form.route.id}`, "PATCH", terms);
        else
          await send("/api/admin/ranks", "POST", {
            kind: "route",
            rankId: value("rankId"),
            toCity: value("toCity"),
            ...terms,
          });
      } else if (form.kind === "service-day") {
        const closed = value("mode") === "closed";
        await send("/api/admin/ranks", "POST", {
          kind: "service-day",
          routeId: form.route.id,
          date: value("date"),
          closed,
          taxis: closed ? null : value("taxis"),
          note: value("note"),
        });
      } else {
        await send("/api/admin/ranks", "POST", {
          kind: "staff",
          associationId: form.association.id,
          rankId: value("rankId"),
          name: value("name"),
          email: value("email"),
          phone: value("phone"),
          role: value("role"),
        });
      }
      setForm(null);
      await load();
    } catch (reason) {
      setFormError(reason instanceof Error ? reason.message : "Unable to save");
    } finally {
      setSaving(false);
    }
  }

  async function change(kind: "association" | "route" | "staff", id: string, status: string) {
    if (changing) return;
    setChanging(id);
    setError(null);
    try {
      await send(`/api/admin/ranks/${kind}/${id}`, "PATCH", { status });
      await load();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Unable to save");
    } finally {
      setChanging(null);
    }
  }

  /** Turns taxi seat sales on or off, or puts one date back to a route's normal day. */
  async function act(key: string, work: () => Promise<void>) {
    if (changing) return;
    setChanging(key);
    setError(null);
    try {
      await work();
      await load();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Unable to save");
    } finally {
      setChanging(null);
    }
  }

  const term = query.trim().toLowerCase();
  const shown = (associations ?? []).filter(
    (association) =>
      !term ||
      [
        association.name,
        association.region,
        ...association.ranks.map((rank) => `${rank.name} ${rank.city}`),
        ...association.routes.map((route) => `${route.from} ${route.to}`),
        ...association.staff.map((member) => `${member.name} ${member.email}`),
      ]
        .join(" ")
        .toLowerCase()
        .includes(term),
  );

  return (
    <>
      <div className="mb-6 flex flex-col gap-5 sm:mb-7 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <div className="eyebrow text-olive">Admin · Long-distance taxis</div>
          <h1 className="mt-2.5 text-[30px] font-extrabold leading-[1.05] tracking-[-.035em] text-body sm:text-[34px]">
            Taxi ranks
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-muted">
            Set up each association&apos;s ranks, the routes that leave from them, and the marshals who load
            taxis from the app. Passengers can book a route once seat sales are on, the route is active and it has
            taxis published.
          </p>
        </div>
        <div className="flex shrink-0 flex-wrap gap-2">
          <Button onClick={() => open({ kind: "association" })}>
            <Plus /> Add association
          </Button>
        </div>
      </div>

      {error ? (
        <div role="alert" className="mb-4 rounded-2xl bg-danger-soft px-4 py-3 text-sm font-semibold text-danger">
          {error}{" "}
          <button type="button" className="underline underline-offset-4" onClick={() => void load()}>
            Try again
          </button>
        </div>
      ) : null}

      {salesOpen !== null ? (
        <Card className="mb-4">
          <CardContent className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-sm font-bold text-body">
                Taxi seat sales
                <Badge variant={salesOpen ? "success" : "warning"}>{salesOpen ? "On" : "Paused"}</Badge>
              </div>
              <p className="mt-1 max-w-3xl text-sm leading-6 text-muted">
                {salesOpen
                  ? "Passengers can book seats on active routes that have taxis published."
                  : "Passengers cannot book taxi seats. Tickets already booked, payments and the marshals' screens keep working."}
              </p>
            </div>
            <Button
              className="shrink-0"
              variant={salesOpen ? "outline" : "default"}
              disabled={changing === "sales"}
              onClick={() =>
                void act("sales", () => send("/api/admin/ranks", "POST", { kind: "sales", open: !salesOpen }))
              }>
              {salesOpen ? "Pause sales" : "Turn on sales"}
            </Button>
          </CardContent>
        </Card>
      ) : null}

      {associations === null && !error ? (
        <Card>
          <CardContent className="py-12 text-center text-sm text-muted">Loading ranks…</CardContent>
        </Card>
      ) : null}

      {associations && shown.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center">
            <p className="text-sm font-extrabold text-body">
              {associations.length ? "No associations match your search" : "No associations yet"}
            </p>
            <p className="mx-auto mt-1 max-w-md text-xs leading-5 text-muted">
              {associations.length
                ? "Try another name, town or marshal."
                : "Add the first taxi association, then its rank, a route and a marshal. Its taxis then appear in the app's search."}
            </p>
          </CardContent>
        </Card>
      ) : null}

      <div className="space-y-6">
        {shown.map((association) => (
          <Card key={association.id} className="overflow-hidden">
            <CardHeader className="gap-1 border-b border-divider">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <CardTitle className="flex flex-wrap items-center gap-2">
                    {association.name}
                    <Badge variant={statusVariant(association.status)}>{association.status}</Badge>
                  </CardTitle>
                  <CardDescription>
                    {[association.region, association.contactName, association.contactPhone]
                      .filter(Boolean)
                      .join(" · ") || "No contact details"}
                  </CardDescription>
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={changing === association.id}
                  onClick={() =>
                    void change(
                      "association",
                      association.id,
                      association.status === "Active" ? "Paused" : "Active",
                    )
                  }>
                  {association.status === "Active" ? "Pause bookings" : "Resume bookings"}
                </Button>
              </div>
            </CardHeader>

            <CardContent className="space-y-8 py-6">
              <section>
                <SectionHead
                  title="Ranks"
                  note="Where passengers board."
                  action="Add rank"
                  onAction={() => open({ kind: "rank", association })}
                />
                {association.ranks.length ? (
                  <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                    {association.ranks.map((rank) => (
                      <li key={rank.id} className="rounded-2xl bg-field px-4 py-3">
                        <p className="text-sm font-extrabold text-body">{rank.name}</p>
                        <p className="mt-0.5 text-xs leading-5 text-muted">
                          {[rank.address, rank.city].filter(Boolean).join(", ")}
                        </p>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <Empty>Add the rank this association loads from.</Empty>
                )}
              </section>

              <section>
                <SectionHead
                  title="Routes"
                  note="Each route is a line of taxis that leave when full. The app never books more taxis in a day than the number published here."
                  action="Add route"
                  disabled={association.ranks.length === 0}
                  onAction={() => open({ kind: "route", association })}
                />
                {association.routes.length ? (
                  <div className="overflow-x-auto rounded-2xl border border-divider">
                    <Table>
                      <TableHeader>
                        <TableRow className="hover:bg-transparent">
                          <TableHead>Route</TableHead>
                          <TableHead>Fare</TableHead>
                          <TableHead>Online fee</TableHead>
                          <TableHead>Seats</TableHead>
                          <TableHead>Taxis a day</TableHead>
                          <TableHead>Rank hours</TableHead>
                          <TableHead>Trip</TableHead>
                          <TableHead>Today</TableHead>
                          <TableHead>Status</TableHead>
                          <TableHead className="text-right">Actions</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {association.routes.map((route) => (
                          <TableRow key={route.id}>
                            <TableCell>
                              <div className="whitespace-nowrap font-bold text-body">
                                {route.from} → {route.to}
                              </div>
                              <div className="mt-0.5 whitespace-nowrap text-xs text-muted">{route.rank}</div>
                              {route.stops.length ? (
                                <div className="mt-0.5 max-w-64 text-xs text-muted">
                                  via {route.stops.map((stop) => stop.name).join(", ")}
                                </div>
                              ) : null}
                            </TableCell>
                            <TableCell className="font-bold text-body tabular">{route.fare}</TableCell>
                            <TableCell className="tabular">{route.bookingFee}</TableCell>
                            <TableCell className="tabular">{route.seatCapacity}</TableCell>
                            <TableCell className="whitespace-nowrap tabular">
                              {route.dailyTaxis ? route.dailyTaxis : <Badge variant="warning">None published</Badge>}
                              {route.serviceDays.map((day) => (
                                <div key={day.id} className="mt-0.5 flex items-center gap-1.5 text-xs text-muted">
                                  <span title={day.note || undefined}>
                                    {day.date}: {day.closed ? "closed" : `${day.taxis} ${day.taxis === 1 ? "taxi" : "taxis"}`}
                                  </span>
                                  <button
                                    type="button"
                                    className="underline underline-offset-2 disabled:opacity-50"
                                    disabled={changing === day.id}
                                    aria-label={`Put ${day.date} back to the normal day`}
                                    onClick={() =>
                                      void act(day.id, () => send(`/api/admin/ranks/service-day/${day.id}`, "DELETE"))
                                    }>
                                    remove
                                  </button>
                                </div>
                              ))}
                            </TableCell>
                            <TableCell className="whitespace-nowrap tabular">
                              {route.firstDeparture}–{route.lastDeparture}
                              <div className="mt-0.5 text-xs text-muted">every {hours(route.fillMinutes)}</div>
                            </TableCell>
                            <TableCell className="whitespace-nowrap">{hours(route.durationMinutes)}</TableCell>
                            <TableCell className="whitespace-nowrap tabular">
                              {route.loadsToday} {route.loadsToday === 1 ? "taxi" : "taxis"}
                              <div className="mt-0.5 text-xs text-muted">{route.seatsToday} seats</div>
                            </TableCell>
                            <TableCell>
                              <Badge variant={statusVariant(route.status)}>{route.status}</Badge>
                            </TableCell>
                            <TableCell className="text-right">
                              <div className="flex justify-end gap-2">
                                <Button
                                  variant="outline"
                                  size="sm"
                                  onClick={() => open({ kind: "route", association, route })}>
                                  Edit
                                </Button>
                                <Button
                                  variant="outline"
                                  size="sm"
                                  onClick={() => open({ kind: "service-day", association, route })}>
                                  Set a date
                                </Button>
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  disabled={changing === route.id}
                                  onClick={() =>
                                    void change("route", route.id, route.status === "Active" ? "Paused" : "Active")
                                  }>
                                  {route.status === "Active" ? "Pause" : "Resume"}
                                </Button>
                              </div>
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                ) : (
                  <Empty>
                    {association.ranks.length
                      ? "Add the first route, for example to Polokwane."
                      : "Add a rank first, then its routes."}
                  </Empty>
                )}
              </section>

              <section>
                <SectionHead
                  title="Marshals"
                  note="They sign in to the Vaya app with this email to load taxis."
                  action="Add marshal"
                  onAction={() => open({ kind: "staff", association })}
                />
                {association.staff.length ? (
                  <div className="overflow-x-auto rounded-2xl border border-divider">
                    <Table>
                      <TableHeader>
                        <TableRow className="hover:bg-transparent">
                          <TableHead>Marshal</TableHead>
                          <TableHead>Works at</TableHead>
                          <TableHead>Role</TableHead>
                          <TableHead>Status</TableHead>
                          <TableHead className="text-right">Actions</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {association.staff.map((member) => (
                          <TableRow key={member.id}>
                            <TableCell>
                              <div className="whitespace-nowrap font-bold text-body">{member.name}</div>
                              <div className="mt-0.5 whitespace-nowrap text-xs text-muted">
                                {[member.email, member.phone].filter(Boolean).join(" · ")}
                              </div>
                            </TableCell>
                            <TableCell className="whitespace-nowrap">{member.rank}</TableCell>
                            <TableCell>{member.role}</TableCell>
                            <TableCell>
                              <Badge variant={statusVariant(member.status)}>{member.status}</Badge>
                            </TableCell>
                            <TableCell className="text-right">
                              <Button
                                variant="ghost"
                                size="sm"
                                disabled={changing === member.id}
                                onClick={() =>
                                  void change("staff", member.id, member.status === "Active" ? "Removed" : "Active")
                                }>
                                {member.status === "Active" ? "Remove access" : "Restore access"}
                              </Button>
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                ) : (
                  <Empty>No marshals yet. Add the person who loads taxis at the rank.</Empty>
                )}
              </section>
            </CardContent>
          </Card>
        ))}
      </div>

      <Dialog open={form !== null} onOpenChange={(next) => (next ? null : setForm(null))}>
        <DialogContent>
          {form ? (
            <form
              key={form.kind + ("route" in form && form.route ? form.route.id : "")}
              onSubmit={(event) => {
                event.preventDefault();
                void submit(new FormData(event.currentTarget));
              }}>
              <DialogHeader>
                <DialogTitle>{formTitle(form)}</DialogTitle>
                <DialogDescription>{formNote(form)}</DialogDescription>
              </DialogHeader>
              <div className="space-y-4 px-6 py-5">
                <FormFields form={form} />
                {formError ? (
                  <p role="alert" className="rounded-xl bg-danger-soft px-3 py-2 text-sm font-semibold text-danger">
                    {formError}
                  </p>
                ) : null}
              </div>
              <DialogFooter>
                <Button type="button" variant="ghost" onClick={() => setForm(null)}>
                  Cancel
                </Button>
                <Button type="submit" disabled={saving}>
                  {saving ? "Saving…" : "Save"}
                </Button>
              </DialogFooter>
            </form>
          ) : null}
        </DialogContent>
      </Dialog>
    </>
  );
}

function formTitle(form: Form) {
  if (form.kind === "association") return "Add association";
  if (form.kind === "rank") return "Add rank";
  if (form.kind === "staff") return "Add marshal";
  if (form.kind === "service-day") return `Set a date: ${form.route.from} → ${form.route.to}`;
  return form.route ? `Edit ${form.route.from} → ${form.route.to}` : "Add route";
}

function formNote(form: Form) {
  if (form.kind === "association") return "The taxi association that runs the ranks and routes.";
  if (form.kind === "rank") return `A rank ${form.association.name} loads taxis from.`;
  if (form.kind === "staff")
    return "They must sign up in the Vaya app with the same email. The rank screens then appear on their profile.";
  if (form.kind === "service-day")
    return `For one date only. The normal day has ${form.route.dailyTaxis} ${form.route.dailyTaxis === 1 ? "taxi" : "taxis"}. Seats already booked on that date are kept.`;
  return form.route
    ? "Changes apply to new taxis. Taxis already loading keep their fare."
    : "Taxis on this route leave when full. The hours and spacing set the times passengers can book.";
}

function FormFields({ form }: { form: Form }) {
  if (form.kind === "association")
    return (
      <>
        <Field label="Association name" name="name" placeholder="Wanderers Long Distance Taxi Association" required />
        <Field label="Region" name="region" placeholder="Gauteng" />
        <Field label="Contact person" name="contactName" placeholder="Chairperson or secretary" />
        <Field label="Contact phone" name="contactPhone" type="tel" placeholder="011 555 0100" />
      </>
    );

  if (form.kind === "rank")
    return (
      <>
        <Field label="Rank name" name="name" placeholder="Wanderers Taxi Rank" required />
        <Field label="Town" name="city" placeholder="Johannesburg" required />
        <Field label="Street address" name="address" placeholder="Wanderers St & Noord St" />
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Latitude (optional)" name="latitude" placeholder="-26.1975" inputMode="decimal" />
          <Field label="Longitude (optional)" name="longitude" placeholder="28.0457" inputMode="decimal" />
        </div>
        <p className="text-xs leading-5 text-muted">
          The map position gives passengers exact directions to the rank. Without it, directions use the address.
        </p>
      </>
    );

  if (form.kind === "staff")
    return (
      <>
        <Field label="Full name" name="name" placeholder="Sipho Dlamini" required />
        <Field label="Email they sign in with" name="email" type="email" placeholder="name@example.com" required />
        <Field label="Phone" name="phone" type="tel" placeholder="082 555 0100" />
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="rank-form-rankId">Works at</Label>
            <select id="rank-form-rankId" name="rankId" className={selectClass} defaultValue="">
              <option value="">All ranks</option>
              {form.association.ranks.map((rank) => (
                <option key={rank.id} value={rank.id}>
                  {rank.name}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-2">
            <Label htmlFor="rank-form-role">Role</Label>
            <select id="rank-form-role" name="role" className={selectClass} defaultValue="Marshal">
              <option value="Marshal">Marshal</option>
              <option value="Manager">Manager</option>
            </select>
          </div>
        </div>
      </>
    );

  if (form.kind === "service-day")
    return (
      <>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            label="Date"
            name="date"
            type="date"
            required
          />
          <div className="space-y-2">
            <Label htmlFor="rank-form-mode">On this date</Label>
            <select id="rank-form-mode" name="mode" className={selectClass} defaultValue="taxis">
              <option value="taxis">A different number of taxis</option>
              <option value="closed">Closed: take no bookings</option>
            </select>
          </div>
        </div>
        <Field
          label="Taxis that day (leave empty if closed)"
          name="taxis"
          type="number"
          min={0}
          max={200}
          placeholder={String(form.route.dailyTaxis)}
        />
        <Field label="Note (optional)" name="note" placeholder="Public holiday" maxLength={200} />
      </>
    );

  const route = form.route;
  return (
    <>
      {route ? null : (
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="rank-form-rankId">Leaves from</Label>
            <select id="rank-form-rankId" name="rankId" className={selectClass} required>
              {form.association.ranks.map((rank) => (
                <option key={rank.id} value={rank.id}>
                  {rank.name} ({rank.city})
                </option>
              ))}
            </select>
          </div>
          <Field label="Destination town" name="toCity" placeholder="Polokwane" required />
        </div>
      )}
      <Field
        label="Drop-off point"
        name="dropOff"
        placeholder="Polokwane Taxi Rank, Church St"
        defaultValue={route?.dropOff}
      />
      <div className="space-y-2">
        <Label htmlFor="rank-form-stops">Towns on the way</Label>
        <Textarea
          id="rank-form-stops"
          name="stops"
          rows={4}
          placeholder={"Polokwane, 300\nTzaneen, 380\nThe Oaks"}
          defaultValue={route?.stops
            .map((stop) => (stop.ownFare ? `${stop.name}, ${stop.fareCents / 100}` : stop.name))
            .join("\n")}
        />
        <p className="text-xs leading-5 text-muted">
          One town per line, in the order the taxi passes them. Passengers searching for any of these towns find this
          taxi and can get off there. Add the fare to that town after a comma; without one it costs the full fare.
        </p>
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        <Field
          label="Fare (R)"
          name="fare"
          type="number"
          min={10}
          max={5000}
          step="0.5"
          placeholder="450"
          defaultValue={route ? String(route.fareCents / 100) : undefined}
          required
        />
        <Field
          label="Online fee (R)"
          name="bookingFee"
          type="number"
          min={0}
          max={200}
          step="0.5"
          defaultValue={route ? String(route.bookingFeeCents / 100) : "10"}
          required
        />
        <Field
          label="Seats per taxi"
          name="seatCapacity"
          type="number"
          min={4}
          max={35}
          defaultValue={String(route?.seatCapacity ?? 15)}
          required
        />
      </div>
      <Field
        label="Taxis a day (how many the rank has for this route on a normal day)"
        name="dailyTaxis"
        type="number"
        min={0}
        max={200}
        placeholder="6"
        defaultValue={route ? String(route.dailyTaxis) : undefined}
        required
      />
      <div className="grid gap-4 sm:grid-cols-2">
        <Field
          label="First taxi"
          name="firstDeparture"
          type="time"
          defaultValue={route?.firstDeparture ?? "05:00"}
          required
        />
        <Field
          label="Last taxi"
          name="lastDeparture"
          type="time"
          defaultValue={route?.lastDeparture ?? "17:00"}
          required
        />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field
          label="Minutes between taxis"
          name="fillMinutes"
          type="number"
          min={15}
          max={240}
          step={5}
          defaultValue={String(route?.fillMinutes ?? 60)}
          required
        />
        <Field
          label="Trip time (hours)"
          name="durationHours"
          type="number"
          min={0.5}
          max={24}
          step="0.25"
          defaultValue={String((route?.durationMinutes ?? 240) / 60)}
          required
        />
      </div>
      <p className="text-xs leading-5 text-muted">
        The online fee is added per seat when a passenger pays in the app. Walk-up passengers pay the fare at the rank. Once
        every taxi for a day has bookings, the remaining times show as sold out.
      </p>
    </>
  );
}

function Field({
  label,
  name,
  ...input
}: { label: string; name: string } & React.ComponentProps<typeof Input>) {
  return (
    <div className="space-y-2">
      <Label htmlFor={`rank-form-${name}`}>{label}</Label>
      <Input id={`rank-form-${name}`} name={name} {...input} />
    </div>
  );
}

function SectionHead({
  title,
  note,
  action,
  onAction,
  disabled = false,
}: {
  title: string;
  note: string;
  action: string;
  onAction: () => void;
  disabled?: boolean;
}) {
  return (
    <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h3 className="text-base font-extrabold tracking-[-.02em] text-body">{title}</h3>
        <p className="mt-0.5 text-xs text-muted">{note}</p>
      </div>
      <Button variant="outline" size="sm" onClick={onAction} disabled={disabled}>
        <Plus /> {action}
      </Button>
    </div>
  );
}

function Empty({ children }: { children: React.ReactNode }) {
  return <p className="rounded-2xl bg-field px-4 py-4 text-sm text-muted">{children}</p>;
}
