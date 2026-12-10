import type { Metadata } from "next";
import { Check, X } from "lucide-react";

import { VayaLogo } from "@/components/admin/admin-ui";

export const metadata: Metadata = {
  title: "Payment · Vaya",
  robots: { index: false, follow: false },
};

export default async function PaymentCallbackPage({
  searchParams,
}: {
  searchParams: Promise<{ reference?: string; status?: string }>;
}) {
  const { reference, status } = await searchParams;
  const cancelled = status === "cancelled";

  return (
    <main className="grid min-h-screen place-items-center bg-canvas px-5 py-10 text-body">
      <div className="w-full max-w-md">
        <div className="mb-6 flex justify-center">
          <VayaLogo tone="light" />
        </div>
        <div className="rounded-3xl border border-line bg-surface px-6 py-9 text-center shadow-[0_18px_44px_rgba(11,11,12,.06)] sm:px-9">
          <div
            className={`mx-auto grid size-16 place-items-center rounded-full ${
              cancelled ? "bg-danger-soft text-danger" : "bg-success-soft text-success"
            }`}
            aria-hidden="true">
            {cancelled ? <X className="size-7" strokeWidth={2.75} /> : <Check className="size-7" strokeWidth={2.75} />}
          </div>
          <h1 className="mt-6 text-[26px] font-extrabold leading-tight tracking-[-.035em]">
            {cancelled ? "Payment cancelled" : "Payment submitted"}
          </h1>
          <p className="mt-3 text-[15px] leading-7 text-muted">
            {cancelled
              ? "You haven't been charged. Close this page and return to the Vaya app. Your seats stay reserved, so you can pay again from your trip."
              : "Close this page and return to the Vaya app. Your booking is confirmed there as soon as PayFast confirms the payment, usually within a minute."}
          </p>
          {reference ? (
            <p className="mt-6 inline-flex max-w-full flex-wrap items-center justify-center gap-x-2 rounded-2xl bg-field px-4 py-2.5 text-sm text-muted">
              Reference <span className="tabular break-all font-bold text-body">{reference}</span>
            </p>
          ) : null}
        </div>
      </div>
    </main>
  );
}
