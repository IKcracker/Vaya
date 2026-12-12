import { isDatabaseConfigured } from "@/lib/db";
import { deleteRouteServiceDay, updateAssociation, updateRankStaff, updateTaxiRoute } from "@/lib/db/ranks";
import { isUuid, parseRouteTerms } from "@/lib/rank-input";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Changes one association, route or marshal: PATCH /api/admin/ranks/route/<id> with only the fields
 * to change (for a route: fare, bookingFee, seatCapacity, hours, fillMinutes, durationMinutes,
 * dailyTaxis, dropOff, status).
 */
export async function PATCH(request: Request, { params }: { params: Promise<{ kind: string; id: string }> }) {
  if (!isDatabaseConfigured()) {
    return Response.json({ error: "Database is not configured" }, { status: 503 });
  }

  const { kind, id } = await params;
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!isUuid(id) || !body || typeof body !== "object") {
    return Response.json({ error: "Invalid details" }, { status: 400 });
  }

  try {
    if (kind === "association") {
      const status = body.status === "Active" || body.status === "Paused" ? body.status : undefined;
      if (!status) return Response.json({ error: "Nothing to change" }, { status: 400 });
      return Response.json({ association: await updateAssociation(id, { status }) });
    }

    if (kind === "route") {
      const terms = parseRouteTerms(body, true);
      if ("error" in terms) return Response.json({ error: terms.error }, { status: 400 });
      const status: "Active" | "Paused" | "Removed" | undefined =
        body.status === "Active" || body.status === "Paused" || body.status === "Removed" ? body.status : undefined;
      const patch: Parameters<typeof updateTaxiRoute>[1] = { ...terms.value, ...(status ? { status } : {}) };
      if (!Object.keys(patch).length) return Response.json({ error: "Nothing to change" }, { status: 400 });
      return Response.json({ route: await updateTaxiRoute(id, patch) });
    }

    if (kind === "staff") {
      const status = body.status === "Active" || body.status === "Removed" ? body.status : undefined;
      const role = body.role === "Marshal" || body.role === "Manager" ? body.role : undefined;
      if (!status && !role) return Response.json({ error: "Nothing to change" }, { status: 400 });
      return Response.json({ staff: await updateRankStaff(id, { ...(status ? { status } : {}), ...(role ? { role } : {}) }) });
    }

    return Response.json({ error: "Unknown record type" }, { status: 404 });
  } catch (error) {
    if (error instanceof Error && error.message === "NOT_FOUND") {
      return Response.json({ error: "That record no longer exists" }, { status: 404 });
    }
    console.error("Rank update failed", error);
    return Response.json({ error: "Unable to save" }, { status: 500 });
  }
}

/** Puts one date back to the route's normal day: DELETE /api/admin/ranks/service-day/<id>. */
export async function DELETE(_request: Request, { params }: { params: Promise<{ kind: string; id: string }> }) {
  if (!isDatabaseConfigured()) {
    return Response.json({ error: "Database is not configured" }, { status: 503 });
  }

  const { kind, id } = await params;
  if (kind !== "service-day" || !isUuid(id)) return Response.json({ error: "Unknown record type" }, { status: 404 });

  try {
    await deleteRouteServiceDay(id);
    return Response.json({ ok: true });
  } catch (error) {
    if (error instanceof Error && error.message === "NOT_FOUND") {
      return Response.json({ error: "That date was already removed" }, { status: 404 });
    }
    console.error("Rank service day removal failed", error);
    return Response.json({ error: "Unable to save" }, { status: 500 });
  }
}
