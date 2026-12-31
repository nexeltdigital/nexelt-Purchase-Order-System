import { NextResponse } from "next/server";
import { requirePermission, PERMISSIONS } from "@/lib/rbac";
import { apiError, assertSameOrigin } from "@/lib/api";
import { approveAndIssuePo } from "@/lib/po-service";
import { generateRevisionPdf } from "@/lib/document-service";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    assertSameOrigin(request);
    const ctx = await requirePermission(PERMISSIONS.APPROVE_PO);
    const { id } = await context.params;
    const result = await approveAndIssuePo(ctx, id);
    // PDF generation is idempotent and separate from the issuance transaction.
    for (const revisionId of result.revisionIds) {
      try {
        await generateRevisionPdf(revisionId, ctx.id);
      } catch {
        // Number and immutable snapshot are preserved; cron retries pending PDFs.
      }
    }
    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    return apiError(error);
  }
}
