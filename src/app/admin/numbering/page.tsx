import { prisma } from "@/lib/prisma";
import { requirePermission, PERMISSIONS } from "@/lib/rbac";
import { PageHeader } from "@/components/ui/primitives";
import { AdminNumberingForm } from "@/components/admin-numbering-form";

export const dynamic = "force-dynamic";

export default async function AdminNumberingPage() {
  await requirePermission(PERMISSIONS.MANAGE_NUMBERING);
  const [settings, sequences] = await Promise.all([
    prisma.systemSetting.findMany({ where: { key: { startsWith: "po_numbering." } } }),
    prisma.numberSequence.findMany({ orderBy: [{ year: "desc" }, { family: "asc" }] }),
  ]);
  const startOf = (key: string) => {
    const s = settings.find((x) => x.key === key);
    const value = s?.value as { startValue?: number } | null;
    return String(value?.startValue ?? 0);
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="PO Numbering"
        description="Vendor: PO-[VND]-[YY]-[NNNNN] · Internal: INT-[SRC]-[YY]-[NNNNN]. Calendar year in Asia/Kolkata, independent global yearly sequences."
      />
      <AdminNumberingForm
        initialVendorStart={startOf("po_numbering.vendor_start_value")}
        initialInternalStart={startOf("po_numbering.internal_start_value")}
        sequences={sequences.map((s) => ({ family: s.family, year: s.year, lastValue: s.lastValue }))}
      />
    </div>
  );
}
