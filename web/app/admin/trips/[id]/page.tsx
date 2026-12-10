import { notFound } from "next/navigation";
import { DatabaseRequired } from "@/components/admin/admin-ui";
import { TripDetail } from "@/components/admin/trip-detail";
import { getTripDetails } from "@/lib/db/crm";
import { isDatabaseConfigured } from "@/lib/db";

export const dynamic = "force-dynamic";

export default async function TripPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isDatabaseConfigured()) return <DatabaseRequired description="Connect Neon to view trip records." />;
  const data = await getTripDetails(id);
  if (!data) notFound();
  return <TripDetail initialTrip={data.trip} bookings={data.bookings} safetyCases={data.safetyCases} activity={data.activity} />;
}
