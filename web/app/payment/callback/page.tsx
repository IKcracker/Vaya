import type { Metadata } from "next";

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
    <main className="grid min-h-screen place-items-center bg-[#F3F6FC] p-6 text-[#112340]">
      <div className="w-full max-w-md rounded-2xl border border-[#E2E9F4] bg-white p-8 text-center shadow-sm">
        <div
          className={`mx-auto grid h-12 w-12 place-items-center rounded-full text-xl font-black ${
            cancelled ? "bg-[#FEF3F2] text-[#B42318]" : "bg-[#ECFDF3] text-[#148A67]"
          }`}
          aria-hidden="true">
          {cancelled ? "×" : "✓"}
        </div>
        <h1 className="mt-5 text-2xl font-bold tracking-[-.03em]">
          {cancelled ? "Payment cancelled" : "Payment submitted"}
        </h1>
        <p className="mt-3 text-base leading-7 text-[#4A5A72]">
          {cancelled
            ? "You haven't been charged. Close this page and return to the Vaya app. Your seats stay reserved, so you can pay again from your trip."
            : "Close this page and return to the Vaya app. Your booking is confirmed there as soon as PayFast confirms the payment, usually within a minute."}
        </p>
        {reference ? (
          <p className="mt-5 rounded-lg bg-[#F2F4F7] px-3 py-2 text-sm font-semibold text-[#475467]">
            Reference {reference}
          </p>
        ) : null}
      </div>
    </main>
  );
}
