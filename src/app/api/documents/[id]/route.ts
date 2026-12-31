import { NextResponse } from "next/server";
import { requirePermission, PERMISSIONS } from "@/lib/rbac";
import { apiError, pdfResponse } from "@/lib/api";
import { downloadIssuedPdf } from "@/lib/document-service";

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const ctx = await requirePermission(PERMISSIONS.DOWNLOAD_DOCUMENT);
    const { id } = await context.params;
    const inline = new URL(request.url).searchParams.get("inline") === "true";
    const { buffer, filename } = await downloadIssuedPdf(ctx, id);
    return pdfResponse(buffer, filename, inline);
  } catch (error) {
    const status = error instanceof Error && /author|integrity|unavailable/i.test(error.message) ? 403 : 500;
    return apiError(error instanceof Error ? new Error(error.message) : error);
  }
}
