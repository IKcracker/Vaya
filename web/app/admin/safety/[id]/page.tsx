import { notFound } from "next/navigation";
import { DatabaseRequired } from "@/components/admin/admin-ui";
import { SafetyCaseDetail } from "@/components/admin/safety-case-detail";
import { getSafetyCaseDetails } from "@/lib/db/crm";
import { isDatabaseConfigured } from "@/lib/db";

export const dynamic = "force-dynamic";

export default async function SafetyCasePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isDatabaseConfigured()) return <DatabaseRequired description="Connect Neon to view safety records." />;
  const data = await getSafetyCaseDetails(id);
  if (!data) notFound();
  return <SafetyCaseDetail initialCase={data.safetyCase} trip={data.trip} activity={data.activity} />;
}
