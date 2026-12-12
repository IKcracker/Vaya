import { isDatabaseConfigured } from "@/lib/db";
import { getMobilePayment } from "@/lib/db/public";
import {
  buildCheckoutForm,
  getPayFastConfig,
  payFastPublicOrigin,
  payFastUrls,
  renderCheckoutPage,
  verifyCheckoutLink,
} from "@/lib/payments/payfast";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const headers = {
  "Content-Type": "text/html; charset=utf-8",
  "Cache-Control": "no-store",
  // The URL carries a checkout token; don't leak it to PayFast or elsewhere.
  "Referrer-Policy": "no-referrer",
  "X-Robots-Tag": "noindex",
};

function message(status: number, title: string, text: string) {
  return new Response(
    `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title} · Vaya</title>
<style>body{margin:0;min-height:100vh;display:grid;place-items:center;font-family:system-ui,sans-serif;background:#F4F5F1;color:#0C0D0B}main{max-width:340px;padding:28px 24px;text-align:center;background:#FFF;border:1px solid #E3E4DE;border-radius:24px}p{color:#5E6058;line-height:1.5}</style>
</head><body><main><h1 style="font-size:22px">${title}</h1><p>${text}</p></main></body></html>`,
    { status, headers }
  );
}

export async function GET(request: Request) {
  const config = getPayFastConfig();
  if (!config || !isDatabaseConfigured()) {
    return message(503, "Checkout unavailable", "Payments are not available right now. Return to the Vaya app and try again later.");
  }

  const params = new URL(request.url).searchParams;
  const link = {
    reference: params.get("reference")?.trim() ?? "",
    expires: params.get("expires") ?? "",
    token: params.get("token") ?? "",
  };

  if (!verifyCheckoutLink(config, link)) {
    return message(410, "This checkout link has expired", "Return to the Vaya app and tap Pay again to get a fresh secure link.");
  }

  const payment = await getMobilePayment(link.reference);
  if (!payment) {
    return message(404, "Payment not found", "Return to the Vaya app and start checkout again.");
  }

  if (payment.status === "Settled" || payment.paymentStatus === "Paid") {
    return message(409, "Already paid", "This booking is already paid. Return to the Vaya app to see your trip.");
  }

  if (payment.holdExpiresAt && payment.holdExpiresAt.getTime() <= Date.now()) {
    return message(410, "Your time to pay has run out", "The seat was held for a short time and has been released. Return to the Vaya app and book again.");
  }

  if (
    payment.status !== "Pending" ||
    payment.bookingStatus !== "Awaiting payment"
  ) {
    return message(409, "This checkout is closed", "Return to the Vaya app to check your booking.");
  }

  const departure = new Intl.DateTimeFormat("en-ZA", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone: "Africa/Johannesburg",
  }).format(payment.departureAt);

  const form = buildCheckoutForm(config, {
    reference: payment.publicId,
    amountCents: payment.amountCents,
    passengerName: payment.passengerName,
    passengerEmail: payment.passengerEmail,
    itemName: `Vaya trip: ${payment.fromCity} to ${payment.toCity}`,
    itemDescription: `Booking ${payment.bookingPublicId}, ${payment.seats} ${payment.seats === 1 ? "seat" : "seats"}, departs ${departure}`,
    bookingId: payment.bookingPublicId,
    tripId: payment.tripPublicId,
    ...payFastUrls(payFastPublicOrigin(request), payment.publicId),
  });

  return new Response(renderCheckoutPage(form), { status: 200, headers });
}
