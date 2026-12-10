import { notFound } from "next/navigation";
import { DatabaseRequired } from "@/components/admin/admin-ui";
import { PaymentDetail } from "@/components/admin/payment-detail";
import { getPaymentDetails } from "@/lib/db/crm";
import { isDatabaseConfigured } from "@/lib/db";

export const dynamic = "force-dynamic";

export default async function PaymentPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isDatabaseConfigured()) return <DatabaseRequired description="Connect Neon to view payment records." />;
  const data = await getPaymentDetails(id);
  if (!data) notFound();
  return <PaymentDetail initialPayment={data.payment} booking={data.booking} passenger={data.passenger} trip={data.trip} activity={data.activity} />;
}
