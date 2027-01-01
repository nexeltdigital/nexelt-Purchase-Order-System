import { requirePermission, PERMISSIONS } from "@/lib/rbac";
import { MastersManager } from "@/components/masters-manager";

export default async function Page() {
  await requirePermission(PERMISSIONS.MANAGE_USERS);
  return <MastersManager entity="users" title="Users & Roles" canManage />;
}
