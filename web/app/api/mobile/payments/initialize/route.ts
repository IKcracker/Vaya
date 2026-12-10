import { isDatabaseConfigured } from "@/lib/db";
import {
  createPendingMobilePayment,
  getPassengerBookingForPayment,
} from "@/lib/db/public";
import {
  getMobileSessionCookie,
  getPassengerSession,
} from "@/lib/passenger-auth";
import {
  CHECKOUT_LINK_TTL_MS,
  getPayFastConfig,
  payFastPublicOrigin,
  signCheckoutLink,
} from "@/lib/payments/payfast";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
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

  const config = getPayFastConfig();
  if (!config) {
    return Response.json(
      { error: "Payments are not available right now. Please try again later." },
      { status: 503 }
    );
  }

  const body = await request.json().catch(() => null);
  const bookingId =
    typeof body?.bookingId === "string" ? body.bookingId.trim() : "";

  if (!bookingId) {
    return Response.json({ error: "Booking reference is required" }, { status: 400 });
  }

  const booking = await getPassengerBookingForPayment(
    bookingId,
    auth.user.email
  );

  if (!booking) {
    return Response.json({ error: "Booking not found" }, { status: 404 });
  }

  if (booking.paymentStatus === "Paid") {
    return Response.json({ error: "This booking is already paid." }, { status: 409 });
  }

  if (booking.status === "Cancelled" || booking.status === "Completed") {
    return Response.json(
      { error: "This booking can no longer be paid." },
      { status: 409 }
    );
  }

  const reference = `PAY-${crypto
    .randomUUID()
    .replaceAll("-", "")
    .slice(0, 18)
    .toUpperCase()}`;

  try {
    await createPendingMobilePayment({
      bookingDatabaseId: booking.databaseId,
      reference,
      amountCents: booking.amountCents,
    });
  } catch (error) {
    if (error instanceof Error && error.message === "BOOKING_CLOSED") {
      return Response.json(
        { error: "This booking is already paid or closed. Refresh your trips." },
        { status: 409 }
      );
    }
    console.error("PayFast checkout could not be created", error);
    return Response.json({ error: "Unable to start checkout" }, { status: 500 });
  }

  const expiresAt = Date.now() + CHECKOUT_LINK_TTL_MS;
  const checkoutUrl = new URL("/payment/checkout", payFastPublicOrigin(request));
  checkoutUrl.searchParams.set("reference", reference);
  checkoutUrl.searchParams.set("expires", String(expiresAt));
  checkoutUrl.searchParams.set("token", signCheckoutLink(config, reference, expiresAt));

  return Response.json({
    payment: {
      reference,
      amount: booking.amount,
      amountCents: booking.amountCents,
      checkoutUrl: checkoutUrl.toString(),
      provider: "PayFast",
      status: "Pending",
    },
  });
}
