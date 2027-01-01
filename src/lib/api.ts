import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { AuthorizationError } from "@/lib/rbac-core";
import { PoWorkflowError } from "@/lib/po-service";
import { assertSameOrigin } from "@/lib/csrf";

export { assertSameOrigin };

export function apiError(error: unknown) {
  if (error instanceof AuthorizationError) {
    return NextResponse.json({ error: error.message }, { status: error.status });
  }
  if (error instanceof PoWorkflowError) {
    return NextResponse.json({ error: error.message }, { status: error.status });
  }
  if (error instanceof ZodError) {
    return NextResponse.json({ error: "Validation failed", issues: error.issues }, { status: 400 });
  }
  const message = error instanceof Error ? error.message : "";
  if (/not found|unavailable/i.test(message)) return NextResponse.json({ error: message }, { status: 404 });
  if (/not authorized|integrity check|forbidden|cross-origin/i.test(message)) return NextResponse.json({ error: message }, { status: 403 });
  if (/unsupported file type|must be between|invalid|required/i.test(message)) return NextResponse.json({ error: message }, { status: 400 });
  if (/not configured|not set|missing required/i.test(message)) return NextResponse.json({ error: message }, { status: 400 });
  console.error("[API] Unhandled error", message || "unknown");
  return NextResponse.json({ error: "An unexpected error occurred" }, { status: 500 });
}

export function pdfResponse(buffer: Buffer, filename: string, inline = false) {
  return new NextResponse(new Uint8Array(buffer), {
    status: 200,
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `${inline ? "inline" : "attachment"}; filename="${filename.replace(/[^A-Za-z0-9._-]/g, "_")}"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
