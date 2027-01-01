import { requirePermission, PERMISSIONS } from "@/lib/rbac";
import { MastersManager } from "@/components/masters-manager";

export default async function Page() {
  await requirePermission(PERMISSIONS.MANAGE_COMPANY);
  return <MastersManager entity="company" title="Company Settings" canManage />;
}
