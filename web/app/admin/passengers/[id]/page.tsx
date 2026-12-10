import { notFound } from "next/navigation";
import { DatabaseRequired } from "@/components/admin/admin-ui";
import { PassengerDetail } from "@/components/admin/passenger-detail";
import { getPassengerDetails } from "@/lib/db/crm";
import { isDatabaseConfigured } from "@/lib/db";

export const dynamic = "force-dynamic";

export default async function PassengerPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isDatabaseConfigured()) return <DatabaseRequired description="Connect Neon to view passenger records." />;
  const data = await getPassengerDetails(id);
  if (!data) notFound();
  return <PassengerDetail initialPassenger={data.passenger} bookings={data.bookings} payments={data.payments} activity={data.activity} />;
}
