import { notFound } from "next/navigation";
import { DatabaseRequired } from "@/components/admin/admin-ui";
import { DriverDetail } from "@/components/admin/driver-detail";
import { getDriverDetails } from "@/lib/db/crm";
import { isDatabaseConfigured } from "@/lib/db";

export const dynamic = "force-dynamic";

export default async function DriverPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  if (!isDatabaseConfigured()) {
    return (
      <DatabaseRequired description="Driver detail records are available once Neon is connected to this environment." />
    );
  }

  const data = await getDriverDetails(id);
  if (!data) notFound();

  return (
    <DriverDetail
      initialDriver={data.driver}
      trips={data.trips}
      activity={data.activity}
    />
  );
}
