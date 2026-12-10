import "server-only";

import { createHash, createHmac, timingSafeEqual } from "node:crypto";

import { getSiteUrl, isLoopbackUrl } from "@/lib/site-url";

/**
 * PayFast redirect ("custom") integration.
 *
 * Checkout is a signed HTML form POSTed to PayFast's /eng/process. PayFast then
 * reports the outcome to `notify_url` as an ITN (Instant Transaction
 * Notification). The ITN is the source of truth: Vaya marks a payment settled
 * only after the ITN signature, merchant, amount and PayFast server
 * confirmation all check out.
 */

export type PayFastConfig = {
  merchantId: string;
  merchantKey: string;
  passphrase: string;
  sandbox: boolean;
};

export type PayFastPair = readonly [key: string, value: string];

const LIVE_HOST = "www.payfast.co.za";
const SANDBOX_HOST = "sandbox.payfast.co.za";

export function getPayFastConfig(): PayFastConfig | null {
  const merchantId = process.env.PAYFAST_MERCHANT_ID?.trim() ?? "";
  const merchantKey = process.env.PAYFAST_MERCHANT_KEY?.trim() ?? "";
  if (!merchantId || !merchantKey) return null;

  return {
    merchantId,
    merchantKey,
    passphrase: process.env.PAYFAST_PASSPHRASE?.trim() ?? "",
    sandbox: /^(1|true|yes)$/i.test(process.env.PAYFAST_SANDBOX?.trim() ?? ""),
  };
}

export function isPayFastConfigured() {
  return getPayFastConfig() !== null;
}

export function payFastHost(config: Pick<PayFastConfig, "sandbox">) {
  return config.sandbox ? SANDBOX_HOST : LIVE_HOST;
}

/**
 * The public origin PayFast redirects shoppers to and posts ITNs to. It must
 * be reachable from the internet, so local development needs a tunnel or the
 * deployed backend; PAYFAST_PUBLIC_URL overrides the site URL for that.
 *
 * If the site URL is still localhost, the address the incoming request reached
 * is used instead: the phone could reach it, so it is not localhost-only.
 */
export function payFastPublicOrigin(request?: Request) {
  const override = process.env.PAYFAST_PUBLIC_URL?.trim();
  if (override) return new URL(override).origin;

  const site = getSiteUrl();
  if (request && isLoopbackUrl(site)) {
    const reached = new URL(request.url);
    if (!isLoopbackUrl(reached)) return reached.origin;
  }
  return site.origin;
}

export const CHECKOUT_LINK_TTL_MS = 30 * 60 * 1000;

export function payFastUrls(origin: string, reference: string) {
  const ref = encodeURIComponent(reference);
  return {
    returnUrl: `${origin}/payment/callback?reference=${ref}`,
    cancelUrl: `${origin}/payment/callback?reference=${ref}&status=cancelled`,
    notifyUrl: `${origin}/api/payments/payfast/notify`,
  };
}

/** PHP `urlencode`, which PayFast uses: spaces become "+", hex is uppercase. */
export function phpUrlEncode(value: string) {
  return encodeURIComponent(value)
    .replace(/[!'()*~]/g, (char) => `%${char.charCodeAt(0).toString(16).toUpperCase()}`)
    .replace(/%20/g, "+");
}

function md5(value: string) {
  return createHash("md5").update(value).digest("hex");
}

function withPassphrase(paramString: string, passphrase: string) {
  const phrase = passphrase.trim();
  return phrase ? `${paramString}&passphrase=${phpUrlEncode(phrase)}` : paramString;
}

/**
 * Checkout signature. PayFast requires the fields in the order its
 * documentation lists them, with blank fields left out.
 */
export function signCheckoutFields(fields: readonly PayFastPair[], passphrase: string) {
  const paramString = fields
    .filter(([, value]) => value.trim() !== "")
    .map(([key, value]) => `${key}=${phpUrlEncode(value.trim())}`)
    .join("&");
  return md5(withPassphrase(paramString, passphrase));
}

/**
 * ITN parameter string: every posted field except `signature`, in the order
 * PayFast posted them, blank fields included. The same string (without the
 * passphrase) is sent back to PayFast for server confirmation.
 */
export function itnParamString(pairs: readonly PayFastPair[]) {
  return pairs
    .filter(([key]) => key !== "signature")
    .map(([key, value]) => `${key}=${phpUrlEncode(value.trim())}`)
    .join("&");
}

export function verifyItnSignature(pairs: readonly PayFastPair[], passphrase: string) {
  const posted = pairs.find(([key]) => key === "signature")?.[1]?.trim().toLowerCase() ?? "";
  if (!/^[a-f0-9]{32}$/.test(posted)) return false;
  const expected = md5(withPassphrase(itnParamString(pairs), passphrase));
  return timingSafeEqual(Buffer.from(expected), Buffer.from(posted));
}

/** Parse a form-encoded ITN body, keeping PayFast's field order. */
export function parseItnBody(rawBody: string): PayFastPair[] {
  return [...new URLSearchParams(rawBody).entries()];
}

/** PayFast amounts are rands with two decimals, e.g. "450.00". */
export function centsToPayFastAmount(amountCents: number) {
  return (amountCents / 100).toFixed(2);
}

export function payFastAmountToCents(amount: string | undefined) {
  if (!amount || !/^-?\d+(\.\d{1,2})?$/.test(amount.trim())) return null;
  return Math.round(Number(amount.trim()) * 100);
}

/**
 * PayFast fields are plain text. Strip accents and anything outside printable
 * ASCII so values sign identically on both sides regardless of charset.
 */
export function payFastText(value: string, maxLength: number) {
  return value
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/→/g, "to")
    .replace(/[^\x20-\x7E]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, maxLength);
}

export function buildCheckoutForm(
  config: PayFastConfig,
  input: {
    reference: string;
    amountCents: number;
    passengerName: string;
    passengerEmail: string;
    itemName: string;
    itemDescription: string;
    bookingId: string;
    tripId: string;
    returnUrl: string;
    cancelUrl: string;
    notifyUrl: string;
  }
) {
  const [first = "", ...rest] = payFastText(input.passengerName, 200).split(" ");

  // Order matters: this is PayFast's documented field order.
  const fields: PayFastPair[] = [
    ["merchant_id", config.merchantId],
    ["merchant_key", config.merchantKey],
    ["return_url", input.returnUrl],
    ["cancel_url", input.cancelUrl],
    ["notify_url", input.notifyUrl],
    ["name_first", first.slice(0, 100)],
    ["name_last", rest.join(" ").slice(0, 100)],
    ["email_address", input.passengerEmail.trim().slice(0, 100)],
    ["m_payment_id", input.reference],
    ["amount", centsToPayFastAmount(input.amountCents)],
    ["item_name", payFastText(input.itemName, 100)],
    ["item_description", payFastText(input.itemDescription, 255)],
    ["custom_str1", input.bookingId],
    ["custom_str2", input.tripId],
  ];

  const signed = fields.filter(([, value]) => value.trim() !== "");
  return {
    action: `https://${payFastHost(config)}/eng/process`,
    fields: [...signed, ["signature", signCheckoutFields(signed, config.passphrase)] as const],
  };
}

function escapeHtml(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

/** A minimal page that POSTs the signed form to PayFast as soon as it loads. */
export function renderCheckoutPage(form: { action: string; fields: readonly PayFastPair[] }) {
  const inputs = form.fields
    .map(([key, value]) => `<input type="hidden" name="${escapeHtml(key)}" value="${escapeHtml(value)}">`)
    .join("");

  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex"><title>Redirecting to PayFast · Vaya</title>
<style>body{margin:0;min-height:100vh;display:grid;place-items:center;font-family:system-ui,sans-serif;background:#F3F6FC;color:#112340}
main{max-width:340px;padding:24px;text-align:center}p{color:#4A5A72;line-height:1.5}
button{margin-top:12px;min-height:48px;padding:0 24px;border:0;border-radius:14px;background:#1765F3;color:#fff;font-size:16px;font-weight:600}</style>
</head><body><main><h1 style="font-size:22px">Opening secure checkout…</h1>
<p>You're being taken to PayFast to complete your Vaya payment.</p>
<form id="payfast" action="${escapeHtml(form.action)}" method="post">${inputs}
<noscript><button type="submit">Continue to PayFast</button></noscript></form>
</main><script>document.getElementById("payfast").submit()</script></body></html>`;
}

/**
 * Checkout links are opened in the phone's browser, outside the app session,
 * so they carry a short-lived HMAC instead of the passenger's credentials.
 */
function linkKey(config: PayFastConfig) {
  return `${config.merchantKey}:${config.passphrase}:vaya-checkout`;
}

export function signCheckoutLink(config: PayFastConfig, reference: string, expiresAt: number) {
  return createHmac("sha256", linkKey(config))
    .update(`${reference}.${expiresAt}`)
    .digest("base64url");
}

export function verifyCheckoutLink(
  config: PayFastConfig,
  input: { reference: string; expires: string; token: string },
  now = Date.now()
) {
  const expiresAt = Number(input.expires);
  if (!input.reference || !Number.isFinite(expiresAt) || expiresAt < now) return false;
  const expected = Buffer.from(signCheckoutLink(config, input.reference, expiresAt));
  const actual = Buffer.from(input.token);
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

/** Ask PayFast to confirm the ITN data really came from it. */
export async function confirmItnWithPayFast(config: PayFastConfig, paramString: string) {
  const response = await fetch(`https://${payFastHost(config)}/eng/query/validate`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: paramString,
    cache: "no-store",
  });

  if (!response.ok) {
    throw new Error(`PayFast validation request failed (${response.status})`);
  }

  return (await response.text()).trim() === "VALID";
}
