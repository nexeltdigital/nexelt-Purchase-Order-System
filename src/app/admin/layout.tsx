import { requirePermission, AuthorizationError, PERMISSIONS } from "@/lib/rbac";

export const dynamic = "force-dynamic";

/** Server-side RBAC gate for every /admin/* page (defense in depth with per-route API checks). */
export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const ctx = await requirePermission(PERMISSIONS.VIEW);
  if (!ctx.roles.includes("MASTER_ADMIN")) {
    throw new AuthorizationError(403, "Master Admin role required");
  }
  return <>{children}</>;
}
