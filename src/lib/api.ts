import { NextResponse } from "next/server";
import { DiscountError } from "@/lib/finance";
import { ZodError } from "zod";
import { AuthorizationError } from "@/lib/rbac-core";
import { PoWorkflowError } from "@/lib/po-service";
import { assertSameOrigin } from "@/lib/csrf";

export { assertSameOrigin };

export function apiError(error: unknown) {
  if (error instanceof DiscountError) return NextResponse.json({ error: error.message }, { status: 400 });
  if (error instanceof AuthorizationError) {
    return NextResponse.json({ error: error.message }, { status: error.status });
  }
  if (error instanceof PoWorkflowError) {
    return NextResponse.json({ error: error.message }, { status: error.status });
  }
  if (error instanceof ZodError) {
    return NextResponse.json({ error: "Validation failed", issues: error.issues }, { status: 400 });
  }
  if (error instanceof SyntaxError) return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  if (error instanceof Error && "code" in error) {
    if (error.code === "P2028" || error.code === "P2024")
      return NextResponse.json(
        { error: "The database timed out. Check the list before trying again." },
        { status: 503 },
      );
    if (error.code === "P2002")
      return NextResponse.json(
        { error: "This code, SKU or email already exists. Check inactive and archived records too." },
        { status: 409 },
      );
    if (error.code === "P2025" || error.code === "P2034")
      return NextResponse.json({ error: "Record unavailable or changed. Refresh before retrying." }, { status: 409 });
    if (error.code === "P2000" || error.code === "P2020")
      return NextResponse.json({ error: "A value exceeds the field limit." }, { status: 400 });
  }
  const message =
    error instanceof Error && error.name === "Error" && !error.message.includes("\n") ? error.message : "";
  if (/not found|unavailable/i.test(message)) return NextResponse.json({ error: message }, { status: 404 });
  if (/not authorized|integrity check|forbidden|cross-origin/i.test(message))
    return NextResponse.json({ error: message }, { status: 403 });
  if (/unsupported file type|must be between|invalid|required/i.test(message))
    return NextResponse.json({ error: message }, { status: 400 });
  if (/not configured|not set|missing required/i.test(message))
    return NextResponse.json({ error: message }, { status: 400 });
  console.error(
    "[API] Unhandled error",
    error instanceof Error ? error.name : "unknown",
    error instanceof Error && "code" in error && /^P\d{4}$/.test(String(error.code)) ? error.code : "",
  );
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
