import { isDatabaseConfigured } from "@/lib/db";
import { getMobilePayment } from "@/lib/db/public";
import {
  getMobileSessionCookie,
  getPassengerSession,
} from "@/lib/passenger-auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Report a checkout attempt's status. PayFast confirms payments to Vaya by ITN
 * (see /api/payments/payfast/notify), so this reads the recorded result
 * rather than asking PayFast.
 */
export async function GET(request: Request) {
  const auth = await getPassengerSession(getMobileSessionCookie(request));

  if (auth.status === "unconfigured") {
    return Response.json(
      { error: "Passenger authentication is not configured" },
      { status: 503 }
    );
  }

  if (auth.status !== "authenticated" || !auth.user.email) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (!isDatabaseConfigured()) {
    return Response.json({ error: "Database is not configured" }, { status: 503 });
  }

  const reference = new URL(request.url).searchParams.get("reference")?.trim() ?? "";

  if (!reference) {
    return Response.json({ error: "Payment reference is required" }, { status: 400 });
  }

  const payment = await getMobilePayment(reference);

  if (!payment || payment.passengerEmail.toLowerCase() !== auth.user.email.toLowerCase()) {
    return Response.json({ error: "Payment not found" }, { status: 404 });
  }

  return Response.json(
    {
      payment: {
        reference,
        status: payment.status,
        bookingId: payment.bookingPublicId,
        bookingPaid: payment.paymentStatus === "Paid",
      },
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}
