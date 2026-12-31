import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { requirePermission, PERMISSIONS } from "@/lib/rbac";
import { Badge, Card, CardContent, CardHeader, CardTitle, DataTable } from "@/components/ui/primitives";
import { formatPoDate } from "@/lib/utils";

export const dynamic = "force-dynamic";

export default async function OriginalPoPage() {
  await requirePermission(PERMISSIONS.VIEW);
  const refs = await prisma.customerPOReference.findMany({
    orderBy: { createdAt: "desc" }, take: 300,
    include: { customer: { select: { name: true, gstin: true } }, orders: { select: { id: true, basePoNumber: true, status: true }, orderBy: { createdAt: "desc" }, take: 3 }, attachments: true },
  });
  return <Card><CardHeader><CardTitle>Original Customer PO References & Attachments</CardTitle></CardHeader><CardContent className="p-0">
    <DataTable headers={["Kind", "Customer", "Original PO / Ref", "Placeholder PO", "Linked Nexelt POs", "Attachments"]}>
      {refs.length === 0 ? <tr><td colSpan={6} className="px-4 py-8 text-center text-sm text-slate-500">No customer PO references recorded yet.</td></tr> : refs.map((r) => (
        <tr key={r.id} className="hover:bg-slate-50">
          <td className="px-4 py-3"><Badge tone={r.kind === "ORIGINAL" ? "green" : "amber"}>{r.kind}</Badge></td>
          <td className="px-4 py-3">{r.customer.name}</td>
          <td className="px-4 py-3 text-sm">{r.originalPoNumber ?? "—"} {r.originalPoDate && <span className="text-xs text-slate-400">({formatPoDate(r.originalPoDate)})</span>}</td>
          <td className="px-4 py-3 font-medium text-blue-700">{r.placeholderPoNumber ?? "—"}</td>
          <td className="px-4 py-3 text-xs">{r.orders.map((o) => <Link key={o.id} href={`/purchase-orders/${o.id}`} className="mr-2 text-blue-700">{o.basePoNumber ?? "DRAFT"}</Link>)}</td>
          <td className="px-4 py-3 text-xs">{r.attachments.length ? r.attachments.map((a) => <a key={a.id} href={`/api/attachments/${a.id}`} className="mr-2 text-blue-700">{a.originalFilename}</a>) : "—"}</td>
        </tr>
      ))}
    </DataTable>
  </CardContent></Card>;
}
