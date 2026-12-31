import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import {
  AuthorizationError,
  permissionsForRoles,
  type AuthContext,
  type PermissionCode,
  type RoleCode,
  PERMISSIONS,
} from "@/lib/rbac-core";

export { AuthorizationError, permissionsForRoles, PERMISSIONS };
export type { AuthContext, PermissionCode, RoleCode };

export async function getAuthContext(): Promise<AuthContext | null> {
  const session = await auth();
  const rawUser = session?.user as unknown as { id?: string; email?: string; name?: string; roles?: string[] } | undefined;
  if (!rawUser?.id) return null;

  // Verify active status server-side on each request (deactivated users lose access immediately).
  const user = await prisma.user.findUnique({
    where: { id: rawUser.id },
    select: { id: true, email: true, name: true, isActive: true, roles: { include: { role: true } } },
  });
  if (!user?.isActive) return null;

  const roles = user.roles.map((r) => r.role.code) as RoleCode[];
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    roles,
    permissions: permissionsForRoles(roles),
  };
}

export async function requireAuth(): Promise<AuthContext> {
  const ctx = await getAuthContext();
  if (!ctx) throw new AuthorizationError(401, "Authentication required");
  return ctx;
}

export async function requirePermission(permission: PermissionCode): Promise<AuthContext> {
  const ctx = await requireAuth();
  if (!ctx.permissions.has(permission)) {
    throw new AuthorizationError(403, `Missing required permission: ${permission}`);
  }
  return ctx;
}

export function hasPermission(ctx: AuthContext, permission: PermissionCode): boolean {
  return ctx.permissions.has(permission);
}
