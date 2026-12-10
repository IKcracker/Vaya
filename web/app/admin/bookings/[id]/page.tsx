import { notFound } from "next/navigation";
import { DatabaseRequired } from "@/components/admin/admin-ui";
import { BookingDetail } from "@/components/admin/booking-detail";
import { getBookingDetails } from "@/lib/db/crm";
import { isDatabaseConfigured } from "@/lib/db";

export const dynamic = "force-dynamic";

export default async function BookingPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isDatabaseConfigured()) return <DatabaseRequired description="Connect Neon to view booking records." />;
  const data = await getBookingDetails(id);
  if (!data) notFound();
  return <BookingDetail initialBooking={data.booking} passenger={data.passenger} trip={data.trip} payments={data.payments} activity={data.activity} />;
}
