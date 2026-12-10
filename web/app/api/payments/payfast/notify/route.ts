import { isDatabaseConfigured } from "@/lib/db";
import {
  failMobilePayment,
  getMobilePayment,
  settleMobilePayment,
} from "@/lib/db/public";
import {
  confirmItnWithPayFast,
  getPayFastConfig,
  itnParamString,
  parseItnBody,
  payFastAmountToCents,
  verifyItnSignature,
} from "@/lib/payments/payfast";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// PayFast retries an ITN until it gets HTTP 200, so only answer 200 once the
// notification is handled or is safe to drop. Transient failures return 5xx.
const ok = () => new Response("OK", { status: 200 });

export async function POST(request: Request) {
  const config = getPayFastConfig();
  if (!config || !isDatabaseConfigured()) {
    return new Response("Payments are not configured", { status: 503 });
  }

  const pairs = parseItnBody(await request.text());
  const data = Object.fromEntries(pairs);

  if (!verifyItnSignature(pairs, config.passphrase)) {
    console.warn("PayFast ITN rejected: invalid signature", { reference: data.m_payment_id });
    return new Response("Invalid signature", { status: 400 });
  }

  if (data.merchant_id !== config.merchantId) {
    console.warn("PayFast ITN rejected: merchant mismatch", { reference: data.m_payment_id });
    return new Response("Merchant mismatch", { status: 400 });
  }

  const reference = data.m_payment_id?.trim() ?? "";
  const payment = reference ? await getMobilePayment(reference) : null;
  if (!payment) {
    console.warn("PayFast ITN for an unknown payment", { reference });
    return ok();
  }

  if (payFastAmountToCents(data.amount_gross) !== payment.amountCents) {
    console.error("PayFast ITN amount mismatch", {
      reference,
      expectedCents: payment.amountCents,
      amountGross: data.amount_gross,
    });
    return new Response("Amount mismatch", { status: 400 });
  }

  let valid: boolean;
  try {
    valid = await confirmItnWithPayFast(config, itnParamString(pairs));
  } catch (error) {
    console.error("PayFast ITN server confirmation failed", { reference, error });
    return new Response("Validation unavailable", { status: 502 });
  }

  if (!valid) {
    console.warn("PayFast ITN rejected by PayFast validation", { reference });
    return new Response("Invalid notification", { status: 400 });
  }

  try {
    const status = data.payment_status?.trim().toUpperCase();

    if (status === "COMPLETE") {
      const result = await settleMobilePayment(reference, {
        name: "PayFast",
        transactionId: data.pf_payment_id,
      });
      if (result?.duplicate) {
        console.warn("PayFast duplicate payment settled; refund required", { reference });
      }
    } else if (status === "FAILED" || status === "CANCELLED") {
      await failMobilePayment(reference);
    }
  } catch (error) {
    console.error("PayFast ITN could not be recorded", { reference, error });
    return new Response("Could not record payment", { status: 500 });
  }

  return ok();
}
