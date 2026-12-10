"use client";

import { useMemo, useState } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  BadgeCheck,
  Ban,
  CarFront,
  CheckCircle2,
  Clock3,
  ExternalLink,
  FileText,
  Mail,
  MapPin,
  Pencil,
  Phone,
  ShieldCheck,
  Trash2,
  UserCheck,
} from "lucide-react";

import {
  ActivityTimeline,
  DetailList,
  DetailShell,
  EmptyState,
  Notice,
  SectionCard,
  inkOutlineButton,
} from "@/components/admin/admin-ui";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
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
import { Textarea } from "@/components/ui/textarea";
import { DRIVER_DOCUMENTS } from "@/lib/driver-verification";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

type DriverDocument = {
  id: string;
  vehicleId?: string | null;
  kind: string;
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

type DriverVerification = {
  documents: DriverDocument[];
  requiredCount: number;
  uploadedRequiredCount: number;
  approvedRequiredCount: number;
  missingKinds: string[];
  needsAttentionKinds: string[];
  readyToApprove: boolean;
};

type DriverVehicle = {
  id: string;
  make: string;
  model: string;
  year: number;
  registration: string;
  color: string;
  status: string;
  checks: string;
  isPrimary: boolean;
  verification: DriverVerification;
};

type DriverRecord = {
  id: string;
  initials: string;
  name: string;
  email: string;
  phone: string;
  location: string;
  vehicleMake: string;
  vehicleModel: string;
  vehicleYear: number;
  vehicleRegistration: string;
  vehicleColor: string;
  vehicle: string;
  vehicles: DriverVehicle[];
  checks: string;
  status: string;
  submittedAt: string;
  updatedAt: string;
  profileImageUrl: string;
  verification: DriverVerification;
};

type DriverTrip = {
  id: string;
  route: string;
  departure: string;
  occupancy: string;
  fare: string;
  status: string;
  vehicle: string;
};

type Activity = {
  id: string;
  title: string;
  detail: string;
  time: string;
};

function statusVariant(value: string) {
  const lower = value.toLowerCase();
  if (lower.includes("approved") || lower.includes("ready") || lower.includes("active") || lower.includes("completed")) return "success" as const;
  if (lower.includes("review") || lower.includes("needs") || lower.includes("boarding")) return "warning" as const;
  if (lower.includes("rejected") || lower.includes("suspended") || lower.includes("removed") || lower.includes("cancel")) return "destructive" as const;
  if (lower.includes("schedule")) return "default" as const;
  return "secondary" as const;
}

// Checklist tone: approved is green, rejected is red, anything still outstanding is amber.
function checklistVariant(value: string) {
  if (value === "Approved") return "success" as const;
  if (value === "Rejected") return "destructive" as const;
  return "warning" as const;
}

export function DriverDetail({
  initialDriver,
  trips,
  activity,
}: {
  initialDriver: DriverRecord;
  trips: DriverTrip[];
  activity: Activity[];
}) {
  const router = useRouter();
  const [driver, setDriver] = useState(initialDriver);
  const [editOpen, setEditOpen] = useState(false);
  const [removeOpen, setRemoveOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [reviewTarget, setReviewTarget] = useState<DriverDocument | null>(null);
  const [reviewStatus, setReviewStatus] = useState<"Approved" | "Needs info" | "Rejected">("Approved");
  const [reviewNote, setReviewNote] = useState("");
  const [confirmed, setConfirmed] = useState(false);

  function openReview(document: DriverDocument, status: typeof reviewStatus) {
    setReviewTarget(document);
    setReviewStatus(status);
    setReviewNote("");
    setConfirmed(false);
    setMessage(null);
  }

  const submitted = useMemo(
    () => new Intl.DateTimeFormat("en-ZA", { dateStyle: "medium", timeStyle: "short" }).format(new Date(driver.submittedAt)),
    [driver.submittedAt]
  );

  const updated = useMemo(
    () => new Intl.DateTimeFormat("en-ZA", { dateStyle: "medium", timeStyle: "short" }).format(new Date(driver.updatedAt)),
    [driver.updatedAt]
  );

  async function patchDriver(update: Record<string, unknown>) {
    setSaving(true);
    setMessage(null);

    try {
      const response = await fetch(`/api/admin/drivers/${driver.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(update),
      });

      const payload = await response.json().catch(() => null);

      if (!response.ok) {
        setMessage(payload?.error ?? "Unable to update driver");
        return false;
      }

      setDriver((current) => ({
        ...current,
        ...update,
        ...(update.vehicleMake || update.vehicleModel || update.vehicleYear
          ? {
              vehicle: `${String(update.vehicleMake ?? current.vehicleMake)} ${String(update.vehicleModel ?? current.vehicleModel)} · ${String(update.vehicleYear ?? current.vehicleYear)}`,
            }
          : {}),
        updatedAt: new Date().toISOString(),
      }));
      router.refresh();
      return true;
    } finally {
      setSaving(false);
    }
  }

  async function reviewDocument(
    documentId: string,
    status: "Approved" | "Needs info" | "Rejected"
  ) {
    if (!reviewTarget || (status === "Approved" ? !confirmed : !reviewNote.trim())) return;

    setSaving(true);
    setMessage(null);

    try {
      const response = await fetch(
        `/api/admin/drivers/${driver.id}/documents/${documentId}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ status, reviewNote, confirmed, expectedUpdatedAt: reviewTarget.updatedAt }),
        }
      );
      const payload = await response.json().catch(() => null);

      if (!response.ok) {
        setMessage(payload?.error ?? "Unable to review document");
        if (response.status === 409) {
          const latest = await fetch(`/api/admin/drivers/${driver.id}`, { cache: "no-store" });
          const data = await latest.json().catch(() => null);
          if (latest.ok && data?.driver) {
            setDriver(data.driver);
            setReviewTarget(null);
          }
        }
        return;
      }

      const latest = await fetch(`/api/admin/drivers/${driver.id}`, { cache: "no-store" });
      const data = await latest.json().catch(() => null);
      if (latest.ok && data?.driver) {
        setDriver(data.driver);
      }
      setMessage(`${payload.document.label} updated to ${status}.`);
      setReviewTarget(null);
      router.refresh();
    } catch {
      setMessage("Unable to save the review. Check your connection and try again.");
    } finally {
      setSaving(false);
    }
  }

  async function updateStatus(status: string) {
    const ok = await patchDriver({ status });
    if (ok) setMessage(`Driver status updated to ${status}.`);
  }

  async function saveProfile(formData: FormData) {
    const payload = {
      name: String(formData.get("name") || "").trim(),
      email: String(formData.get("email") || "").trim(),
      phone: String(formData.get("phone") || "").trim(),
      location: String(formData.get("location") || "").trim(),
      vehicleMake: String(formData.get("vehicleMake") || "").trim(),
      vehicleModel: String(formData.get("vehicleModel") || "").trim(),
      vehicleYear: Number(formData.get("vehicleYear")),
      checks: String(formData.get("checks") || "").trim(),
    };

    const ok = await patchDriver(payload);
    if (ok) {
      setEditOpen(false);
      setMessage("Driver profile updated.");
    }
  }

  async function removeDriver() {
    setSaving(true);
    setMessage(null);

    try {
      const response = await fetch(`/api/admin/drivers/${driver.id}`, {
        method: "DELETE",
      });
      const payload = await response.json().catch(() => null);

      if (!response.ok) {
        setMessage(payload?.error ?? "Unable to remove driver");
        return;
      }

      router.push("/admin");
      router.refresh();
    } finally {
      setSaving(false);
    }
  }

  const verification = driver.verification;

  return (
    <DetailShell section="Drivers" record={driver.name}>
      {message ? <Notice className="mb-5">{message}</Notice> : null}

      {/* Summary: the one loud card on the page. */}
      <section
        data-surface="ink"
        className="mb-6 overflow-hidden rounded-[28px] bg-ink p-5 text-on-ink shadow-[0_18px_44px_rgba(11,11,12,.14)] sm:p-7">
        <div className="flex flex-col gap-6 xl:flex-row xl:items-start xl:justify-between">
          <div className="flex min-w-0 items-center gap-4 sm:gap-5">
            {driver.profileImageUrl ? (
              <Image
                src={driver.profileImageUrl}
                alt={`${driver.name} profile photo`}
                width={88}
                height={88}
                unoptimized
                className="size-[72px] shrink-0 rounded-2xl object-cover ring-2 ring-lime ring-offset-[3px] ring-offset-ink sm:size-[88px]"
              />
            ) : (
              <div className="grid size-[72px] shrink-0 place-items-center rounded-2xl bg-lime text-2xl font-extrabold tracking-[-.04em] text-on-lime ring-2 ring-lime ring-offset-[3px] ring-offset-ink sm:size-[88px] sm:text-[30px]">
                {driver.initials}
              </div>
            )}
            <div className="min-w-0">
              <p className="eyebrow text-lime">Driver · Vaya CRM</p>
              <h1 className="mt-1.5 break-words text-[26px] font-extrabold leading-[1.08] tracking-[-.035em] sm:text-[34px]">
                {driver.name}
              </h1>
              <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                <Badge variant={statusVariant(driver.status)}>{driver.status}</Badge>
                {driver.status === "Approved" ? (
                  <Badge variant="ink" className="bg-ink-raised">
                    <BadgeCheck className="size-3.5" /> Verified
                  </Badge>
                ) : null}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap gap-2 xl:max-w-[560px] xl:justify-end">
            <Button variant="outline" className={inkOutlineButton} onClick={() => setEditOpen(true)}>
              <Pencil />
              Edit
            </Button>
            <Button
              variant="outline"
              className={inkOutlineButton}
              onClick={() => void updateStatus("Needs info")}
              disabled={saving}>
              Request info
            </Button>
            <Button
              variant="outline"
              className={inkOutlineButton}
              onClick={() => void updateStatus("Suspended")}
              disabled={saving}>
              <Ban />
              Suspend
            </Button>
            <Button variant="destructive" onClick={() => void updateStatus("Rejected")} disabled={saving}>
              Reject
            </Button>
            <Button
              onClick={() => void updateStatus("Approved")}
              disabled={saving || !driver.verification.readyToApprove}
              title={
                driver.verification.readyToApprove
                  ? "Approve driver"
                  : "Approve all required documents first"
              }>
              <UserCheck />
              Approve
            </Button>
          </div>
        </div>

        <div className="mt-5 flex flex-wrap gap-x-5 gap-y-2 text-[13px] text-on-ink-muted">
          <span className="inline-flex min-w-0 items-center gap-1.5">
            <MapPin className="size-4 shrink-0 text-lime" />
            {driver.location}
          </span>
          <span className="inline-flex min-w-0 items-center gap-1.5">
            <CarFront className="size-4 shrink-0 text-lime" />
            {driver.vehicle}
          </span>
        </div>

        <dl className="mt-6 grid grid-cols-2 gap-px overflow-hidden rounded-2xl bg-ink-line lg:grid-cols-4">
          <SummaryStat
            label="Required documents approved"
            value={`${verification.approvedRequiredCount}/${verification.requiredCount}`}
          />
          <SummaryStat label="Vehicles" value={String(driver.vehicles.length)} />
          <SummaryStat label="Recent trips" value={String(trips.length)} />
          <SummaryStat label="Submitted" value={submitted} small />
        </dl>
      </section>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1.45fr)_minmax(0,.8fr)]">
        <div className="min-w-0 space-y-6">
          <SectionCard title="Driver profile" description="Identity, contact and verification information.">
            <DetailList
              items={[
                { label: "Email", value: driver.email || "Not provided", icon: Mail },
                { label: "Phone", value: driver.phone || "Not provided", icon: Phone },
                { label: "Location", value: driver.location, icon: MapPin },
                { label: "Verification", value: driver.checks, icon: ShieldCheck },
              ]}
            />
          </SectionCard>

          <SectionCard
            title="Verification documents"
            description="Review each attachment before approving this driver."
            aside={
              <Badge variant={driver.verification.readyToApprove ? "success" : "warning"}>
                {driver.verification.approvedRequiredCount}/{driver.verification.requiredCount} required approved
              </Badge>
            }>
            <div className="border-b border-divider px-5 py-5 sm:px-6">
              <div className="h-2 overflow-hidden rounded-full bg-field">
                <div
                  className="h-full rounded-full bg-lime shadow-[inset_0_0_0_1px_rgba(103,145,0,.35)] transition-all"
                  style={{ width: `${driver.verification.approvedRequiredCount / driver.verification.requiredCount * 100}%` }}
                />
              </div>
              <ul className="mt-4 grid gap-2 sm:grid-cols-2">
                {DRIVER_DOCUMENTS.filter((item) => item.required).map((requirement) => {
                  const file = driver.verification.documents.find((item) => item.kind === requirement.kind);
                  const state = file?.status ?? "Missing";
                  return (
                    <li
                      key={requirement.kind}
                      className="flex min-w-0 items-center justify-between gap-3 rounded-2xl bg-canvas px-3.5 py-2.5">
                      <span className="flex min-w-0 items-center gap-2 text-[13px] font-semibold text-body">
                        {state === "Approved" ? (
                          <CheckCircle2 className="size-4 shrink-0 text-success" />
                        ) : (
                          <Clock3 className="size-4 shrink-0 text-warning" />
                        )}
                        <span className="min-w-0 leading-5">{requirement.label}:</span>
                      </span>
                      <Badge variant={checklistVariant(state)}>{state}</Badge>
                    </li>
                  );
                })}
              </ul>
            </div>
            {driver.verification.documents.length ? (
              <ul className="divide-y divide-divider">
                {driver.verification.documents.map((document) => (
                  <li key={document.id} className="px-5 py-5 sm:px-6">
                    <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                      <div className="flex min-w-0 flex-1 gap-3.5">
                        <span
                          aria-hidden="true"
                          className="grid size-10 shrink-0 place-items-center rounded-2xl bg-lime-soft text-olive">
                          <FileText className="size-[18px]" />
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <div className="text-sm font-bold text-body">{document.label}</div>
                            <Badge variant={statusVariant(document.status)}>{document.status}</Badge>
                            {document.required ? <Badge variant="secondary">Required</Badge> : null}
                          </div>
                          <div className="mt-1.5 truncate text-xs text-muted">
                            {document.fileName} · {(document.sizeBytes / 1024 / 1024).toFixed(2)} MB
                          </div>
                          <div className="mt-0.5 text-xs text-faint">
                            Uploaded {new Date(document.uploadedAt).toLocaleDateString("en-ZA")}
                            {document.reviewedAt
                              ? ` · Reviewed ${new Date(document.reviewedAt).toLocaleDateString("en-ZA")}`
                              : " · Awaiting staff review"}
                          </div>
                          {document.reviewNote ? (
                            <Notice tone="warning" icon={AlertTriangle} className="mt-3 text-xs font-medium">
                              {document.reviewNote}
                            </Notice>
                          ) : null}
                        </div>
                      </div>
                      <div className="flex flex-wrap gap-2 pl-[54px] lg:pl-0">
                        <Button
                          variant="outline"
                          size="sm"
                          render={
                            <a
                              href={`/api/admin/drivers/${driver.id}/documents/${document.id}`}
                              target="_blank"
                              rel="noreferrer"
                            />
                          }>
                          <ExternalLink />
                          View
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          disabled={saving}
                          onClick={() => openReview(document, "Needs info")}>
                          Request info
                        </Button>
                        <Button
                          variant="destructive"
                          size="sm"
                          disabled={saving}
                          onClick={() => openReview(document, "Rejected")}>
                          Reject
                        </Button>
                        <Button
                          size="sm"
                          disabled={saving || document.status === "Approved"}
                          onClick={() => openReview(document, "Approved")}>
                          <ShieldCheck />
                          Approve
                        </Button>
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyState>No verification documents have been uploaded yet. The driver cannot be approved.</EmptyState>
            )}
          </SectionCard>

          <SectionCard
            title="Vehicles"
            description="Every vehicle is reviewed independently before it can be used for trips.">
            <div className="grid gap-3 p-5 sm:p-6">
              {driver.vehicles.length ? (
                driver.vehicles.map((vehicle) => (
                  <div
                    key={vehicle.id}
                    className="flex min-w-0 flex-wrap items-start justify-between gap-3 rounded-2xl border border-line p-4">
                    <div className="flex min-w-0 flex-1 gap-3.5">
                      <span
                        aria-hidden="true"
                        className="grid size-10 shrink-0 place-items-center rounded-2xl bg-lime-soft text-olive">
                        <CarFront className="size-[18px]" />
                      </span>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <div className="font-bold text-body">
                            {vehicle.make} {vehicle.model} · {vehicle.year}
                          </div>
                          {vehicle.isPrimary ? <Badge>Primary</Badge> : null}
                        </div>
                        <div className="mt-1 text-xs font-semibold text-muted">
                          {vehicle.color} · {vehicle.registration}
                        </div>
                        <div className="mt-1.5 text-xs leading-5 text-muted">{vehicle.checks}</div>
                      </div>
                    </div>
                    <Badge variant={statusVariant(vehicle.status)}>{vehicle.status}</Badge>
                  </div>
                ))
              ) : (
                <div className="text-[13px] text-muted">No vehicles linked to this driver.</div>
              )}
            </div>
          </SectionCard>

          <SectionCard title="Trip history" description={`${trips.length} recent trips linked to ${driver.name}.`}>
            {trips.length ? (
              <Table>
                <TableHeader>
                  <TableRow className="hover:bg-transparent">
                    <TableHead className="pl-5 sm:pl-6">Trip</TableHead>
                    <TableHead>Departure</TableHead>
                    <TableHead>Occupancy</TableHead>
                    <TableHead>Vehicle</TableHead>
                    <TableHead>Fare</TableHead>
                    <TableHead className="pr-5 sm:pr-6">Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {trips.map((trip) => (
                    <TableRow key={trip.id}>
                      <TableCell className="pl-5 sm:pl-6">
                        <div className="min-w-36 font-bold text-body">{trip.route}</div>
                        <div className="mt-0.5 text-[11px] font-semibold text-faint">{trip.id}</div>
                      </TableCell>
                      <TableCell className="min-w-28">{trip.departure}</TableCell>
                      <TableCell className="tabular">{trip.occupancy}</TableCell>
                      <TableCell className="min-w-40">{trip.vehicle}</TableCell>
                      <TableCell className="tabular font-bold text-body">{trip.fare}</TableCell>
                      <TableCell className="pr-5 sm:pr-6">
                        <Badge variant={statusVariant(trip.status)}>{trip.status}</Badge>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            ) : (
              <EmptyState>No trips linked to this driver yet.</EmptyState>
            )}
          </SectionCard>
        </div>

        <div className="min-w-0 space-y-6">
          <SectionCard title="Record status" description="Administrative lifecycle and timestamps.">
            <DetailList
              columns={1}
              items={[
                {
                  label: "Status",
                  value: <Badge variant={statusVariant(driver.status)}>{driver.status}</Badge>,
                  icon: BadgeCheck,
                },
                { label: "Submitted", value: submitted, icon: FileText },
                { label: "Last updated", value: updated, icon: Clock3 },
              ]}
            />
          </SectionCard>

          <SectionCard title="Activity" description="Audit-friendly history for this driver.">
            <ActivityTimeline items={activity} empty="No driver-specific activity yet." />
          </SectionCard>

          <SectionCard
            title="Administrative actions"
            titleClassName="text-danger"
            className="border-danger/25"
            description="Removing a driver hides them from the active CRM but preserves historical trip and audit data.">
            <div className="px-5 py-5 sm:px-6">
              <Button variant="destructive" onClick={() => setRemoveOpen(true)}>
                <Trash2 />
                Remove driver
              </Button>
            </div>
          </SectionCard>
        </div>
      </div>

      <Dialog
        open={Boolean(reviewTarget)}
        onOpenChange={(open) => {
          if (!open && !saving) setReviewTarget(null);
        }}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-4xl">
          <DialogHeader>
            <DialogTitle>{reviewTarget?.label} review</DialogTitle>
            <DialogDescription>
              Check the document is legible, current, and belongs to this driver or vehicle.
            </DialogDescription>
          </DialogHeader>
          {reviewTarget ? (
            <div className="grid gap-5 px-6 py-5 md:grid-cols-[1.4fr_1fr]">
              <div className="space-y-2.5">
                <iframe
                  title={`${reviewTarget.label} preview`}
                  src={`/api/admin/drivers/${driver.id}/documents/${reviewTarget.id}?version=${encodeURIComponent(reviewTarget.updatedAt)}`}
                  className="h-96 w-full rounded-2xl border border-line bg-canvas"
                />
                <a
                  className="inline-flex items-center gap-1.5 text-xs font-bold text-olive underline-offset-4 hover:underline"
                  href={`/api/admin/drivers/${driver.id}/documents/${reviewTarget.id}`}
                  target="_blank"
                  rel="noreferrer">
                  <ExternalLink className="size-3.5" />
                  Open full document in a new tab
                </a>
              </div>
              <div className="space-y-4">
                <div className="rounded-2xl bg-canvas p-4 text-sm leading-6 text-muted">
                  <strong className="text-body">{driver.name}</strong>
                  <br />
                  {driver.email}
                  <br />
                  {driver.vehicle}
                  <br />
                  Registration: <strong className="text-body">{driver.vehicleRegistration || "Not supplied"}</strong>
                </div>
                <div className="flex flex-wrap gap-1 rounded-full bg-field p-1">
                  {(["Approved", "Needs info", "Rejected"] as const).map((status) => (
                    <Button
                      key={status}
                      size="sm"
                      variant={reviewStatus === status ? "default" : "ghost"}
                      className={reviewStatus === status ? "flex-1" : "flex-1 text-muted hover:bg-surface hover:text-body"}
                      disabled={saving}
                      onClick={() => {
                        setReviewStatus(status);
                        setConfirmed(false);
                      }}>
                      {status}
                    </Button>
                  ))}
                </div>
                <Field
                  label={reviewStatus === "Approved" ? "Review note (optional)" : "What must the driver fix?"}
                  htmlFor="document-review-note">
                  <Textarea
                    id="document-review-note"
                    value={reviewNote}
                    onChange={(event) => setReviewNote(event.target.value)}
                    maxLength={1000}
                    disabled={saving}
                    placeholder="Explain the issue and the document or correction needed."
                  />
                </Field>
                {reviewStatus === "Approved" ? (
                  <label className="flex cursor-pointer gap-3 rounded-2xl border border-line p-3.5 text-[13px] leading-5 text-body transition-colors hover:border-[#C9D99A] hover:bg-[#F7FAEC]">
                    <input
                      type="checkbox"
                      className="mt-0.5 size-4 shrink-0 accent-mark"
                      checked={confirmed}
                      onChange={(event) => setConfirmed(event.target.checked)}
                      disabled={saving}
                    />
                    I checked the original attachment, its validity, and matching driver / vehicle details.
                  </label>
                ) : null}
                {message ? (
                  <p role="alert" className="rounded-2xl bg-danger-soft px-4 py-3 text-[13px] font-semibold leading-5 text-danger">
                    {message}
                  </p>
                ) : null}
              </div>
            </div>
          ) : null}
          <DialogFooter>
            <Button variant="outline" disabled={saving} onClick={() => setReviewTarget(null)}>
              Cancel
            </Button>
            <Button
              disabled={saving || (reviewStatus === "Approved" ? !confirmed : !reviewNote.trim())}
              onClick={() => {
                if (reviewTarget) void reviewDocument(reviewTarget.id, reviewStatus);
              }}>
              {saving ? "Saving review…" : "Save review"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={editOpen} onOpenChange={setEditOpen}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Edit driver</DialogTitle>
            <DialogDescription>Update contact, location, vehicle and verification details.</DialogDescription>
          </DialogHeader>
          <form
            onSubmit={(event) => {
              event.preventDefault();
              void saveProfile(new FormData(event.currentTarget));
            }}>
            <div className="grid gap-4 px-6 py-5 sm:grid-cols-2">
              <Field label="Full name" htmlFor="driver-name">
                <Input id="driver-name" name="name" defaultValue={driver.name} required />
              </Field>
              <Field label="Email" htmlFor="driver-email">
                <Input id="driver-email" name="email" type="email" defaultValue={driver.email} />
              </Field>
              <Field label="Phone" htmlFor="driver-phone">
                <Input id="driver-phone" name="phone" defaultValue={driver.phone} />
              </Field>
              <Field label="Location" htmlFor="driver-location">
                <Input id="driver-location" name="location" defaultValue={driver.location} required />
              </Field>
              <Field label="Vehicle make" htmlFor="driver-make">
                <Input id="driver-make" name="vehicleMake" defaultValue={driver.vehicleMake} required />
              </Field>
              <Field label="Vehicle model" htmlFor="driver-model">
                <Input id="driver-model" name="vehicleModel" defaultValue={driver.vehicleModel} required />
              </Field>
              <Field label="Vehicle year" htmlFor="driver-year">
                <Input
                  id="driver-year"
                  name="vehicleYear"
                  type="number"
                  min="1980"
                  max="2100"
                  defaultValue={driver.vehicleYear}
                  required
                />
              </Field>
              <Field label="Verification notes" htmlFor="driver-checks">
                <Input id="driver-checks" name="checks" defaultValue={driver.checks} required />
              </Field>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setEditOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={saving}>
                {saving ? "Saving..." : "Save changes"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={removeOpen} onOpenChange={setRemoveOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Remove {driver.name}?</DialogTitle>
            <DialogDescription>
              The driver will be removed from active CRM lists. Trip history and audit records will be retained.
            </DialogDescription>
          </DialogHeader>
          <div className="px-6 py-5">
            <Notice tone="danger" icon={AlertTriangle} className="text-sm font-medium leading-6">
              This action prevents the driver from being treated as an active operational record. It does not erase historical data.
            </Notice>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setRemoveOpen(false)}>
              Cancel
            </Button>
            <Button type="button" variant="destructive" onClick={() => void removeDriver()} disabled={saving}>
              <Trash2 />
              {saving ? "Removing..." : "Remove driver"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </DetailShell>
  );
}

function SummaryStat({ label, value, small }: { label: string; value: string; small?: boolean }) {
  return (
    <div className="flex min-w-0 flex-col justify-between gap-2 bg-ink-raised px-4 py-4 sm:px-5">
      <dt className="text-xs font-semibold text-on-ink-muted">{label}</dt>
      <dd
        className={
          small
            ? "text-[15px] font-bold leading-snug text-on-ink"
            : "font-display tabular text-[34px] text-lime sm:text-[40px]"
        }>
        {value}
      </dd>
    </div>
  );
}

function Field({ label, htmlFor, children }: { label: string; htmlFor: string; children: React.ReactNode }) {
  return (
    <div className="space-y-2">
      <Label htmlFor={htmlFor}>{label}</Label>
      {children}
    </div>
  );
}
