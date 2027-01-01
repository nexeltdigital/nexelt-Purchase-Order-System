import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requirePermission, PERMISSIONS } from "@/lib/rbac";
import { apiError, assertSameOrigin } from "@/lib/api";
import { customerSchema, vendorSchema, productSchema } from "@/lib/validation";
import { logAudit, requestMeta } from "@/lib/audit";
import { listOptions, statusChange, statusFields } from "@/lib/master-status";

const master = z.enum(["customers", "vendors", "products"]);
const perm = {
  customers: PERMISSIONS.MANAGE_CUSTOMERS,
  vendors: PERMISSIONS.MANAGE_VENDORS,
  products: PERMISSIONS.MANAGE_PRODUCTS,
};
type Context = { params: Promise<{ entity: string }> };

export async function GET(request: Request, { params }: Context) {
  try {
    await requirePermission(PERMISSIONS.VIEW);
    const { entity } = await params;
    if (entity === "order-actions")
      return NextResponse.json({
        items: await prisma.orderAction.findMany({ where: { isActive: true }, orderBy: { sortOrder: "asc" } }),
      });
    const { q, filter, paging } = listOptions(request);
    const contains = { contains: q };
    if (entity === "customers") {
      const where = {
        ...filter,
        OR: [
          { name: contains },
          { customerCode: contains },
          { gstin: contains },
          { billingEmail: contains },
          { city: contains },
        ],
      };
      const [items, total] = await Promise.all([
        prisma.customer.findMany({ where, ...paging }),
        prisma.customer.count({ where }),
      ]);
      return NextResponse.json({ items, total });
    }
    if (entity === "vendors") {
      const where = {
        ...filter,
        OR: [
          { name: contains },
          { vendorCode: contains },
          { gstin: contains },
          { email: contains },
          { city: contains },
        ],
      };
      const [items, total] = await Promise.all([
        prisma.vendor.findMany({ where, ...paging }),
        prisma.vendor.count({ where }),
      ]);
      return NextResponse.json({ items, total });
    }
    if (entity === "products") {
      const where = { ...filter, OR: [{ name: contains }, { sku: contains }, { servicePlatform: contains }] };
      const [items, total] = await Promise.all([
        prisma.product.findMany({ where, ...paging }),
        prisma.product.count({ where }),
      ]);
      return NextResponse.json({ items, total });
    }
    return NextResponse.json({ error: "Unknown master" }, { status: 404 });
  } catch (error) {
    return apiError(error);
  }
}

const customer = customerSchema.extend({
  customerCode: customerSchema.shape.customerCode.default(() => "CUST" + randomCode()),
});
const vendor = vendorSchema.extend({
  vendorCode: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9]{2,16}$/, "Use 2 to 16 letters or digits")
    .default(() => "V" + randomCode()),
});
const product = productSchema.extend({
  sku: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9_-]{2,64}$/, "Use 2 to 64 letters, digits, underscores or hyphens"),
  defaultPurchaseRate: z
    .string()
    .trim()
    .regex(/^\d{1,12}(\.\d{1,2})?$/, "Enter up to 12 digits and 2 decimals")
    .default("0.00"),
});
function randomCode() {
  return crypto.randomUUID().replaceAll("-", "").slice(0, 14).toUpperCase();
}

async function mutate(request: Request, { params }: Context, create: boolean) {
  try {
    assertSameOrigin(request);
    const entity = master.parse((await params).entity);
    const ctx = await requirePermission(perm[entity]);
    const body = z.record(z.string(), z.unknown()).parse(await request.json());
    const by = { updatedById: ctx.id };
    const record = await prisma.$transaction(async (tx) => {
      async function save() {
        if (create) {
          const authors = { ...by, createdById: ctx.id };
          if (entity === "products") return tx.product.create({ data: { ...product.parse(body), ...authors } });
          if (entity === "vendors") {
            const data = vendor.parse(body);
            const stateCode = data.gstin.slice(0, 2);
            return tx.vendor.create({
              data: { ...data, stateCode, ...authors, deactivatedAt: data.isActive ? null : new Date() },
            });
          }
          const data = customer.parse(body);
          return tx.customer.create({
            data: { ...data, ...authors, deactivatedAt: data.isActive ? null : new Date() },
          });
        }
        const id = z.uuid().parse(body.id);
        if ("action" in body) {
          const { action } = statusChange.parse(body);
          const where = { id, archivedAt: action === "restore" ? { not: null } : null };
          const data = { ...by, ...statusFields(action) };
          if (entity === "products") return tx.product.update({ where, data });
          const changes = { ...data, deactivatedAt: data.isActive ? null : new Date() };
          return entity === "customers"
            ? tx.customer.update({ where, data: changes })
            : tx.vendor.update({ where, data: changes });
        }
        const where = { id, archivedAt: null };
        const fields = { ...body };
        delete fields.id;
        if (entity === "products")
          return tx.product.update({ where, data: { ...product.omit({ isActive: true }).parse(fields), ...by } });
        if (entity === "customers")
          return tx.customer.update({
            where,
            data: { ...customer.omit({ customerCode: true, isActive: true }).parse(fields), ...by },
          });
        {
          const data = vendor.omit({ vendorCode: true, isActive: true }).parse(fields);
          const stateCode = data.gstin.slice(0, 2);
          return tx.vendor.update({
            where,
            data: { ...data, stateCode, ...by },
          });
        }
      }
      const row = await save();
      const event = create ? "CREATED" : body.action ? String(body.action).toUpperCase() + "D" : "UPDATED";
      await logAudit(
        {
          actorId: ctx.id,
          action: entity.toUpperCase() + "_" + event,
          entityType: entity,
          entityId: row.id,
          newValues: { name: row.name, isActive: row.isActive },
          ...requestMeta(request),
        },
        tx,
      );
      return row;
    });
    return NextResponse.json(record, { status: create ? 201 : 200 });
  } catch (error) {
    return apiError(error);
  }
}

export function POST(request: Request, context: Context) {
  return mutate(request, context, true);
}
export function PUT(request: Request, context: Context) {
  return mutate(request, context, false);
}
