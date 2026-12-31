import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/prisma";
import { requirePermission, PERMISSIONS } from "@/lib/rbac";
import { apiError, assertSameOrigin } from "@/lib/api";
import { userCreateSchema } from "@/lib/validation";
import { logAudit, requestMeta } from "@/lib/audit";

export async function GET() {
  try {
    await requirePermission(PERMISSIONS.MANAGE_USERS);
    const users = await prisma.user.findMany({
      orderBy: { createdAt: "desc" },
      select: { id: true, email: true, name: true, isActive: true, twoFactorEnabled: true, lastLoginAt: true, createdAt: true, roles: { include: { role: true } } },
    });
    return NextResponse.json({ items: users });
  } catch (error) {
    return apiError(error);
  }
}

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    const ctx = await requirePermission(PERMISSIONS.MANAGE_USERS);
    const input = userCreateSchema.parse(await request.json());
    const role = await prisma.role.findUniqueOrThrow({ where: { code: input.role } });
    const user = await prisma.user.create({
      data: {
        email: input.email.toLowerCase(),
        name: input.name,
        passwordHash: await bcrypt.hash(input.password, 12),
        mustChangePassword: input.mustChangePassword,
        roles: { create: [{ roleId: role.id }] },
      },
      select: { id: true, email: true, name: true, roles: true },
    });
    await logAudit({ actorId: ctx.id, action: "USER_CREATED", entityType: "User", entityId: user.id, newValues: { email: user.email, role: input.role }, ...requestMeta(request) });
    return NextResponse.json(user, { status: 201 });
  } catch (error) {
    return apiError(error);
  }
}

export async function PUT(request: Request) {
  try {
    assertSameOrigin(request);
    const ctx = await requirePermission(PERMISSIONS.MANAGE_USERS);
    const body = await request.json();
    const id = String(body.id ?? "");
    if (!id) return NextResponse.json({ error: "id is required" }, { status: 400 });
    // Protect against removing the last active Master Admin.
    if (body.isActive === false) {
      const target = await prisma.user.findUniqueOrThrow({ where: { id }, include: { roles: { include: { role: true } } } });
      if (target.roles.some((r) => r.role.code === "MASTER_ADMIN")) {
        const admins = await prisma.userRole.count({ where: { role: { code: "MASTER_ADMIN" }, user: { isActive: true } } });
        if (admins <= 1) return NextResponse.json({ error: "Cannot deactivate the last active Master Admin" }, { status: 409 });
      }
    }
    const updated = await prisma.user.update({
      where: { id },
      data: { isActive: body.isActive === true },
      select: { id: true, email: true, isActive: true },
    });
    await logAudit({ actorId: ctx.id, action: "USER_STATUS_UPDATED", entityType: "User", entityId: id, newValues: { isActive: updated.isActive }, ...requestMeta(request) });
    return NextResponse.json(updated);
  } catch (error) {
    return apiError(error);
  }
}
