import { NextResponse } from "next/server";
import { requirePermission, PERMISSIONS } from "@/lib/rbac";
import { apiError } from "@/lib/api";
import { downloadAttachment } from "@/lib/document-service";

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const ctx = await requirePermission(PERMISSIONS.DOWNLOAD_DOCUMENT);
    const { id } = await context.params;
    const { buffer, filename, mimeType } = await downloadAttachment(ctx, id);
    return new NextResponse(new Uint8Array(buffer), {
      headers: {
        "Content-Type": mimeType,
        "Content-Disposition": `attachment; filename="${filename.replace(/[^A-Za-z0-9._-]/g, "_")}"`,
        "Cache-Control": "private, no-store",
      },
    });
  } catch (error) {
    return apiError(error instanceof Error ? new Error(error.message) : error);
  }
}
