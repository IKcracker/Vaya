import type { BadgeTone } from "@/components/ui/kit";

import type { MarshalLoad } from "./auth";

/** How a marshal sees a taxi's state, in rank language. */
export function loadStatus(load: Pick<MarshalLoad, "status" | "departedAt" | "arrivedAt">): {
  label: string;
  tone: BadgeTone;
} {
  // "Arrived" only when someone confirmed it. A trip closed by time alone is just closed.
  if (load.status === "Completed") return { label: load.arrivedAt ? "Arrived" : "Trip closed", tone: "neutral" };
  if (load.status === "Cancelled") return { label: "Removed", tone: "neutral" };
  if (load.departedAt || load.status === "In progress") return { label: "On the road", tone: "ink" };
  if (load.status === "Full") return { label: "Full", tone: "success" };
  if (load.status === "Boarding") return { label: "Loading", tone: "lime" };
  return { label: "Booking", tone: "neutral" };
}

/** A taxi still at the rank: it can be loaded, changed and sent off. */
export function isWaiting(load: Pick<MarshalLoad, "status" | "departedAt">) {
  return !load.departedAt && ["Scheduled", "On schedule", "Boarding", "Full"].includes(load.status);
}
