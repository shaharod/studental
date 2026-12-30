import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { TabPatientsIcon } from "@/components/ui/icons";
import { getT } from "@/lib/i18n/server";
import { requireUser } from "@/server/auth/session";

// My Patients: the list is in the layout. This is what computers show next to it while nobody is chosen.
export default async function PatientsPage() {
  await requireUser();
  const t = await getT();
  return (
    <Card>
      <EmptyState icon={<TabPatientsIcon />} title={t.patients.list.noneSelected} />
    </Card>
  );
}
