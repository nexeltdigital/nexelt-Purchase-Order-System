import { NextResponse } from "next/server";
import { requirePermission, PERMISSIONS } from "@/lib/rbac";
import { apiError, assertSameOrigin } from "@/lib/api";
import { createRevision } from "@/lib/po-service";
import { generateRevisionPdf } from "@/lib/document-service";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    assertSameOrigin(request);
    const ctx = await requirePermission(PERMISSIONS.REVISE_PO);
    const { id } = await context.params;
    const body = await request.json();
    const revision = await createRevision(ctx, id, body.input, String(body.reason ?? ""));
    try {
      await generateRevisionPdf(revision.id, ctx.id);
    } catch {
      // Preserved; cron retries.
    }
    return NextResponse.json({ id: revision.id, revisionLabel: revision.revisionLabel, poNumber: revision.poNumber }, { status: 201 });
  } catch (error) {
    return apiError(error);
  }
}
