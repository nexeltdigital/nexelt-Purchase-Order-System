import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requirePermission, PERMISSIONS, type PermissionCode } from "@/lib/rbac";
import { apiError, assertSameOrigin } from "@/lib/api";
import { customerSchema, vendorSchema, productSchema } from "@/lib/validation";
import { logAudit, requestMeta } from "@/lib/audit";

type Entity = "customers" | "vendors" | "products";
const PERM: Record<Entity, PermissionCode> = {
  customers: PERMISSIONS.MANAGE_CUSTOMERS,
  vendors: PERMISSIONS.MANAGE_VENDORS,
  products: PERMISSIONS.MANAGE_PRODUCTS,
};

export async function GET(request: Request, context: { params: Promise<{ entity: string }> }) {
  try {
    await requirePermission(PERMISSIONS.VIEW);
    const { entity } = await context.params;
    const q = new URL(request.url).searchParams.get("q")?.trim();
    const where = q ? { OR: [{ name: { contains: q } }, { customerCode: { contains: q } }, { vendorCode: { contains: q } }, { sku: { contains: q } }] } : {};
    if (entity === "customers") return NextResponse.json({ items: await prisma.customer.findMany({ where, orderBy: { name: "asc" }, take: 300 }) });
    if (entity === "vendors") return NextResponse.json({ items: await prisma.vendor.findMany({ where, orderBy: { name: "asc" }, take: 300 }) });
    if (entity === "products") return NextResponse.json({ items: await prisma.product.findMany({ where, orderBy: { name: "asc" }, take: 300 }) });
    if (entity === "order-actions") return NextResponse.json({ items: await prisma.orderAction.findMany({ where: { isActive: true }, orderBy: { sortOrder: "asc" } }) });
    return NextResponse.json({ error: "Unknown master" }, { status: 404 });
  } catch (error) {
    return apiError(error);
  }
}

export async function POST(request: Request, context: { params: Promise<{ entity: string }> }) {
  try {
    assertSameOrigin(request);
    const { entity } = await context.params as { entity: Entity };
    const ctx = await requirePermission(PERM[entity]);
    const body = await request.json();
    let created: { id: string };
    if (entity === "customers") {
      const payload = { ...body };
      if (!payload.customerCode) {
        payload.customerCode = `CUST${Date.now().toString().slice(-8)}`;
      }
      const data = customerSchema.parse(payload);
      created = await prisma.customer.create({ data: { ...data, createdById: ctx.id, updatedById: ctx.id } });
    } else if (entity === "vendors") {
      const payload = { ...body };
      if (!payload.vendorCode) {
        payload.vendorCode = `V${Date.now().toString().slice(-7)}`;
      }
      const data = vendorSchema.parse(payload);
      created = await prisma.vendor.create({ data: { ...data, createdById: ctx.id, updatedById: ctx.id } });
    } else if (entity === "products") {
      const data = productSchema.parse(body);
      created = await prisma.product.create({ data: { ...data, createdById: ctx.id, updatedById: ctx.id } });
    } else {
      return NextResponse.json({ error: "Unknown master" }, { status: 404 });
    }
    await logAudit({ actorId: ctx.id, action: `${entity.toUpperCase()}_CREATED`, entityType: entity, entityId: created.id, ...requestMeta(request) });
    return NextResponse.json(created, { status: 201 });
  } catch (error) {
    return apiError(error);
  }
}

/** Deactivation only — no hard deletes on masters referenced by historical POs. */
export async function PUT(request: Request, context: { params: Promise<{ entity: string }> }) {
  try {
    assertSameOrigin(request);
    const { entity } = await context.params as { entity: Entity };
    const ctx = await requirePermission(PERM[entity]);
    const body = await request.json();
    const id = String(body.id ?? "");
    if (!id) return NextResponse.json({ error: "id is required" }, { status: 400 });
    if (body.action === "deactivate") {
      if (entity === "customers") await prisma.customer.update({ where: { id }, data: { isActive: false, deactivatedAt: new Date(), updatedById: ctx.id } });
      else if (entity === "vendors") await prisma.vendor.update({ where: { id }, data: { isActive: false, deactivatedAt: new Date(), updatedById: ctx.id } });
      else if (entity === "products") await prisma.product.update({ where: { id }, data: { isActive: false, archivedAt: new Date(), updatedById: ctx.id } });
      await logAudit({ actorId: ctx.id, action: `${entity.toUpperCase()}_DEACTIVATED`, entityType: entity, entityId: id, ...requestMeta(request) });
      return NextResponse.json({ id, isActive: false });
    }
    if (entity === "customers") {
      const data = customerSchema.omit({ customerCode: true }).parse(body);
      const updated = await prisma.customer.update({ where: { id }, data: { ...data, updatedById: ctx.id } });
      await logAudit({ actorId: ctx.id, action: "CUSTOMER_UPDATED", entityType: entity, entityId: id, ...requestMeta(request) });
      return NextResponse.json(updated);
    }
    if (entity === "vendors") {
      // Changing vendorCode never changes existing issued PO numbers (snapshot + basePoNumber immutable).
      const data = vendorSchema.omit({ vendorCode: true }).parse(body);
      const updated = await prisma.vendor.update({ where: { id }, data: { ...data, updatedById: ctx.id } });
      await logAudit({ actorId: ctx.id, action: "VENDOR_UPDATED", entityType: entity, entityId: id, ...requestMeta(request) });
      return NextResponse.json(updated);
    }
    if (entity === "products") {
      const data = productSchema.parse(body);
      const updated = await prisma.product.update({ where: { id }, data: { ...data, updatedById: ctx.id } });
      await logAudit({ actorId: ctx.id, action: "PRODUCT_UPDATED", entityType: entity, entityId: id, ...requestMeta(request) });
      return NextResponse.json(updated);
    }
    return NextResponse.json({ error: "Unknown master" }, { status: 404 });
  } catch (error) {
    return apiError(error);
  }
}
