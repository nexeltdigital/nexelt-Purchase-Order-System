import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requirePermission, PERMISSIONS } from "@/lib/rbac";
import { apiError, assertSameOrigin } from "@/lib/api";
import { userCreateSchema } from "@/lib/validation";
import { logAudit, requestMeta } from "@/lib/audit";
import { listOptions, statusChange, statusFields } from "@/lib/master-status";

const select = {
  id: true,
  email: true,
  name: true,
  isActive: true,
  archivedAt: true,
  lastLoginAt: true,
  roles: { select: { role: { select: { code: true } } } },
} as const;
const profile = userCreateSchema
  .pick({ email: true, name: true })
  .extend({ id: z.uuid(), role: userCreateSchema.shape.role.optional() });
const update = z.union([
  profile,
  statusChange,
  z
    .strictObject({ id: z.uuid(), isActive: z.boolean() })
    .transform(({ id, isActive }) => ({ id, action: isActive ? ("activate" as const) : ("deactivate" as const) })),
]);

export async function GET(request: Request) {
  try {
    const ctx = await requirePermission(PERMISSIONS.MANAGE_USERS);
    const { q, filter, paging } = listOptions(request);
    const where = { ...filter, ...(q ? { OR: [{ name: { contains: q } }, { email: { contains: q } }] } : {}) };
    const [items, total] = await Promise.all([
      prisma.user.findMany({ ...paging, where, select }),
      prisma.user.count({ where }),
    ]);
    return NextResponse.json({ items, total, self: ctx.id });
  } catch (error) {
    return apiError(error);
  }
}

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    const ctx = await requirePermission(PERMISSIONS.MANAGE_USERS);
    const input = userCreateSchema.extend({ isActive: z.boolean().default(true) }).parse(await request.json());
    const passwordHash = await bcrypt.hash(input.password, 12);
    const user = await prisma.$transaction(async (tx) => {
      const role = await tx.role.findUniqueOrThrow({ where: { code: input.role } });
      const created = await tx.user.create({
        data: {
          email: input.email.toLowerCase(),
          name: input.name,
          passwordHash,
          isActive: input.isActive,
          mustChangePassword: input.mustChangePassword,
          roles: { create: { roleId: role.id } },
        },
        select,
      });
      await logAudit(
        {
          actorId: ctx.id,
          action: "USER_CREATED",
          entityType: "User",
          entityId: created.id,
          newValues: { email: created.email, role: input.role, isActive: input.isActive },
          ...requestMeta(request),
        },
        tx,
      );
      return created;
    });
    return NextResponse.json(user, { status: 201 });
  } catch (error) {
    return apiError(error);
  }
}

export async function PUT(request: Request) {
  try {
    assertSameOrigin(request);
    const ctx = await requirePermission(PERMISSIONS.MANAGE_USERS);
    const input = update.parse(await request.json());
    const { id } = input;
    return await prisma.$transaction(
      async (tx) => {
        const before = await tx.user.findUniqueOrThrow({ where: { id }, select });
        const action = "action" in input ? input.action : null;
        if (Boolean(before.archivedAt) !== (action === "restore"))
          return NextResponse.json(
            { error: "Refresh the list and restore archived users before editing." },
            { status: 409 },
          );
        const primary = before.roles[0]?.role.code;
        const role = "role" in input ? input.role : undefined;
        const changeRole = role && role !== primary;
        if (id === ctx.id && (action || changeRole))
          return NextResponse.json(
            { error: "Another administrator must change your role or status." },
            { status: 409 },
          );
        if (changeRole && before.roles.length !== 1)
          return NextResponse.json({ error: "Only single-role accounts can be reassigned here." }, { status: 409 });
        if (
          before.isActive &&
          before.roles.some((r) => r.role.code === "MASTER_ADMIN") &&
          (changeRole || action === "archive" || action === "deactivate")
        ) {
          const admins = await tx.userRole.count({
            where: { role: { code: "MASTER_ADMIN" }, user: { isActive: true } },
          });
          if (admins <= 1)
            return NextResponse.json({ error: "Cannot remove the last active Master Admin." }, { status: 409 });
        }
        if (changeRole) {
          const target = await tx.role.findUniqueOrThrow({ where: { code: role } });
          await tx.userRole.updateMany({ where: { userId: id }, data: { roleId: target.id } });
        }
        const data =
          "action" in input ? statusFields(input.action) : { name: input.name, email: input.email.toLowerCase() };
        const after = await tx.user.update({ where: { id }, data, select });
        await logAudit(
          {
            actorId: ctx.id,
            action: action ? "USER_" + action.toUpperCase() + "D" : "USER_UPDATED",
            entityType: "User",
            entityId: id,
            previousValues: before,
            newValues: after,
            ...requestMeta(request),
          },
          tx,
        );
        return NextResponse.json(after);
      },
      { isolationLevel: "Serializable", timeout: 15000 },
    );
  } catch (error) {
    return apiError(error);
  }
}
