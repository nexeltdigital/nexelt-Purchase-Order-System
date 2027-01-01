import Link from "next/link";
import { Download } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { requirePermission, PERMISSIONS } from "@/lib/rbac";
import { Badge, Card, CardContent, CardHeader, CardTitle, DataTable, PageHeader } from "@/components/ui/primitives";
import { formatPoDate } from "@/lib/utils";

export const dynamic = "force-dynamic";

export default async function OriginalPoPage() {
  await requirePermission(PERMISSIONS.VIEW);
  const refs = await prisma.customerPOReference.findMany({
    where:{orders:{some:{softDeletedAt:null}}},
    orderBy: { createdAt: "desc" }, take: 300,
    include: { customer: { select: { name: true, gstin: true } }, orders: { where:{softDeletedAt:null}, select: { id: true, basePoNumber: true, status: true }, orderBy: { createdAt: "desc" }, take: 3 }, attachments: true },
  });
  return (
    <div className="space-y-5">
      <PageHeader title="Original Customer PO References" description="Traceability between customer-issued POs, internal placeholders and Nexelt POs." />
      <Card>
        <CardHeader><CardTitle>Reference Register <span className="text-xs font-normal text-muted">({refs.length})</span></CardTitle></CardHeader>
        <CardContent className="p-0">
          <DataTable headers={["Kind", "Customer", "Original PO / Ref", "Placeholder PO", "Linked Nexelt POs", "Attachments"]}>
            {refs.length === 0 ? (
              <tr><td colSpan={6} className="px-4 py-10 text-center text-sm text-muted">No customer PO references recorded yet.</td></tr>
            ) : refs.map((r) => (
              <tr key={r.id} className="hover:bg-surface-hover">
                <td className="px-4 py-3"><Badge tone={r.kind === "ORIGINAL" ? "green" : "amber"}>{r.kind}</Badge></td>
                <td className="px-4 py-3 text-ink-secondary">{r.customer.name}</td>
                <td className="px-4 py-3 text-sm text-ink">{r.originalPoNumber ?? "—"} {r.originalPoDate && <span className="text-xs text-muted">({formatPoDate(r.originalPoDate)})</span>}</td>
                <td className="px-4 py-3 font-mono text-xs font-medium text-brand-ink">{r.placeholderPoNumber ?? "—"}</td>
                <td className="px-4 py-3 text-xs">{r.orders.map((o) => <Link key={o.id} href={`/purchase-orders/${o.id}`} className="mr-2 font-medium text-brand-ink hover:underline">{o.basePoNumber ?? "DRAFT"}</Link>)}{r.orders.length === 0 && "—"}</td>
                <td className="px-4 py-3 text-xs">{r.attachments.length ? r.attachments.map((a) => <a key={a.id} href={`/api/attachments/${a.id}`} className="mr-2 inline-flex items-center gap-1 text-brand-ink hover:underline"><Download className="h-3 w-3" />{a.originalFilename}</a>) : "—"}</td>
              </tr>
            ))}
          </DataTable>
        </CardContent>
      </Card>
    </div>
  );
}
